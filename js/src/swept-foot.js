// @ts-nocheck
// The foot of a glyph (㇏, ㇟, ㇂) drawn out under the part it holds, wherever its outline runs: a
// stroke of its own, or one stretch of an outline that joins every stroke of the glyph.
import { derived, drawnContours, fill, groupRings, grown, placed, pointsBox, runsBack, scaleOf } from './geometry.js'

/** Cells across the glyph's box (`size`); the share of the width the tip must reach and of the height
 *  its foot is looked for in (`reach`, `low`); the columns from the tip over which a hook or a tapered
 *  end may change the foot's thickness freely (`tip`); the share of the foot whose end carries more
 *  than the ink followed, and the height it may stand to (`curl`, `high`); the growth over the last
 *  `look` columns that ends the foot at a stem or a crossing (`grow`, `slack`); its least length, and
 *  the least a foot without a hook rises toward its head (`least`, `rise`); the thickness, in feet, at which
 *  a stroke that never meets another has turned up into its own stem (`steep`); the length and rise of a
 *  ㇏ that is a stroke of its own, how near its head other ink stands, and how far from its tip it is
 *  thickest, where a dot is thickest at its end (`free`, `beside`, `fat`); the widest stem a flat foot is
 *  followed across, and the height it climbs past it (`stem`, `climb`). */
const FOOT = {
  size: 160, reach: 0.85, low: 0.3, tip: 0.2, curl: 0.3, high: 0.5, look: 6, grow: 1.5, slack: 2.5, least: 0.12, rise: 0.07,
  steep: 3, free: [0.3, 0.25], beside: 0.06, fat: 0.3, stem: 0.15, climb: 0.12,
}

/** The foot of a mask (row 0 at the top) followed from its tip toward the stem or the crossing it
 *  leaves: the column it starts at, the column its hook starts at, and the cells it covers. */
export function footOf(mask) {
  const n = FOOT.size
  const run = (c, near) => {
    // The lowest run of the column, or the lowest one touching the run beside it.
    for (let r = n - 1; r >= 0; r--) {
      if (!mask[r * n + c]) continue
      const bottom = r
      while (r > 0 && mask[(r - 1) * n + c]) r--
      if (!near || (r <= near[1] + 1 && bottom >= near[0] - 1)) return [r, bottom]
    }
    return null
  }
  let tip = n - 1
  while (tip >= FOOT.reach * n) {
    const found = run(tip)
    if (found && found[1] >= (1 - FOOT.low) * n) break
    tip--
  }
  if (tip < FOOT.reach * n) return null
  let joined = false
  const runs = [], height = ([top, bottom]) => bottom - top + 1
  for (let c = tip; c >= 0; c--) {
    const next = run(c, runs.at(-1))
    if (!next) break
    // A stem can stand within the tip's columns, where it is far taller than any hook (机).
    if (runs.length && height(next) > FOOT.high * n) { joined = true; break }
    if (tip - c >= FOOT.tip * n) {
      const thin = Math.min(...runs.slice(-FOOT.look).map(height))
      if (height(next) > FOOT.grow * thin + FOOT.slack) { joined = true; break }
    }
    runs.push(next)
  }
  // The growth is noticed a few columns after it begins.
  let length = runs.length - 2
  if (!joined || length > 0.9 * n) {
    const skip = Math.round(0.1 * n)
    let thin = Infinity
    const up = runs.findIndex((r, i) => {
      if (i >= skip) thin = Math.min(thin, height(r))
      return i >= FOOT.tip * n && height(r) > FOOT.steep * thin + FOOT.slack
    })
    if (up >= 0) { joined = true; length = up }
    else if (!joined && runs.length >= FOOT.free[0] * n && runs[0][1] - runs.at(-1)[1] >= FOOT.free[1] * n
      && runs.map(height).indexOf(Math.max(...runs.map(height))) >= FOOT.fat * runs.length) {
      // A ㇏ drawn as a stroke of its own (长) begins beside the strokes it leaves.
      const gap = Math.round(FOOT.beside * n), start = tip - runs.length + 1, [top, bottom] = runs.at(-1)
      for (let r = Math.max(0, top - gap); r <= Math.min(n - 1, bottom + gap); r++) {
        for (let c = Math.max(0, start - gap); c < start + gap; c++) {
          // Past the head only the ink clear above the stroke is another's.
          if (mask[r * n + c] && (c < start || r < Math.min(top, runs[tip - c][0]))) joined = true
        }
      }
      length = runs.length
    }
  }
  // One that leaves no other stroke is a dot (心) or stands apart.
  if (!joined || length < FOOT.least * n || length > 0.9 * n) return null
  const body = runs.slice(0, length), floor = Math.min(...body.slice(Math.round(0.1 * n)).map(height))
  let hook = 0
  if (body.slice(0, Math.round(FOOT.tip * n)).some(r => height(r) > 2.2 * floor + FOOT.slack && r[0] < body.at(-1)[0])) {
    hook = body.findLastIndex((r, i) => i < length / 2 && height(r) > FOOT.grow * floor + FOOT.slack) + 1
  }
  const middle = ([top, bottom]) => (top + bottom) / 2
  const heel = body[Math.round(0.1 * n)]
  if (!hook && middle(heel) - middle(body.at(-1)) < FOOT.rise * n) {
    // A ㇏ can run flat right of the stem standing on it and climb only beyond (足 in a woodblock face);
    // a bar (土) lies flat on both sides.
    const most = FOOT.grow * floor + FOOT.slack
    let near = body.at(-1), beyond = null
    for (let c = tip - length, stem = 0; c >= 0; c--) {
      const next = run(c, near)
      if (!next) break
      if (height(next) > most) {
        if (beyond || ++stem > FOOT.stem * n) break
      } else if (stem) beyond = next
      near = next
    }
    if (!beyond || middle(heel) - middle(beyond) < FOOT.climb * n) return null
  }
  // The foot is the ink followed, and whatever stands on its end: a hook may lean back over it. A dot
  // resting on a ㇏ nearer its head (火) is no part of it.
  const start = tip - length + 1, zone = hook ? length : Math.round(length * FOOT.curl)
  const cells = new Uint8Array(n * n), queue = []
  body.forEach(([top, bottom], i) => {
    for (let r = top; r <= bottom; r++) {
      cells[r * n + tip - i] = 1
      if (i <= zone) queue.push(r * n + tip - i)
    }
  })
  // A hairline can fall between the mask's cells: the ink is followed a cell thicker.
  const ink = grown(mask, n, 1)
  while (queue.length) {
    const at = queue.pop(), c = at % n
    for (const [to, ok] of [[at - 1, c > start], [at + 1, c < n - 1], [at - n, at >= n], [at + n, at < n * (n - 1)]]) {
      if (!ok || !ink[to] || cells[to]) continue
      // Ink standing so high is another stroke joined to the hook (秘).
      if (hook && to < (1 - FOOT.high) * n * n) return null
      cells[to] = 1
      queue.push(to)
    }
  }
  return { start, end: tip + 1 - hook, tip, cells }
}

/**
 * A glyph round the lower left of another part: everything but its foot pressed left of `edge`, the
 * foot drawn out from where it leaves the pressed strokes to where the glyph ended. Null where the
 * glyph has no foot falling or turning to its lower right.
 */
export function sweptFoot(p, edge, C) {
  const contours = drawnContours(p), boxes = contours.map(pointsBox)
  const x0 = Math.min(...boxes.map(b => b[0])), y0 = Math.min(...boxes.map(b => b[1]))
  const x1 = Math.max(...boxes.map(b => b[2])), y1 = Math.max(...boxes.map(b => b[3]))
  const n = FOOT.size, w = x1 - x0, h = y1 - y0
  if (!(w > 0 && h > 0) || edge <= x0 + w / 4) return null
  const foot = footOf(fill(groupRings([p]), n, [x0, y0, x1, y1]))
  if (!foot) return null
  const turn = x0 + foot.start * w / n, end = x0 + foot.end * w / n
  const onFoot = (x, y) => {
    if (x <= turn) return false
    const c = Math.min(foot.tip, Math.floor((x - x0) / w * n)), r = Math.min(n - 1, Math.max(0, Math.floor((y1 - y) / h * n)))
    for (let i = Math.max(0, r - 3); i <= Math.min(n - 1, r + 3); i++) {
      for (let j = Math.max(0, c - 3); j <= Math.min(n - 1, c + 3); j++) if (foot.cells[i * n + j]) return true
    }
    return false
  }
  // A control point can stand well off the curve it bends: it goes with the points it runs between.
  const marks = contours.map((pts, k) => {
    const count = pts.length / 2, on = [], drawn = []
    for (const [, points, implied] of p.part.contours[k].ops) {
      for (let i = 1; i <= points; i++) drawn.push(i === points && !implied)
    }
    for (let i = 0; i < count; i++) on.push(onFoot(pts[2 * i], pts[2 * i + 1]))
    if (!drawn.includes(true)) return on
    const beside = (i, step) => { do i = (i + step + count) % count; while (!drawn[i]); return on[i] }
    return on.map((is, i) => is || (!drawn[i] && pts[2 * i] > turn && beside(i, -1) && beside(i, 1)))
  })
  // The stroke the foot belongs to holds its tip; what only touches the foot is pressed with the rest.
  const reach = contours.map((pts, k) => marks[k].reduce((far, on, i) => on ? Math.max(far, pts[2 * i]) : far, -Infinity))
  const sweep = reach.indexOf(Math.max(...reach))
  if (!(reach[sweep] > turn)) return null
  let head = -Infinity
  contours.forEach((pts, k) => marks[k].forEach((on, i) => { if (k !== sweep || !on) head = Math.max(head, pts[2 * i]) }))
  if (head <= edge) return null
  edge = Math.max(edge, x0 + C.SWEEP_PRESSED * (head - x0))
  const pressed = (edge - x0) / (head - x0)
  const press = x => x0 + (x - x0) * pressed
  // The foot leaves the pressed strokes at their own slope, runs out flatter, and keeps the shape of
  // its end.
  const [sx, sy] = scaleOf(p)
  // A stem that stands alone over its foot (㇟) moves without narrowing, by its left edge.
  const own = boxes[sweep], stem = turn - own[0] <= C.STEM_SPAN * 1.5 * sx
  const shift = stem ? press(own[0]) - own[0] : 0
  const from = stem ? turn + shift : press(turn), length = end - turn
  const swell = (end - from) / length - (pressed + 1) / 2
  const drawnOut = x => {
    if (x >= end) return x
    const u = (x - turn) / length
    return from + length * (pressed * u + (1 - pressed) * u * u / 2 + swell * u * u * (3 - 2 * u))
  }
  const inside = boxes.map((b, k) => k !== sweep && b[0] >= own[0] && b[1] >= own[1] && b[2] <= own[2] && b[3] <= own[3]
    && holds(contours[sweep], passed(contours[k], p.part.contours[k].ops)))
  const cx = (p.source[0] + p.source[2]) / 2, cy = (p.source[1] + p.source[3]) / 2
  const gx = (p.target[0] + p.target[2]) / 2, gy = (p.target[1] + p.target[3]) / 2
  // The contours stand at the size they are drawn at, so the widths they state are the scaled ones.
  const bake = (k, moves) => {
    const c = p.part.contours[k], pts = contours[k]
    const light = new Float64Array(c.light.length), heavy = new Float64Array(c.light.length)
    const narrow = moves && !stem ? pressed : 1
    const stand = (points, i) => {
      let x = (points[i] - cx) * sx + gx, y = (points[i + 1] - cy) * sy + gy
      for (const f of p.flips ?? []) {
        if (f.x) x = 2 * f.about[0] - x
        if (f.y) y = 2 * f.about[1] - y
      }
      return [x, y]
    }
    for (let i = 0; i < light.length; i += 2) {
      const on = k === sweep && marks[k][i / 2], x = pts[i]
      const dx = !moves ? 0 : on ? drawnOut(x) - x : stem ? shift : press(x) - x
      const [lx, ly] = stand(c.light, i), [hx, hy] = stand(c.heavy, i)
      light[i] = lx + dx
      heavy[i] = light[i] + (hx - lx) * narrow
      light[i + 1] = ly
      heavy[i + 1] = hy
    }
    const width = c.width ?? [0, 1].map(axis => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * p.native / 1000)
    const baked = c.scaled ?? [1, 1]
    return { ops: c.ops, light, heavy, width: [width[0] * sx * narrow, width[1] * sy],
      scaled: [baked[0] * sx * narrow, baked[1] * sy], foreign: c.foreign, kindred: c.kindred }
  }
  const rest = contours.map((_, k) => k).filter(k => k !== sweep && !inside[k])
  const drawn = derived(p.part, contours.map((_, k) => k).filter(k => k === sweep || inside[k]).map(k => bake(k, true)))
  // The mirrors are in the contours now, and with them the way the outlines run.
  const back = runsBack(p)
  drawn.reverse = back
  const parts = [placed(drawn, drawn.box, drawn.box.slice(), p.native, `swept ${p.origin}`, p.weight)]
  if (rest.length) {
    const strokes = derived(p.part, rest.map(k => bake(k, false))), box = strokes.box
    strokes.reverse = back
    parts.unshift(placed(strokes, box, [press(box[0]), box[1], press(box[2]), box[3]], p.native, `swept ${p.origin}`, p.weight))
  }
  return parts
}

/** The points an outline passes through, without the control points that bend it; all of them where it
 *  states none. */
export function passed(points, ops) {
  const out = []
  let at = 0
  for (const [, count, implied] of ops) {
    at += 2 * count
    if (count && !implied) out.push(points[at - 2], points[at - 1])
  }
  return out.length ? out : points
}

/** Whether an outline runs round every point of another (even-odd, over its control polygon). A stroke
 *  that overlaps it has points outside. */
export function holds(outer, inner) {
  for (let at = 0; at < inner.length; at += 2) {
    const x = inner[at], y = inner[at + 1]
    let odd = false
    for (let i = 0, j = outer.length - 2; i < outer.length; j = i, i += 2) {
      if ((outer[i + 1] > y) !== (outer[j + 1] > y)
        && x < outer[i] + (outer[j] - outer[i]) * (y - outer[i + 1]) / (outer[j + 1] - outer[i + 1])) odd = !odd
    }
    if (!odd) return false
  }
  return true
}
