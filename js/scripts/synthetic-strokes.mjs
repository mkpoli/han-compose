// Synthetic stroke glyphs for fixtures: each stroke written as bars, arc bands, a dot and a hook, with a
// light master and a heavy master shifted from it, so that the Python ports can be checked against JS.
import { makePart } from '../src/geometry.js'

const HALF = 36 // pen half-width, font units
const SHIFT = [4, -3] // the heavy master's offset of each point from the glyph centre, signed
const STEP = { H: [1, 0], S: [0, -1], P: [-1, -1], N: [1, -1], T: [1, 1], L: [-1, 0], a: [1, -1], b: [-1, -1], c: [-1, 1], d: [1, 1] }
const ARC = { a: 'xy', b: 'yx', c: 'xy', d: 'yx' } // which axis an arc leaves along

/** A closed contour made of points, wound clockwise (y up). */
const clockwise = pts => {
  let a = 0
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1] })
  return a > 0 ? [...pts].reverse() : pts
}
const polygon = pts => {
  const p = clockwise(pts)
  return { ops: [['M', 1, false], ...p.slice(1).map(() => ['L', 1, false])], pts: p }
}
const unit = v => { const n = Math.hypot(...v); return [v[0] / n, v[1] / n] }

/** The outline of a stroke written with `kinds`: a bar per segment, an arc band per arc, a dot of
 *  implied points at its start and a short hook with two off-curve points at its end. */
function outline(kinds, seed) {
  // Centreline in unit steps, then stretched to the glyph's box.
  const path = [[0, 0]]
  for (const k of kinds) { const s = STEP[k]; const p = path.at(-1); path.push([p[0] + s[0], p[1] + s[1]]) }
  const xs = path.map(p => p[0]), ys = path.map(p => p[1])
  const lox = Math.min(...xs), hix = Math.max(...xs), loy = Math.min(...ys), hiy = Math.max(...ys)
  const W = 640 + 12 * (seed % 5), H = 560 + 10 * (seed % 3)
  const at = ([x, y]) => [150 + (hix === lox ? W / 2 : (x - lox) / (hix - lox) * W), 80 + (hiy === loy ? H / 2 : (y - loy) / (hiy - loy) * H)]
  const pts = path.map(at)
  const contours = []
  kinds.forEach((kind, i) => {
    const p = pts[i], q = pts[i + 1]
    if (ARC[kind]) {
      const c = ARC[kind] === 'xy' ? [q[0], p[1]] : [p[0], q[1]]
      const n1 = unit([-(c[1] - p[1]), c[0] - p[0]]), n2 = unit([-(q[1] - c[1]), q[0] - c[0]])
      const band = s => [[p[0] + s * HALF * n1[0], p[1] + s * HALF * n1[1]], [c[0] + s * HALF * (n1[0] + n2[0]), c[1] + s * HALF * (n1[1] + n2[1])], [q[0] + s * HALF * n2[0], q[1] + s * HALF * n2[1]]]
      const o = band(1), n = band(-1)
      const area = [o[0], o[1], o[2], n[2], n[1], n[0]].reduce((a, pt, j, all) => { const r = all[(j + 1) % all.length]; return a + pt[0] * r[1] - r[0] * pt[1] }, 0)
      const [outer, inner] = area > 0 ? [n, o] : [o, n]
      contours.push({ ops: [['M', 1, false], ['Q', 2, false], ['L', 1, false], ['Q', 2, false]], pts: [outer[0], outer[1], outer[2], inner[2], inner[1], inner[0]] })
      return
    }
    const d = unit([q[0] - p[0], q[1] - p[1]]), n = [-d[1] * HALF, d[0] * HALF]
    contours.push(polygon([[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]))
  })
  // A dot of implied points at the start, clockwise.
  const [sx, sy] = pts[0], r = 22 + (seed % 3) * 4
  contours.push({ ops: [['Q', 4, true]], pts: [[sx - r, sy + r], [sx + r, sy + r], [sx + r, sy - r], [sx - r, sy - r]] })
  // A hook at the end: a blob with two off-curve points before its last point.
  const [ex, ey] = pts.at(-1)
  contours.push({ ops: [['M', 1, false], ['Q', 3, false], ['L', 1, false]], pts: [[ex - 20, ey], [ex - 20, ey - 40], [ex + 20, ey - 40], [ex + 30, ey], [ex, ey + 20]] })
  return contours
}

export function glyph(kinds, seed) {
  const contours = outline(kinds, seed).map(({ ops, pts }) => {
    const light = pts.flat()
    const heavy = pts.flatMap(([x, y]) => [x + Math.sign(x - 450) * SHIFT[0], y + Math.sign(y - 400) * SHIFT[1]])
    return { ops, light, heavy }
  })
  return contours
}
export const toPart = def => makePart(def.map(c => ({ ops: c.ops, light: Float64Array.from(c.light), heavy: Float64Array.from(c.heavy), width: null })))
