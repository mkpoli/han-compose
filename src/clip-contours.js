import clipper from 'clipper-lib'
import { pointsBox, rings, signedArea } from './geometry.js'

const CLIP_SCALE = 64
/** Intersect `contours` against one or more rectangular clip boxes (in font coordinates), returning
 * polygonal contours matching the original winding sign. An optional `keepOuter(box)` predicate
 * filters each clipped outer polygon (and its holes) by bounding box.
 * @param {any[]} contours @param {number[][]} clipRects @param {((box: number[]) => boolean) | null} [keepOuter] */
export function clipContoursToRects(contours, clipRects, keepOuter = null) {
  const subj = []
  let largest = 0
  for (const c of contours) {
    for (const flat of rings([c], [c.light], 8)) {
      if (flat.length < 6) continue
      const area = signedArea(flat)
      if (Math.abs(area) > Math.abs(largest)) largest = area
      const pts = []
      for (let i = 0; i < flat.length; i += 2) pts.push({ X: Math.round(flat[i] * CLIP_SCALE), Y: Math.round(flat[i + 1] * CLIP_SCALE) })
      subj.push(pts)
    }
  }
  // A counter can precede its outer contour in a brush font.
  const origSign = Math.sign(largest)
  if (!subj.length) return []
  const clip = clipRects.map(([rx0, ry0, rx1, ry1]) => [
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
  ])
  const engine = new clipper.Clipper()
  engine.AddPaths(subj, clipper.PolyType.ptSubject, true)
  engine.AddPaths(clip, clipper.PolyType.ptClip, true)
  const tree = new clipper.PolyTree()
  engine.Execute(clipper.ClipType.ctIntersection, tree, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  const out = []
  const toContour = (/** @type {{ X: number, Y: number }[]} */ path, /** @type {number} */ wantSign) => {
    if (path.length < 3) return null
    /** @type {number[]} */
    const flat = []
    for (const pt of path) flat.push(pt.X / CLIP_SCALE, pt.Y / CLIP_SCALE)
    if (Math.abs(signedArea(flat)) < 2) return null
    if (wantSign && Math.sign(signedArea(flat)) !== wantSign) {
      for (let a = 0, b = flat.length - 2; a < b; a += 2, b -= 2) {
        const tx = flat[a], ty = flat[a + 1]
        flat[a] = flat[b]; flat[a + 1] = flat[b + 1]
        flat[b] = tx; flat[b + 1] = ty
      }
    }
    const ops = [['M', 1, false]]
    for (let i = 2; i < flat.length; i += 2) ops.push(['L', 1, false])
    return { ops, light: flat, heavy: flat }
  }
  for (const poly of clipper.JS.PolyTreeToExPolygons(tree)) {
    const outer = toContour(poly.outer, origSign || 1)
    if (!outer) continue
    if (keepOuter && !keepOuter(pointsBox(outer.light))) continue
    out.push(outer)
    for (const hole of poly.holes) {
      const h = toContour(hole, -(origSign || 1))
      if (h) out.push(h)
    }
  }
  return out
}
