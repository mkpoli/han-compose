// @ts-nocheck
import { backwards, EM_BOX, makePart, segments, wound } from './geometry.js'

// U+2155A is ⿱夂見 in data/vocab/han-ids.tsv (G and T). In encoded 𡕚,
// the wide 夂 occupies the top two-fifths. Its ends descend beside 見.
// Two parts over the foot (⿳十日九 round ⿱不见, R+1113) take three-fifths, as printed, each in its box of
// `seats`, shares of the upper room; the foot reaches up to `split` of the height.
export function stackedHookPart(
  tops,
  base,
  seats = tops.map((_, i) => [0, 1 - (i + 1) / tops.length, 1, 1 - i / tops.length]),
  split = tops.length > 1 ? 0.40 : 0.58,
) {
  if (![...tops, base].every(p => p?.contours.length && p.box[2] > p.box[0] && p.box[3] > p.box[1])) return null
  const [left, bottom, right, topY] = EM_BOX
  const height = topY - bottom
  const stack = (part, low, high, from = left, to = right) => {
    const [x0, y0, x1, y1] = part.box
    const sx = (to - from) / (x1 - x0), sy = (high - low) / (y1 - y0)
    const place = points => Float64Array.from(points, (v, i) =>
      i % 2 ? low + (v - y0) * sy : from + (v - x0) * sx)
    return part.contours.map(contour => {
      let { ops, light, heavy } = contour
      if (Boolean(part.reverse) !== Boolean(base.reverse)) {
        const lo = backwards(segments(ops, light)), hi = backwards(segments(ops, heavy))
        ops = lo.map(([op, points]) => [op, points.length, false])
        light = lo.flatMap(([, points]) => points.flat())
        heavy = hi.flatMap(([, points]) => points.flat())
      }
      const width = contour.width?.map((w, i) => w * (i ? sy : sx))
      return { ops, light: place(light), heavy: place(heavy), width }
    })
  }
  const floor = bottom + split * height, room = topY - floor
  return wound(makePart([
    ...tops.flatMap((top, i) => stack(top, floor + seats[i][1] * room, floor + seats[i][3] * room,
      left + seats[i][0] * (right - left), left + seats[i][2] * (right - left))),
    ...stack(base, bottom, floor + 0.02 * height),
  ]))
}
