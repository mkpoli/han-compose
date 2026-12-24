// @ts-nocheck
// The dot a ⿺ holds (⿺光丶, ⿺元丶), kept the size a face draws one at (尤, 犬): a bay is given to a
// part to fill, and a dot that fills one is a heavy slanting stroke.

/** The share of the cell a dot may measure before it is redrawn (`most`), and the share its longer side
 *  then takes (`size`). */
const DOT = { most: 0.32, size: 0.23 }

/** Redraws the dot `parts` end with from the face's own (`own`, inked over `source`, `ink` its
 *  density) where it was drawn larger than a dot: in the glyph's proportions, at the head of the box it filled and in its middle. */
export function seatLoneDot(parts, own, source, drawn, region, ink, balances) {
  const dot = parts.at(-1), box = drawn(dot)
  const width = region[2] - region[0], height = region[3] - region[1]
  if (box[2] - box[0] <= DOT.most * width && box[3] - box[1] <= DOT.most * height) return
  const w = source[2] - source[0], h = source[3] - source[1]
  const scale = DOT.size * Math.min(width, height) / Math.max(w, h)
  const middle = Math.min((box[0] + box[2]) / 2, region[2] - w * scale / 2)
  dot.part = own
  dot.source = source
  dot.target = [middle - w * scale / 2, box[3] - h * scale, middle + w * scale / 2, box[3]]
  dot.native = ink
  dot.origin = 'glyph 丶'
  // A brush dot's width is no stem's: balanced by it, Pen's comes out a hairline.
  dot.weight = [0, 0]
  dot.fixed = !balances
  dot.balanceWeight = balances
}
