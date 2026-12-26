// @ts-nocheck
// The centre line of a swept foot, and the outline redrawn along a new one: every point keeps its
// distance from the line, so the stroke keeps its weight however far it is drawn out.
import { rings, segments } from './geometry.js'

/** The slope a foot runs out at in each face, as the face's own 处, 翅, 近 and 起 end theirs; a face
 *  that is not named runs straight to its toe, as Fangsong and Regular do. */
export const LEVEL = { sans: 0, serif: 0, woodblock: 0.05, 'pen-writing': -0.09 }
/** The spacing of the points an outline is redrawn by (`step`); the columns the line is smoothed over
 *  (`smooth`); the share of its greatest thickness the foot keeps up to its shoulder, where its end
 *  begins (`full`), or of a straight foot's where its toe begins (`swollen`), and the most of the foot
 *  that end may take (`toe`); how far past the corner of its two directions the bend reaches, in
 *  lengths of the way to it, for a level foot and a straight one (`bend`); the share of a straight
 *  foot's fall its shank keeps (`shank`); the most its toe is drawn out where it leaves the shank
 *  (`drawn`); the strokes a level foot stands above the lowest point of the
 *  glyph (`lift`), and those over which it leaves the pressed strokes (`blend`); the share of the foot
 *  its first slope is read over (`nib`), and the slope from which a straight foot's is a stem's
 *  (`upright`); the cells other ink keeps off it (`clear`); and, in its own thicknesses, how far its
 *  tip stands over the foot of a hook and how thick it is still before the hook (`hook`, `even`), and
 *  how far the top edge of a hook climbs toward the tip (`climb`). The end of a level line and of a
 *  straight one is found in so many steps, each so much of the way (`settles`). */
const LINE = {
  step: 12,
  smooth: 3,
  full: 0.93,
  swollen: 0.85,
  toe: 0.7,
  bend: [1.6, 1.2],
  shank: 0.85,
  drawn: 1.5,
  leaves: 0.6,
  lift: 0.25,
  blend: 2,
  nib: 0.2,
  upright: 4,
  settles: [
    [6, 1],
    [12, 0.4]
  ],
  clear: 5,
  hook: 1.2,
  climb: 0.35,
  even: 1.6
}

const lerp = (a, b, t) => a + (b - a) * t

/** `[x, y, along]` of each point of a line. */
function measured(points) {
  let along = 0
  return points.map(([x, y], i) => {
    if (i) along += Math.hypot(x - points[i - 1][0], y - points[i - 1][1])
    return [x, y, along]
  })
}

/** The point and the direction of a line `s` along it, straight on past its ends. */
function pointAt(line, s) {
  let k = 1
  while (k < line.length - 1 && line[k][2] < s) k++
  const [ax, ay, a] = line[k - 1],
    [bx, by, b] = line[k],
    t = (s - a) / (b - a)
  return [lerp(ax, bx, t), lerp(ay, by, t), (bx - ax) / (b - a), (by - ay) / (b - a)]
}

/** How far along a line a point stands, and how far to its left. */
function against(line, x, y) {
  let best = Infinity,
    out = null
  for (let k = 1; k < line.length; k++) {
    const [ax, ay, a] = line[k - 1],
      [bx, by, b] = line[k],
      length = b - a
    const ux = (bx - ax) / length,
      uy = (by - ay) / length
    let t = (x - ax) * ux + (y - ay) * uy
    if (k > 1) t = Math.max(0, t)
    if (k < line.length - 1) t = Math.min(length, t)
    const dx = x - ax - t * ux,
      dy = y - ay - t * uy,
      far = Math.hypot(dx, dy)
    if (far < best) {
      best = far
      out = [a + t, ux * dy - uy * dx]
    }
  }
  return out
}

/**
 * The centre line of a foot found by `footOf`, from where it leaves the other strokes to its shoulder,
 * with its thickness there, where the foot starts (`turn`) and where its hook does (`end`). `outline`
 * is the glyph's rings and `box` the box they were masked in. The end past the shoulder (a cut, a toe,
 * a hook) is no guide to the line's direction.
 */
export function footLine(outline, foot, mask, [x0, , , y1], cell, style) {
  const samples = []
  for (let i = foot.runs.length - 1; i >= 0; i--) {
    const c = foot.tip - i
    if (c >= foot.end) break
    const x = x0 + (c + 0.5) * cell[0],
      [top, bottom] = foot.runs[i]
    const edges = [y1 - top * cell[1], y1 - (bottom + 1) * cell[1]]
    // The mask says which edges the foot has, the outline exactly where they stand.
    const found = edges.slice(),
      near = [2 * cell[1], 2 * cell[1]]
    for (const ring of outline)
      for (let k = 0; k < ring.length; k += 2) {
        const n = (k + 2) % ring.length,
          a = ring[k],
          b = ring[n]
        if (!((a <= x && x < b) || (b <= x && x < a))) continue
        const y = ring[k + 1] + ((x - a) / (b - a)) * (ring[n + 1] - ring[k + 1])
        edges.forEach((edge, e) => {
          if (Math.abs(y - edge) < near[e]) {
            near[e] = Math.abs(y - edge)
            found[e] = y
          }
        })
      }
    samples.push([x, (found[0] + found[1]) / 2, found[0] - found[1]])
  }
  const points = samples.map(([x], i) => {
    const near = Math.min(LINE.smooth, i, samples.length - 1 - i)
    let sum = 0
    for (let k = i - near; k <= i + near; k++) sum += samples[k][1]
    return [x, sum / (2 * near + 1)]
  })
  let thick = samples.map(([, , height], i) => {
    const [ax, ay] = points[Math.max(0, i - 2)],
      [bx, by] = points[Math.min(points.length - 1, i + 2)]
    return (height * (bx - ax)) / Math.hypot(bx - ax, by - ay)
  })
  // A foot before a hook is drawn out along itself, with the curve and the swelling it was given there;
  // so is one too short to have a line.
  const plain = { turn: points[0][0] - cell[0] / 2, end: x0 + foot.end * cell[0] }
  if (foot.end <= foot.tip) return plain
  const usual = thick.slice().sort((a, b) => a - b)[thick.length >> 1]
  // A ㇂ whose hook thickens it little by little (武). A brush swells into it; in a face of even weight
  // it is a hook from where it has grown. The top edge of a ㇏ still coming down at its
  // end climbs nowhere (长, 瓜): it has no hook.
  const half = points.length >> 1,
    tops = foot.runs.slice(0, Math.max(1, Math.round(foot.runs.length / 3))).map((run) => run[0])
  const top = Math.min(...tops),
    before = points.slice(half, points.length - tops.indexOf(top)).map((q) => q[1])
  const rows = foot.runs.slice(0, Math.ceil(foot.runs.length / 2)).map((run) => run[0]),
    climb = Math.max(...rows.map((row, i) => Math.max(...rows.slice(i)) - row))
  if (climb * cell[1] > LINE.climb * usual && y1 - top * cell[1] > Math.min(...before) + LINE.hook * usual) {
    const grown = style === 'sans' ? thick.findIndex((t, i) => i >= half && t > LINE.even * usual) : -1
    return grown > 0 ? { ...plain, end: points[grown - 1][0] } : plain
  }
  // The foot of a ㇏ starts clear of the strokes that touch it (根's ㇒, 长's ㇀), and right of where the
  // lowest ink is another stroke's (根's ㇀).
  const n = Math.round(Math.sqrt(mask.length))
  const inked = (r, i) => r >= 0 && r < n && mask[r * n + foot.tip - i]
  const rested = foot.runs.findIndex(([top, bottom], i) => {
    if (i < (LINE.toe * foot.runs.length) / 2) return false
    for (let by = 2; by <= LINE.clear; by++) if (inked(top - by, i) || inked(bottom + by, i)) return true
    return false
  })
  const from = rested < 0 ? 0 : foot.runs.length - rested
  const head = points.reduce(
    (top, [, y], i) => (i >= from && y > points[top][1] ? i : top),
    Math.min(from, points.length - 1)
  )
  points.splice(0, head)
  thick = thick.slice(head)
  const least = Math.floor(points.length * (1 - LINE.toe)),
    body = thick.slice(least, -2),
    most = Math.max(...body)
  // A cut end begins where the thickness falls off, a toe where the shank has swollen to it. The line
  // is smoothed over the shoulder too: it is read clear of it.
  const shoulder =
    least -
    LINE.smooth +
    (style in LEVEL
      ? body.findLastIndex((t) => t >= LINE.full * most)
      : body.findIndex((t) => t >= LINE.swollen * most))
  if (!(shoulder >= 3)) return plain
  const line = measured(points.slice(0, shoulder + 1)),
    [x, y] = pointAt(line, LINE.nib * line.at(-1)[2])
  // A straight foot that begins as an upright is the end of a stem turning into it (𤝂's 𠃊), and no ㇏.
  if (!(style in LEVEL) && line[0][1] - y > LINE.upright * (x - line[0][0])) return plain
  return { turn: points[0][0] - cell[0] / 2, end: plain.end, line, thick: thick[shoulder] }
}

/** The line a foot runs from `from` along `[ux, uy]` to `to`, bending to the slope of its face. */
function bent([ax, ay], [ux, uy], [bx, by], level) {
  const straight = level === undefined
  const slope = straight ? Math.min(0, (LINE.shank * (by - ay)) / (bx - ax)) : level
  const length = Math.hypot(1, slope),
    vx = 1 / length,
    vy = slope / length
  // The corner of the two directions.
  const cross = ux * vy - uy * vx
  const reach = cross > 0.02 ? ((bx - ax) * vy - (by - ay) * vx) / cross : -1
  const whole = Math.hypot(bx - ax, by - ay)
  let corner, meets
  if (reach > 0 && ax + reach * ux < lerp(ax, bx, 0.7)) {
    corner = [ax + reach * ux, ay + reach * uy]
    const left = Math.hypot(bx - corner[0], by - corner[1]),
      after = Math.min(left, LINE.bend[straight ? 1 : 0] * reach)
    meets = [corner[0] + after * vx, corner[1] + after * vy]
  }
  const points = [],
    n = 48
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = 1 - t
    points.push(
      corner
        ? [
            u * u * ax + 2 * u * t * corner[0] + t * t * meets[0],
            u * u * ay + 2 * u * t * corner[1] + t * t * meets[1]
          ]
        : // Directions that never meet on the way: one curve leaves along the first and arrives along the second.
          [ax, ay].map(
            (a, k) =>
              u * u * u * a +
              3 * u * u * t * (a + (whole / 3) * [ux, uy][k]) +
              3 * u * t * t * ([bx, by][k] - (whole / 3) * [vx, vy][k]) +
              t * t * t * [bx, by][k]
          )
    )
  }
  if (corner && Math.hypot(bx - meets[0], by - meets[1]) > 1) points.push([bx, by])
  return measured(points)
}

/**
 * The map that redraws a foot: `(x, y)` to `[x, y, ux, uy]`, the point and the turn its strokes make
 * there. `press` maps the strokes the foot leaves and `pressed` is how far it narrows them; `points`
 * are the foot's own, which end as far right as they did. A foot before a hook is drawn out along
 * `out`, at its own height, and the hook stands where it did.
 */
export function footMap(
  { turn, end, line, thick },
  { press, pressed, out, points, style, right = Math.max(...points.map((p) => p[0])) }
) {
  if (!line) return (x, y) => [x >= end ? x : out(x), y, 1, 0]
  if (!points.length) return null
  const length = line.at(-1)[2],
    start = line[0],
    on = pointAt(line, LINE.nib * length)
  // The slope of its first stretch: a brush enters the stroke with a nib.
  const reach = Math.hypot(on[0] - start[0], on[1] - start[1]),
    ahead = [(on[0] - start[0]) / reach, (on[1] - start[1]) / reach]
  const lead = Math.hypot(pressed * ahead[0], ahead[1])
  // The bend begins where the strokes are still pressed, halfway to the slope the foot had.
  const aim = [((1 + pressed) / 2) * ahead[0], ahead[1]],
    first = aim.map((v) => v / Math.hypot(...aim))
  const from = press(start[0], start[1])
  const level = LEVEL[style],
    straight = level === undefined
  // The toe of a straight foot goes on swelling as the shank it leaves was drawn out, and comes to its
  // own length by its tip: at once, it would stand under the shank as a bump.
  const past = Math.max(1, ...points.map(([x, y]) => against(line, x, y)[0] - length))
  const stretch = (right - from[0]) / Math.max(1, Math.max(...points.map((p) => p[0])) - start[0]),
    last = straight ? Math.min(LINE.drawn, Math.max(1, 2 * stretch - lead)) : 1
  const along = (target) => {
    const whole = target.at(-1)[2],
      swell = whole / length - (lead + last) / 2
    return (s) => {
      if (s >= length) {
        const u = Math.min(1, (s - length) / past)
        return whole + s - length + past * (last - 1) * (u - (u * u) / 2)
      }
      if (s <= 0) return s * lead
      const u = s / length
      return length * (lead * u + ((last - lead) * u * u) / 2 + swell * u * u * (3 - 2 * u))
    }
  }
  const drawn = (target, scale) => (x, y) => {
    const [s, off] = against(line, x, y),
      [, , tx, ty] = pointAt(line, s),
      [cx, cy, ux, uy] = pointAt(target, scale(s))
    return [cx - off * uy, cy + off * ux, tx * ux + ty * uy, tx * uy - ty * ux]
  }
  // The end turns with the stroke: the line is laid again until the foot reaches as far right and as
  // low as it did. A straight foot's toe goes on down its slope, and carries its end past where the line
  // was moved to: its line is moved in shorter steps.
  const low = Math.min(...points.map((p) => p[1])) + (level === undefined ? 0 : LINE.lift * thick)
  let map,
    to = line.at(-1).slice(0, 2)
  const [times, share] = LINE.settles[straight ? 1 : 0]
  for (let i = 0; i < times; i++) {
    const target = bent(from, first, to, level)
    map = drawn(target, along(target))
    const moved = points.map(([x, y]) => map(x, y))
    to = [
      to[0] + share * (right - Math.max(...moved.map((p) => p[0]))),
      to[1] + share * (low - Math.min(...moved.map((p) => p[1])))
    ]
    if (to[0] <= from[0] + thick) return null
  }
  // A short foot has left them well before its end begins.
  const over = Math.min(LINE.blend * thick, LINE.leaves * (line.at(-1)[0] - turn))
  const blended = (x, y, [px, py] = press(x, y)) => {
    const [fx, fy, ux, uy] = map(x, y),
      t = Math.min(1, Math.max(0, (x - turn) / over)),
      w = t * t * (3 - 2 * t)
    const size = Math.hypot(lerp(1, ux, w), w * uy)
    return [lerp(px, fx, w), lerp(py, fy, w), lerp(1, ux, w) / size, (w * uy) / size]
  }
  if (!straight) return blended
  // The shank of a straight foot is thinnest where it leaves the pressed strokes, and drawn out it
  // would dip there before its toe.
  const under = (x, y) => x >= turn && against(line, x, y)[1] < 0
  const fill = filled(points.filter(([x, y]) => under(x, y)).map(([x, y]) => blended(x, y)))
  return (x, y, pressedTo) => {
    const at = blended(x, y, pressedTo)
    if (under(x, y)) at[1] += fill(at[0])
    return at
  }
}

/** How far down each x of an underside moves for it to run to its lowest point without a dip. */
function filled(under) {
  const rows = under.map(([x, y]) => [x, y]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (!rows.length) return () => 0
  const lowest = rows.reduce((best, [, y], i) => (y < rows[best][1] ? i : best), 0)
  const hull = []
  for (const row of rows.slice(0, lowest + 1)) {
    while (hull.length > 1) {
      const [[ax, ay], [bx, by]] = hull.slice(-2)
      if ((by - ay) * (row[0] - ax) < (row[1] - ay) * (bx - ax)) break
      hull.pop()
    }
    hull.push(row)
  }
  const height = (list, x) => {
    const k = list.findIndex((q) => q[0] >= x)
    if (k <= 0) return list.at(k)[1]
    const [ax, ay] = list[k - 1],
      [bx, by] = list[k]
    return lerp(ay, by, (x - ax) / (bx - ax))
  }
  return (x) => (x <= rows[0][0] || x >= rows[lowest][0] ? 0 : Math.min(0, height(hull, x) - height(rows, x)))
}

/** A contour with every segment that runs past `turn` cut into short ones, in both masters, so that
 *  the outline can bend between the points it was drawn with. */
export function finer(c, scale, reaches) {
  // A contour that opens on a curve starts at its last point.
  const [light, heavy] = [c.light, c.heavy].map((points) => {
    const drawn = segments(c.ops, points)
    return drawn[0][0] === 'M' ? drawn : [['M', [drawn.at(-1)[1].at(-1)]], ...drawn]
  })
  const ops = [],
    out = [[], []]
  const push = (kind, a, b) => {
    ops.push([kind, a.length, false])
    a.forEach((q) => out[0].push(q[0], q[1]))
    b.forEach((q) => out[1].push(q[0], q[1]))
  }
  let last = null
  const add = (kind, a, b) => {
    const whole = [last[0], ...a],
      n =
        whole.some(reaches) || [last[1], ...b].some(reaches)
          ? Math.max(
              1,
              Math.ceil(
                whole.reduce(
                  (sum, q, i) =>
                    i
                      ? sum +
                        Math.hypot((q[0] - whole[i - 1][0]) * scale[0], (q[1] - whole[i - 1][1]) * scale[1])
                      : 0,
                  0
                ) / LINE.step
              )
            )
          : 1
    let rest = [whole, [last[1], ...b]]
    for (let k = n; k >= 1; k--) {
      const cut = rest.map((points) => divided(points, 1 / k))
      push(kind, cut[0][0].slice(1), cut[1][0].slice(1))
      rest = cut.map((pair) => pair[1])
    }
    last = [a.at(-1), b.at(-1)]
  }
  light.forEach(([kind, a], i) => {
    const b = heavy[i][1]
    if (kind === 'M') {
      push('M', a, b)
      last = [a[0], b[0]]
    } else add(kind, a, b)
  })
  const first = [light[0][1][0], heavy[0][1][0]]
  if (Math.hypot(last[0][0] - first[0][0], last[0][1] - first[0][1]) > 1e-6) add('L', [first[0]], [first[1]])
  return { ...c, ops, light: Float64Array.from(out[0]), heavy: Float64Array.from(out[1]) }
}

/** A Bézier curve cut in two at `t`. */
function divided(points, t) {
  const left = [points[0]],
    right = [points.at(-1)]
  while (points.length > 1) {
    points = points.slice(1).map((q, i) => [lerp(points[i][0], q[0], t), lerp(points[i][1], q[1], t)])
    left.push(points[0])
    right.unshift(points.at(-1))
  }
  return [left, right]
}
