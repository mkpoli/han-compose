// @ts-check
// Whether a cut piece has lost a stroke of its operand or taken one of its neighbour's
// (han-compose `stroke_check.py`, kept line for line).
//
// A share of all ink misses a lost dot: the foot of 貝 is a few hundredths of 債. A stroke is
// measured on its own scale instead: the largest patch of one drawing that the other, widened by
// half a stroke, leaves uncovered and that stays at least half a stroke thick, in squared stroke
// widths. Both drawings fill a frame of the piece's own proportions, so a part squeezed into a
// narrow column keeps the stroke width it is drawn with.
//
// A surround is drawn around what it holds: the head of 虍 is a third of 慮 and half of 虎. Its
// reference is compared once more with the hollow it leaves brought to the piece's own.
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

/** Where the part a surround holds lies in the surround's box, as the [column, row] of a cell of the
 *  box cut in thirds: 0 at the left or top, 1 in the middle, 2 at the right or bottom.
 *  @type {Record<string, [number, number]>} */
export const HOLLOWS = {
  '⿴0': [1, 1],
  '⿵0': [1, 2],
  '⿶0': [1, 0],
  '⿷0': [2, 1],
  '⿼0': [0, 1],
  '⿸0': [2, 2],
  '⿹0': [0, 2],
  '⿺0': [2, 0],
  '⿽0': [0, 0]
}
/** The least share of the box's side a hollow takes for its edges to be brought to another's. */
const HOLLOW = 0.15
/** The most one side of an edge is stretched or squeezed for that: 广 without its dot has a head
 *  half as high as a whole one, and must not be taken for one. */
const STRETCH = 1.5
/** `LIMIT` once the hollows are brought together: nothing is left then but a difference in strokes. */
const FOLDED_LIMIT = 0.5
/** The most of either drawing's ink left uncovered then: a thin bar's loss is too thin for a patch. */
const FOLDED_SHARE = 0.05

/** @typedef {{ contours: { light: ArrayLike<number> }[], box: number[] }} Outlined */

/** The aspect (width over height) of a part's box. @param {Outlined} part */
export const aspectOf = (part) =>
  Math.max(part.box[2] - part.box[0], 1) / Math.max(part.box[3] - part.box[1], 1)

/** @typedef {[number[], number[]][]} Moves how the shares of a box move, across x and down y */

/** A part's ink stretched to a frame of `aspect` centred in a SIZE × SIZE square, with the edges of
 *  its hollow moved as `moves` says.
 *  @param {Outlined} part @param {number} aspect @param {number} [size] @param {Moves | null} [moves] */
export function framed(part, aspect, size = SIZE, moves = null) {
  const [x0, y0, x1, y1] = part.box
  const w = Math.max(x1 - x0, 1e-6),
    h = Math.max(y1 - y0, 1e-6)
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2
  // The square's span in the box's units: the frame's long side fills the square.
  const [sx, sy] = aspect >= 1 ? [w, h * aspect] : [w / aspect, h]
  // @ts-ignore: geometry.js reads plain arrays
  const drawn = rings(part.contours, part.contours.map((c) => c.light), 2)
  return fill(
    moves ? folded(drawn, part.box, moves) : drawn,
    size,
    [cx - sx / 2, cy - sy / 2, cx + sx / 2, cy + sy / 2]
  )
}

/** The largest empty rectangle of a drawing that covers the middle of `cell` and reaches the sides of
 *  the ink `cell` lies on: [left, top, right, bottom] as shares of the ink's box, or null when the
 *  drawing leaves no such room. @param {Uint8Array} mask @param {[number, number]} cell */
export function hollow(mask, cell, size = SIZE) {
  let r0 = size,
    r1 = -1,
    c0 = size,
    c1 = -1
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (mask[r * size + c]) {
        r0 = Math.min(r0, r)
        r1 = Math.max(r1, r)
        c0 = Math.min(c0, c)
        c1 = Math.max(c1, c)
      }
  if (r1 < 0) return null
  const h = r1 - r0 + 1,
    w = c1 - c0 + 1,
    middle = Math.floor(w / 2),
    half = Math.floor(h / 2)
  // Each row's room: from the side `cell` lies on, or about the middle column, up to its ink.
  const lefts = new Int32Array(h),
    rights = new Int32Array(h)
  for (let r = 0; r < h; r++) {
    let left = 0,
      right = w
    for (let c = 0; c < w; c++) {
      if (!mask[(r0 + r) * size + c0 + c]) continue
      if (cell[0] === 2 || (cell[0] === 1 && c <= middle)) left = c + 1
      else right = Math.min(right, c)
    }
    lefts[r] = left
    rights[r] = right
  }
  let best = 0,
    found = null
  const lastTop = cell[1] === 0 ? 0 : cell[1] === 1 ? half : h - 1
  for (let top = 0; top <= lastTop; top++) {
    let left = 0,
      right = w
    for (let end = top + 1; end <= h; end++) {
      left = Math.max(left, lefts[end - 1])
      right = Math.min(right, rights[end - 1])
      if (cell[0] === 1 && left > middle) break
      if ((cell[1] === 2 && end < h) || (cell[1] === 1 && end <= half)) continue
      if (right - left < HOLLOW * w || end - top < HOLLOW * h) continue
      const area = (right - left) * (end - top)
      if (area > best) {
        best = area
        found = [left / w, top / h, right / w, end / h]
      }
    }
  }
  return found
}

/** What brings the edges of the hollow `theirs` to `mine`, across x and down y: the shares of the box
 *  to move and where each goes. Null when a side would be stretched or squeezed too far.
 *  @param {number[]} mine @param {number[]} theirs @returns {Moves | null} */
export function folds(mine, theirs) {
  /** @type {Moves} */
  const out = []
  for (const a of [0, 1]) {
    const source = [0],
      target = [0]
    for (const k of [a, a + 2])
      if (theirs[k] > 0 && theirs[k] < 1 && mine[k] > 0 && mine[k] < 1) {
        source.push(theirs[k])
        target.push(mine[k])
      }
    source.push(1)
    target.push(1)
    for (let i = 1; i < source.length; i++) {
      const ratio = (target[i] - target[i - 1]) / Math.max(source[i] - source[i - 1], 1e-6)
      if (!(ratio >= 1 / STRETCH && ratio <= STRETCH)) return null
    }
    out.push([source, target])
  }
  return out
}

/** `v` moved along the line through `source` → `target`. @param {number} v @param {number[]} source @param {number[]} target */
function moved(v, source, target) {
  if (v <= 0) return 0
  for (let i = 1; i < source.length; i++)
    if (v <= source[i])
      return target[i - 1] + ((v - source[i - 1]) * (target[i] - target[i - 1])) / (source[i] - source[i - 1])
  return 1
}

/** Rings (y up) with the edges of their hollow moved as `folds` says; edges crossing an interior
 *  fold line are split there first so diagonal strokes stay invariant to collinear vertices.
 *  @param {any[]} drawn @param {number[]} box @param {Moves} moves */
function folded(drawn, [x0, y0, x1, y1], [[xs, xt], [ys, yt]]) {
  const w = Math.max(x1 - x0, 1e-6),
    h = Math.max(y1 - y0, 1e-6)
  const xKnots = xs.slice(1, -1),
    yKnots = ys.slice(1, -1)
  return drawn.map((ring) => {
    const n = ring.length
    if (n < 4) return ring.slice()
    /** @type {number[]} */
    const out = []
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n
      const u0 = (ring[i] - x0) / w,
        v0 = (y1 - ring[i + 1]) / h
      const u1 = (ring[j] - x0) / w,
        v1 = (y1 - ring[j + 1]) / h
      const ts = [0]
      for (const k of xKnots) {
        if ((u0 < k && u1 > k) || (u0 > k && u1 < k)) ts.push((k - u0) / (u1 - u0))
      }
      for (const k of yKnots) {
        if ((v0 < k && v1 > k) || (v0 > k && v1 < k)) ts.push((k - v0) / (v1 - v0))
      }
      ts.sort((a, b) => a - b)
      let prev = -1
      for (const t of ts) {
        if (t - prev < 1e-9) continue
        prev = t
        const u = u0 + t * (u1 - u0),
          v = v0 + t * (v1 - v0)
        out.push(x0 + w * moved(u, xs, xt), y1 - h * moved(v, ys, yt))
      }
    }
    return new Float64Array(out)
  })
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

/** The share of `mask` that `wide` leaves uncovered. @param {Uint8Array} mask @param {Uint8Array} wide */
function bare(mask, wide) {
  let ink = 0,
    left = 0
  for (let i = 0; i < mask.length; i++) {
    ink += mask[i]
    left += mask[i] & (1 - wide[i])
  }
  return ink ? left / ink : 0
}

/** `agrees` for a reference whose hollow was brought to the piece's: held closer, by the largest patch
 *  and by all the ink either leaves uncovered. @param {Drawing} piece @param {Drawing} reference */
export function matches(piece, reference) {
  const by = Math.max(1, pyRound(pairWidth(piece, reference) / 2))
  return (
    bare(reference.mask, piece.widened(by)) <= FOLDED_SHARE &&
    bare(piece.mask, reference.widened(by)) <= FOLDED_SHARE &&
    agrees(piece, reference, FOLDED_LIMIT)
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

/** `drawingOf` a surround with the hollow it leaves moved as `moves` says.
 *  @param {Outlined} part @param {number} key @param {Moves} moves */
export const refoldedDrawing = (part, key, moves) => new Drawing(framed(part, keyedAspect(key), SIZE, moves))

/** An aspect in steps of 5%, so that the cuts of one place share their references' drawings. @param {number} aspect */
export const aspectKey = (aspect) => Math.round(Math.log(aspect) * 20)
/** The aspect `aspectKey` names. @param {number} key */
export const keyedAspect = (key) => Math.exp(key / 20)

/** Whether a piece holds the strokes of its operand's own glyph `own`, or those of enough of the
 *  other cuts of its place (`share` of them and at least `agree`; of fewer than `few`, `agree` or
 *  all), so that a positional form its hosts share stands. With no glyph of its own and fewer than
 *  `few` other cuts it stays; a lone cut unlike its glyph does not. A surround, whose held part lies in
 *  `cell`, also agrees with a reference `refolded` to its own hollow.
 *  @template P @param {P} piece @param {P | null} own @param {P[]} others
 *  @param {(part: P, key: number) => Drawing} drawing @param {number} aspect
 *  @param {{ few: number, agree: number, share: number }} rule
 *  @param {[number, number] | null} [cell] @param {((part: P, key: number, moves: Moves) => Drawing) | null} [refolded] */
export function kept(piece, own, others, drawing, aspect, { few, agree, share }, cell = null, refolded = null) {
  const key = aspectKey(aspect),
    me = drawing(piece, key)
  const room = cell && refolded ? hollow(me.mask, cell) : null
  /** @param {P} part @param {number} limit */
  const alike = (part, limit) => {
    const reference = drawing(part, key)
    if (agrees(me, reference, limit)) return true
    // A lost dot leaves a flat head as well: a piece with fewer outlines than its fellow has lost one.
    const outlines = (/** @type {any} */ p) => p?.contours?.length ?? 0
    const theirs = room && cell && outlines(piece) >= outlines(part) ? hollow(reference.mask, cell) : null
    const moves = room && theirs ? folds(room, theirs) : null
    return !!moves && !!refolded && matches(me, refolded(part, key, moves))
  }
  if (own && alike(own, others.length >= few ? LIMIT : GLYPH_LIMIT)) return true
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
    if (alike(other, LIMIT)) agreeing++
  }
  return agreeing >= need
}
