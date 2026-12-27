// @ts-nocheck
// The foot of a glyph (㇏, ㇟, ㇂) drawn out under the part it holds, wherever its outline runs: a
// stroke of its own, or one stretch of an outline that joins every stroke of the glyph.
import { derived, drawnContours, fill, groupRings, grown, placed, pointsBox, runsBack, scaleOf } from './geometry.js'
import { bulges, contourOf, cutStroke, edgesAt, strokeMap } from './brush-stroke.js'
import { LEVEL, finer, footLine, footMap } from './foot-line.js'

/** Cells across the glyph's box (`size`); the share of the width the tip must reach and of the height
 *  its foot is looked for in (`reach`, `low`); the columns from the tip over which a hook or a tapered
 *  end may change the foot's thickness freely (`tip`); the share of the foot whose end carries more
 *  than the ink followed, and the height it may stand to (`curl`, `high`); the growth over the last
 *  `look` columns that ends the foot at a stem or a crossing (`grow`, `slack`); its least length, and
 *  the least a foot without a hook rises toward its head (`least`, `rise`); the thickness, in feet, at which
 *  a stroke that never meets another has turned up into its own stem (`steep`); the length and rise of a
 *  ㇏ that is a stroke of its own, how near its head other ink stands, and how far from its tip it is
 *  thickest, where a dot is thickest at its end (`free`, `beside`, `fat`); the least
 *  of its width the rest of the glyph keeps, as 支 does in 翅 and 是 in 题 (`kept`); the gap in units below which a head and the stroke
 *  above it are closed up (`touch`); how far from the foot's end, in shares of its length, its ㇏ may end (`off`); the widest stem a
 *  foot is followed across to its head (`stem`); the columns from the tip within which a hairline may break off (`retry`). */
const FOOT = {
  size: 160, reach: 0.85, low: 0.3, tip: 0.2, curl: 0.3, high: 0.5, look: 6, grow: 1.5, slack: 2.5, least: 0.12, rise: 0.07,
  steep: 3, free: [0.3, 0.25], beside: 0.06, fat: 0.3, kept: 0.52, touch: 12, off: 0.15, stem: 0.15, retry: 3,
}

/** The foot of a mask (row 0 at the top) followed from its tip toward the stem or the crossing it
 *  leaves: the column it starts at, the column its hook starts at, the rows it takes in each column
 *  from the tip, and the cells it covers. */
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
  const last = tip - FOOT.retry, runs = [], height = ([top, bottom]) => bottom - top + 1
  for (let c = tip; c >= 0; c--) {
    const next = run(c, runs.at(-1))
    if (!next) {
      if (c <= last) break
      // The hairline a brush leaves at the tip can fall between the cells (疌): the foot starts behind it.
      runs.length = 0
      continue
    }
    if (!runs.length) {
      if (next[1] < (1 - FOOT.low) * n) break
      tip = c
    }
    // A stem can stand within the tip's columns, where it is far taller than any hook (机), or stands
    // over the one that has come down to the foot (流).
    if (runs.length && height(next) > FOOT.high * n) { joined = true; break }
    if (runs.length) {
      const peak = Math.max(...runs.map(height))
      if (height(next) > peak && peak > FOOT.grow * height(runs.at(-1)) + FOOT.slack) { joined = true; break }
    }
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
  // A ㇏ can run level as far as the stem that stands on it and rise to its head on the other side (足),
  // where a bar (土) stays level.
  const beyond = () => {
    let near = body.at(-1), beside = near, across = 0, high = Infinity
    for (let c = tip - length; c >= 0; c--) {
      // Behind the stem the stroke comes out as much higher as it climbed there.
      const next = run(c, [near[0] - (high < Infinity ? 0 : across), near[1]])
      if (!next || next[0] > beside[1] + 1 || next[1] < beside[0] - 1) break
      beside = next
      if (height(next) > FOOT.grow * height(near) + FOOT.slack) {
        if (high < Infinity || ++across > FOOT.stem * n) break
        continue
      }
      near = next
      if (across) high = Math.min(high, middle(next))
    }
    return high
  }
  if (!hook && middle(body[Math.round(0.1 * n)]) - Math.min(middle(body.at(-1)), beyond()) < FOOT.rise * n) return null
  // The foot is the ink followed, and whatever stands on its end: a hook may lean back over it. A dot
  // resting on a ㇏ nearer its head (火) is no part of it.
  const start = tip - length + 1, zone = hook || Math.round(length * FOOT.curl)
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
  // Ink that stands at the tip and comes back over the whole foot closes a box on it (络's 口); a base
  // that runs out past the box is a foot still (皿).
  if (body.slice(0, Math.round(FOOT.least * n)).some(r => height(r) > FOOT.grow * floor + FOOT.slack) && hook) {
    let r = body.at(-1)[0]
    while (r >= 0 && cells[r * n + start]) r--
    for (; r >= 0; r--) if (cells[r * n + start]) return null
  }
  return { start, end: tip + 1 - hook, tip, runs: body, cells }
}

/**
 * A glyph round the lower left of another part: everything but its foot pressed left of `edge`, the
 * foot redrawn at its own weight along a line of the face's (`style`) from where it leaves the pressed
 * strokes to where the glyph ended. Null where the glyph has no foot falling or turning to its lower
 * right.
 */
export function sweptFoot(p, edge, C, style) {
  const contours = drawnContours(p), boxes = contours.map(pointsBox)
  const x0 = Math.min(...boxes.map(b => b[0])), y0 = Math.min(...boxes.map(b => b[1]))
  const x1 = Math.max(...boxes.map(b => b[2])), y1 = Math.max(...boxes.map(b => b[3]))
  const n = FOOT.size
  if (!(x1 > x0 && y1 > y0) || edge <= x0 + (x1 - x0) / 4) return null
  const [sx, sy] = scaleOf(p)
  const look = p => {
    const contours = drawnContours(p), box = pointsBox(contours.flatMap(pts => [...pts]))
    const cell = [(box[2] - box[0]) / n, (box[3] - box[1]) / n]
    const mask = fill(groupRings([p]), n, box), foot = footOf(mask)
    return foot && { p, contours, box, cell, foot, spine: footLine(groupRings([p], 12), foot, mask, box, cell, style) }
  }
  // Squeezed into a narrow cell a slanted stroke thins where it is steep and its end shears, so the
  // line is taken from the glyph at its own proportions, as heavy as its level strokes are. The long
  // toe of a face that ends in one narrows with the cell.
  let seen = look(p)
  // The pen draws a ㇏ free of all but the strokes it crosses (反, 足) as one stroke too, Sans and Serif one
  // that is an outline of its own.
  if (['sans', 'serif', 'pen-writing'].includes(style) && seen?.spine.line) {
    const parts = sweptStroke(p, edge, C, LEVEL[style], seen.spine.line.at(-1), style !== 'pen-writing')
    if (parts) return parts
  }
  if (style in LEVEL && seen?.spine.line && !p.flips?.length && (Math.abs(sx / sy - 1) > 0.01 || p.weight[0] !== p.weight[1])) {
    const middle = (p.target[0] + p.target[2]) / 2, half = (p.source[2] - p.source[0]) * sy / 2
    const own = look({ ...p, target: [middle - half, p.target[1], middle + half, p.target[3]], weight: [p.weight[1], p.weight[1]] })
    if (own?.spine.line) seen = own
  }
  if (!seen) return null
  if (!(style in LEVEL) && seen.spine.line) return sweptStroke(p, edge, C)
  const { foot, spine, box, cell } = seen, { turn, end } = spine
  const squeeze = (x1 - x0) / (box[2] - box[0]), leaves = x0 + (turn - box[0]) * squeeze
  const onFoot = (x, y) => {
    if (x <= turn) return false
    const c = Math.min(foot.tip, Math.floor((x - box[0]) / cell[0])), r = Math.min(n - 1, Math.max(0, Math.floor((box[3] - y) / cell[1])))
    for (let i = Math.max(0, r - 3); i <= Math.min(n - 1, r + 3); i++) {
      for (let j = Math.max(0, c - 3); j <= Math.min(n - 1, c + 3); j++) if (foot.cells[i * n + j]) return true
    }
    return false
  }
  // A control point can stand well off the curve it bends: it goes with the points it runs between.
  const marked = (pts, ops) => {
    const count = pts.length / 2, on = [], drawn = []
    for (const [, points, implied] of ops) {
      for (let i = 1; i <= points; i++) drawn.push(i === points && !implied)
    }
    for (let i = 0; i < count; i++) on.push(onFoot(pts[2 * i], pts[2 * i + 1]))
    if (!drawn.includes(true)) return on
    const beside = (i, step) => { do i = (i + step + count) % count; while (!drawn[i]); return on[i] }
    return on.map((is, i) => is || (!drawn[i] && pts[2 * i] > turn && beside(i, -1) && beside(i, 1)))
  }
  const marks = seen.contours.map((pts, k) => marked(pts, p.part.contours[k].ops))
  // The stroke the foot belongs to holds its tip; what only touches the foot is pressed with the rest.
  const reach = contours.map((pts, k) => marks[k].reduce((far, on, i) => on ? Math.max(far, pts[2 * i]) : far, -Infinity))
  const sweep = reach.indexOf(Math.max(...reach))
  if (!(reach[sweep] > leaves)) return null
  let head = -Infinity
  contours.forEach((pts, k) => marks[k].forEach((on, i) => { if (k !== sweep || !on) head = Math.max(head, pts[2 * i]) }))
  if (head <= edge) return null
  edge = Math.max(edge, x0 + FOOT.kept * (head - x0))
  const pressed = (edge - x0) / (head - x0)
  const press = x => x0 + (x - x0) * pressed
  // A stem that stands alone over its foot (㇟) moves without narrowing, by its left edge.
  const own = boxes[sweep], stem = leaves - own[0] <= C.STEM_SPAN * 1.5 * sx
  const shift = stem ? press(own[0]) - own[0] : 0, narrow = stem ? 1 : pressed
  const moved = stem ? x => x + shift : press
  // The foot bends between the points it was drawn with.
  const cx = (p.source[0] + p.source[2]) / 2, cy = (p.source[1] + p.source[3]) / 2
  const gx = (p.target[0] + p.target[2]) / 2, gy = (p.target[1] + p.target[3]) / 2
  const flipped = (p.flips ?? []).filter(f => f.x)
  const reaches = ([x]) => flipped.reduce((at, f) => 2 * f.about[0] - at, (x - cx) * sx + gx) > leaves
  const outlines = p.part.contours.map((c, k) => k === sweep ? finer(c, [sx, sy], reaches) : c)
  const [stood, shape] = [p, seen.p].map(q => drawnContours({ ...q, part: { ...q.part, contours: outlines } })[sweep])
  contours[sweep] = stood
  marks[sweep] = marked(shape, outlines[sweep].ops)
  const points = []
  let right = -Infinity
  marks[sweep].forEach((on, i) => {
    if (!on) return
    points.push([shape[2 * i], shape[2 * i + 1]])
    right = Math.max(right, stood[2 * i])
  })
  // A hook keeps its shape, and the foot before it is drawn out along its own height, leaving the
  // stem at its own slope.
  const from = moved(turn), length = end - turn, swell = (end - from) / length - (narrow + 1) / 2
  const out = x => {
    const u = (x - turn) / length
    return from + length * (narrow * u + (1 - narrow) * u * u / 2 + swell * u * u * (3 - 2 * u))
  }
  const redraw = footMap(spine, { press: (x, y) => [moved(x0 + (x - box[0]) * squeeze), y], pressed: narrow * squeeze, out, points, style, right })
  if (!redraw) return null
  const inside = boxes.map((b, k) => k !== sweep && b[0] >= own[0] && b[1] >= own[1] && b[2] <= own[2] && b[3] <= own[3]
    && holds(contours[sweep], passed(contours[k], p.part.contours[k].ops)))
  // The contours stand at the size they are drawn at, so the widths they state are the scaled ones.
  const bake = (k, moves) => {
    const c = outlines[k], pts = contours[k]
    const light = new Float64Array(c.light.length), heavy = new Float64Array(c.light.length)
    const narrowed = moves ? narrow : 1
    const stand = (points, i) => {
      let x = (points[i] - cx) * sx + gx, y = (points[i + 1] - cy) * sy + gy
      for (const f of p.flips ?? []) {
        if (f.x) x = 2 * f.about[0] - x
        if (f.y) y = 2 * f.about[1] - y
      }
      return [x, y]
    }
    for (let i = 0; i < light.length; i += 2) {
      const x = pts[i], y = pts[i + 1], [lx, ly] = stand(c.light, i), [hx, hy] = stand(c.heavy, i)
      const bends = moves && k === sweep && marks[k][i / 2], across = (hx - lx) / (bends ? squeeze : 1)
      const [mx, my, ux, uy] = !moves ? [x, y, 1, 0] : bends ? redraw(shape[i], shape[i + 1], [moved(x), y]) : [moved(x), y, 1, 0]
      const wide = (across * ux - (hy - ly) * uy) * narrowed * (bends ? squeeze : 1), tall = across * uy + (hy - ly) * ux
      // At the weight it is drawn at, the point stands where it was sent.
      light[i] = mx - p.weight[0] * wide
      light[i + 1] = my - p.weight[1] * tall
      heavy[i] = light[i] + wide
      heavy[i + 1] = light[i + 1] + tall
    }
    const width = c.width ?? [0, 1].map(axis => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * p.native / 1000)
    const baked = c.scaled ?? [1, 1]
    return { ops: c.ops, light, heavy, width: [width[0] * sx * narrowed, width[1] * sy],
      scaled: [baked[0] * sx * narrowed, baked[1] * sy], foreign: c.foreign, kindred: c.kindred }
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

/** `sweptFoot` for a ㇏ that is one brush stroke: cut out whole and laid out by itself. `level` is the slope
 *  it comes round to; a face that has one takes only a ㇏ that ends at the glyph's own foot (`tip`), free of all
 *  but the strokes it crosses, or with `alone` one that no other stroke is joined to or comes to stand in. */
function sweptStroke(p, edge, C, level = null, tip = null, alone = false) {
  const [sx, sy] = scaleOf(p), cx = (p.source[0] + p.source[2]) / 2, cy = (p.source[1] + p.source[3]) / 2
  const gx = (p.target[0] + p.target[2]) / 2, gy = (p.target[1] + p.target[3]) / 2
  const placing = sx => ([x, y]) => {
    x = (x - cx) * sx + gx; y = (y - cy) * sy + gy
    for (const f of p.flips ?? []) { if (f.x) x = 2 * f.about[0] - x; if (f.y) y = 2 * f.about[1] - y }
    return [x, y]
  }
  const standing = (place, weight) => (l, h) => place([l[0] + (h[0] - l[0]) * weight[0], l[1] + (h[1] - l[1]) * weight[1]])
  const cut = cutStroke(p.part.contours, standing(placing(sx), p.weight))
  if (!cut || !cut.rest.length || (level !== null && !cut.whole) || (alone && cut.rest.length >= p.part.contours.length)) return null
  // Squeezed into a narrow cell a slanted stroke thins where it is steep and its end shears, so a face of
  // even weight gives its ㇏ at the glyph's own proportions, as heavy as its level strokes are.
  const even = level !== null && (Math.abs(sx / sy - 1) > 0.01 || p.weight[0] !== p.weight[1]), wide = even ? sy : sx
  const base = p.part.contours[0], asPlaced = contourOf(cut.stroke, base, true), own = standing(placing(wide), [p.weight[1], p.weight[1]])
  const stroke = even ? { ...asPlaced, drawn: asPlaced.drawn.map((_, i) => own(asPlaced.light.slice(2 * i, 2 * i + 2), asPlaced.heavy.slice(2 * i, 2 * i + 2))) } : asPlaced
  const rest = cut.rest.map(loop => contourOf(loop, base))
  const x0 = Math.min(...[asPlaced, ...rest].flatMap(c => c.drawn.map(q => q[0]))), head = Math.max(...rest.flatMap(c => c.drawn.map(q => q[0])))
  if (head <= edge) return null
  edge = Math.max(edge, x0 + FOOT.kept * (head - x0))
  const pressed = (edge - x0) / (head - x0), press = x => x0 + (x - x0) * pressed
  const from = Math.min(...asPlaced.drawn.map(q => q[0])), right = Math.max(...asPlaced.drawn.map(q => q[0]))
  // The ㇏ of another part of the glyph (豕 in 逐) is not its foot, and one that starts as a bar (入) or climbs
  // from its head (过) is more than a ㇏.
  if (tip && Math.abs(edgesAt(asPlaced.drawn, right - 0.02 * (right - from))[0] - tip[1]) > FOOT.off * (right - from)) return null
  if (alone && bulges(stroke.drawn)) return null
  const map = strokeMap(stroke.drawn, press(from), right, level, alone)
  const laid = stroke.drawn.map(at => map(...at))
  // How far down a stroke reaches: above the ㇏, into it, or past it.
  const reach = (points, outline) => Math.max(0, ...points.map(([x, y]) => {
    const [top, bottom] = edgesAt(outline, x)
    return !(top > bottom) || y > top - FOOT.touch ? 0 : y < bottom - FOOT.touch ? 2 : 1
  }))
  // Whether the ㇏ comes upon a stroke below its own head.
  const meets = (points, outline) => {
    const high = Math.max(...outline.map(q => q[1])) - 2 * FOOT.touch
    return outline.some(([x, y]) => {
      const [top, bottom] = edgesAt(points, x)
      return y < high && y < top + FOOT.touch / 2 && y > bottom - FOOT.touch / 2
    })
  }
  if (alone && rest.some(c => {
    const now = c.drawn.map(([x, y]) => [press(x), y])
    return meets(c.drawn, asPlaced.drawn) ? reach(now, laid) > reach(c.drawn, asPlaced.drawn) : meets(now, laid)
  })) return null
  // A head that comes to stand just short of a stroke above it is drawn up into it.
  if (level !== null) {
    const top = Math.max(...laid.map(q => q[1])), x = Math.max(...laid.filter(q => q[1] > top - FOOT.touch).map(q => q[0]))
    const gaps = rest.map(c => edgesAt(c.drawn.map(q => [press(q[0]), q[1]]), x)[1] - top).filter(gap => gap > 0 && gap < FOOT.touch)
    if (gaps.length) for (const q of laid) q[1] += 2 * Math.min(...gaps) * Math.min(1, Math.max(0, (right - q[0]) / (right - press(from)))) ** 3
  }
  // A stem that stands on the ㇏ ends within it.
  for (const { drawn, rests } of rest) for (const i of rests) {
    const last = drawn.length - 1, [top, bottom] = edgesAt(laid, press(drawn[i][0])), y = (top + bottom) / 2
    if (!(top > bottom)) continue
    // The sides that came down to it come no lower; a loop's last point is its first.
    const beside = [i - 1, i + 1].flatMap(k => k <= 0 || k >= last ? [0, last] : [k]).filter(k => !rests.has(k))
    drawn[i] = [drawn[i][0], y]
    for (const k of beside) drawn[k] = [drawn[k][0], Math.max(drawn[k][1], y)]
  }
  const bake = (c, moves) => {
    const across = moves ? wide : sx, place = placing(across)
    const light = new Float64Array(c.light.length), heavy = new Float64Array(c.light.length)
    c.drawn.forEach((at, i) => {
      const l = place([c.light[2 * i], c.light[2 * i + 1]]), h = place([c.heavy[2 * i], c.heavy[2 * i + 1]]), broad = h[0] - l[0], tall = h[1] - l[1]
      const [x, y, ux, uy] = moves ? laid[i] : [...at, 1, 0], w = broad * ux - tall * uy, t = broad * uy + tall * ux
      light[2 * i] = x - p.weight[0] * w; light[2 * i + 1] = y - p.weight[1] * t
      heavy[2 * i] = light[2 * i] + w; heavy[2 * i + 1] = light[2 * i + 1] + t
    })
    const width = c.width ?? [0, 1].map(axis => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * p.native / 1000), baked = c.scaled ?? [1, 1]
    return { ops: c.ops, light, heavy, width: [width[0] * across, width[1] * sy], scaled: [baked[0] * across, baked[1] * sy], foreign: c.foreign, kindred: c.kindred }
  }
  const drawn = derived(p.part, [bake(stroke, true)]), others = derived(p.part, rest.map(c => bake(c, false))), box = others.box
  drawn.reverse = others.reverse = runsBack(p)
  return [placed(others, box, [press(box[0]), box[1], press(box[2]), box[3]], p.native, `swept ${p.origin}`, p.weight),
    placed(drawn, drawn.box, drawn.box.slice(), p.native, `swept ${p.origin}`, p.weight)]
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
