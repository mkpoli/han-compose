// @ts-check
// Whether a cut piece has lost a stroke of its operand or taken one of its neighbour's
// (han-compose `stroke_check.py`, kept line for line).
//
// A share of all ink misses a lost dot: the foot of 貝 is a few hundredths of 債. A stroke is
// measured on its own scale instead: the largest patch of one drawing that the other, widened by
// half a stroke, leaves uncovered and that stays at least half a stroke thick, in squared stroke
// widths. Both drawings fill a frame of the piece's own proportions, so a part squeezed into a
// narrow column keeps the stroke width it is drawn with.
import { fill, pyRound, rings } from './geometry.js'

/** The side of the frame a piece is measured in, in pixels. */
export const SIZE = 64
/** The largest patch, in squared stroke widths, one drawing may hold that the other lacks; a dot is
 *  about two. */
export const LIMIT = 1.0
/** The same, against the operand's own glyph when too few other cuts stand beside a piece: the glyph
 *  is drawn for no place, and its strokes run longer or shorter than a placed part's (夫 under 艹). */
export const GLYPH_LIMIT = 2.0
/** The most other cuts of a place a piece is compared with. */
export const PEERS = 12

/** @typedef {{ contours: { light: ArrayLike<number> }[], box: number[] }} Outlined */

/** The aspect (width over height) of a part's box. @param {Outlined} part */
export const aspectOf = (part) =>
  Math.max(part.box[2] - part.box[0], 1) / Math.max(part.box[3] - part.box[1], 1)

/** A part's ink stretched to a frame of `aspect` centred in a SIZE × SIZE square.
 *  @param {Outlined} part @param {number} aspect */
export function framed(part, aspect, size = SIZE) {
  const [x0, y0, x1, y1] = part.box
  const w = Math.max(x1 - x0, 1e-6),
    h = Math.max(y1 - y0, 1e-6)
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2
  // The square's span in the box's units: the frame's long side fills the square.
  const [sx, sy] = aspect >= 1 ? [w, h * aspect] : [w / aspect, h]
  // @ts-ignore: geometry.js reads plain arrays
  return fill(
    rings(
      part.contours,
      part.contours.map((c) => c.light),
      2
    ),
    size,
    [cx - sx / 2, cy - sy / 2, cx + sx / 2, cy + sy / 2]
  )
}

/** A mask grown by `by` pixels along rows and columns. @param {Uint8Array} mask @param {number} by */
export function widen(mask, by, size = SIZE) {
  let m = mask
  for (let s = 0; s < by; s++) {
    const g = m.slice()
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) {
        if (!m[r * size + c]) continue
        if (r > 0) g[(r - 1) * size + c] = 1
        if (r + 1 < size) g[(r + 1) * size + c] = 1
        if (c > 0) g[r * size + c - 1] = 1
        if (c + 1 < size) g[r * size + c + 1] = 1
      }
    m = g
  }
  return m
}

/** A mask shrunk by `by` pixels along rows and columns; the border counts as empty. @param {Uint8Array} mask @param {number} by */
export function narrow(mask, by, size = SIZE) {
  let m = mask
  for (let s = 0; s < by; s++) {
    const g = new Uint8Array(m.length)
    for (let r = 1; r < size - 1; r++)
      for (let c = 1; c < size - 1; c++) {
        const i = r * size + c
        g[i] = m[i] & m[i - size] & m[i + size] & m[i - 1] & m[i + 1]
      }
    m = g
  }
  return m
}

/** The mean width of a drawing's strokes, in pixels: twice its area over its edge. @param {Uint8Array} mask */
export function strokeWidth(mask, size = SIZE) {
  const inner = narrow(mask, 1, size)
  let area = 0,
    edge = 0
  for (let i = 0; i < mask.length; i++) {
    area += mask[i]
    edge += mask[i] & (1 - inner[i])
  }
  return edge ? (2 * area) / edge : 0
}

/** The pixel count of the largest 8-connected patch of a mask. @param {Uint8Array} mask */
export function largestPatch(mask, size = SIZE) {
  const left = mask.slice(),
    stack = []
  let best = 0
  for (let start = 0; start < left.length; start++) {
    if (!left[start]) continue
    left[start] = 0
    stack.push(start)
    let n = 0
    while (stack.length) {
      const i = /** @type {number} */ (stack.pop()),
        r = Math.floor(i / size),
        c = i % size
      n++
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr,
            cc = c + dc
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue
          const q = rr * size + cc
          if (left[q]) {
            left[q] = 0
            stack.push(q)
          }
        }
    }
    if (n > best) best = n
  }
  return best
}

/** The largest patch of `a` outside `bWide` that stays half a stroke thick, in squared stroke widths;
 *  0 when all of what lies outside is no more than `below` squared stroke widths.
 *  @param {Uint8Array} a @param {Uint8Array} bWide @param {number} width */
export function uncovered(a, bWide, width, size = SIZE, below = 0) {
  if (!(width > 0)) return 0
  const rest = new Uint8Array(a.length)
  let left = 0
  for (let i = 0; i < a.length; i++)
    if (a[i] && !bWide[i]) {
      rest[i] = 1
      left++
    }
  if (left <= below * width * width) return 0
  const by = Math.max(1, Math.trunc(width / 4))
  const opened = widen(narrow(rest, by, size), by, size)
  let thick = false
  for (let i = 0; i < rest.length; i++) {
    opened[i] &= rest[i]
    if (opened[i]) thick = true
  }
  return thick ? largestPatch(opened, size) / (width * width) : 0
}

/** A piece or reference drawn in a frame, with its stroke width and its widened ink. */
export class Drawing {
  /** @param {Uint8Array} mask @param {number} [width] */
  constructor(mask, width) {
    this.mask = mask
    this.width = width ?? strokeWidth(mask)
    /** @type {Map<number, Uint8Array>} */
    this.wide = new Map()
  }

  /** @param {number} by */
  widened(by) {
    let w = this.wide.get(by)
    if (!w) this.wide.set(by, (w = widen(this.mask, by)))
    return w
  }
}

/** The narrower stroke width of two drawings: a bolder piece cannot hide a patch by its weight.
 *  @param {Drawing} piece @param {Drawing} reference */
export function pairWidth(piece, reference) {
  return piece.width && reference.width
    ? Math.min(piece.width, reference.width)
    : piece.width || reference.width
}

/** The largest patch of the reference the piece lacks, and of the piece the reference lacks, in
 *  squared stroke widths of the narrower drawing. @param {Drawing} piece @param {Drawing} reference */
export function defects(piece, reference) {
  const width = pairWidth(piece, reference)
  const by = Math.max(1, pyRound(width / 2))
  return [
    uncovered(reference.mask, piece.widened(by), width),
    uncovered(piece.mask, reference.widened(by), width)
  ]
}

/** Whether neither drawing holds a stroke the other lacks. @param {Drawing} piece @param {Drawing} reference */
export function agrees(piece, reference, limit = LIMIT) {
  const width = pairWidth(piece, reference)
  const by = Math.max(1, pyRound(width / 2))
  return (
    uncovered(reference.mask, piece.widened(by), width, SIZE, limit) <= limit &&
    uncovered(piece.mask, reference.widened(by), width, SIZE, limit) <= limit
  )
}

/** Each part's drawings by aspect key: a drawing depends on the part's outlines alone. */
const DRAWN = new WeakMap()

/** A part drawn in a frame of the aspect `key` names, kept with the part.
 *  @param {Outlined} part @param {number} key */
export function drawingOf(part, key) {
  let byKey = DRAWN.get(part)
  if (!byKey) DRAWN.set(part, (byKey = new Map()))
  let d = byKey.get(key)
  if (!d) byKey.set(key, (d = new Drawing(framed(part, keyedAspect(key)))))
  return d
}

/** An aspect in steps of 5%, so that the cuts of one place share their references' drawings. @param {number} aspect */
export const aspectKey = (aspect) => Math.round(Math.log(aspect) * 20)
/** The aspect `aspectKey` names. @param {number} key */
export const keyedAspect = (key) => Math.exp(key / 20)

/** Whether a piece holds the strokes of its operand's own glyph `own`, or those of enough of the
 *  other cuts of its place (`share` of them and at least `agree`; of fewer than `few`, `agree` or
 *  all), so that a positional form its hosts share stands. With no glyph of its own and fewer than
 *  `few` other cuts it stays; a lone cut unlike its glyph does not.
 *  @template P @param {P} piece @param {P | null} own @param {P[]} others
 *  @param {(part: P, key: number) => Drawing} drawing @param {number} aspect
 *  @param {{ few: number, agree: number, share: number }} rule */
export function kept(piece, own, others, drawing, aspect, { few, agree, share }) {
  const key = aspectKey(aspect),
    me = drawing(piece, key)
  if (own && agrees(me, drawing(own, key), others.length >= few ? LIMIT : GLYPH_LIMIT)) return true
  if (!own && others.length < few) return true
  // Fewer than `few` broken cuts that all dropped the same sub-component (e.g. 𣊻/𣉱/𧬉 cutting
  // only 日 out of 8-contour 𣅽) must not vouch for each other when the cut keeps under half of
  // `own`'s contours.
  const ownContours = /** @type {any} */ (own)?.contours?.length ?? 0
  const pieceContours = /** @type {any} */ (piece)?.contours?.length ?? 0
  if (own && others.length < few && ownContours >= 5 && pieceContours * 2 < ownContours) {
    return false
  }
  // Fewer cuts than `few` vouch for a piece when `agree` of them agree, or all if there are fewer.
  const need =
    others.length >= few ? Math.max(agree, Math.ceil(share * others.length)) : Math.min(agree, others.length)
  if (need === 0) return false
  let agreeing = 0
  for (const other of others) {
    if (agreeing >= need) break
    if (agrees(me, drawing(other, key))) agreeing++
  }
  return agreeing >= need
}
