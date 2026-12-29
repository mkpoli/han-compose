// Parts turned by an angle, ⿿[90]足. The outlines themselves are turned, so a turned part is weighted
// and measured where it stands. `turned_parts.py` is the same in Python.
import { derived, drawnBox, drawnContours, mapped, runsBack, scaleOf, union } from './geometry.js'
import { fitNestedHostChains } from './host-chain.js'

/** Below this a share of a turn is none: 45 and 45 make a quarter. */
const NONE = 1e-9

/** The most a part turned by other than a quarter grows to fill its region. */
const GROWN = 1.4

/** The room a part is composed in so that it fills `region` once turned: on its side for a quarter turn.
 *  @param {number[]} region @param {number} angle */
export function turnedRoom(region, angle) {
  if (angle % 180 !== 90) return region
  const [x0, y0, x1, y1] = region, x = (x0 + x1) / 2, y = (y0 + y1) / 2
  return [x - (y1 - y0) / 2, y - (x1 - x0) / 2, x + (y1 - y0) / 2, y + (x1 - x0) / 2]
}

/** A turn, and whatever mirrors and stretches lie between turns: `m` the turned axes, row by row, `from` a point and `to`
 *  where it goes, `size` how much is grown.
 *  @typedef {{ m: number[], size: number, from: number[], to: number[] }} Turn */
/** A point turned. @param {Turn} turn @param {number} x @param {number} y @returns {[number, number]} */
const at = ({ m, size, from, to }, x, y) => {
  const dx = x - from[0], dy = y - from[1]
  return [to[0] + (dx * m[0] + dy * m[1]) * size, to[1] + (dx * m[2] + dy * m[3]) * size]
}
/** Flat points turned. @param {Turn} turn @param {ArrayLike<number>} row */
function turnedPoints(turn, row) {
  const out = new Float64Array(row.length)
  for (let i = 0; i < out.length; i += 2) [out[i], out[i + 1]] = at(turn, row[i], row[i + 1])
  return out
}
/** Whether a turn lays the upright axis on its side. @param {Turn} turn */
const onSide = ({ m }) => Math.abs(m[0]) < NONE && Math.abs(m[3]) < NONE
/** Whether a turn keeps boxes boxes. @param {Turn} turn */
const isSquare = turn => onSide(turn) || Math.abs(turn.m[1]) < NONE && Math.abs(turn.m[2]) < NONE

/** What holds along each axis once turned: a part on its side exchanges them, one between mixes them.
 *  @param {Turn} turn @param {number[]} v */
const across = (turn, v) => onSide(turn) ? [v[1], v[0]] : isSquare(turn) ? v : [Math.sqrt(v[0] * v[1]), Math.sqrt(v[0] * v[1])]

/** The box round a box once turned. @param {Turn} turn @param {number[]} box */
export const boxOf = (turn, [x0, y0, x1, y1]) => bounds([turnedPoints(turn, [x0, y0, x1, y0, x1, y1, x0, y1])])
/** The box of an empty slot once turned: what stands in it turns with it, so it keeps its size.
 *  @param {Turn} turn @param {number[]} box */
export function slotOf(turn, box) {
  if (isSquare(turn)) return boxOf(turn, box)
  const [x, y] = at(turn, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
  const w = (box[2] - box[0]) / 2 * turn.size, h = (box[3] - box[1]) / 2 * turn.size
  return [x - w, y - h, x + w, y + h]
}
/** The turn by `angle` degrees clockwise about the region's middle.
 *  @param {number[]} region @param {number} angle @returns {Turn} */
function turnAbout(region, angle) {
  const middle = [(region[0] + region[2]) / 2, (region[1] + region[3]) / 2]
  const exact = angle % 90 === 0 ? [[1, 0], [0, 1], [-1, 0], [0, -1]][angle / 90] : null
  const [cos, sin] = exact ?? [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
  return { m: [cos, sin, -sin, cos], size: 1, from: middle, to: middle }
}
/** That turn, sized and moved so that the drawn `box` once turned stands in the middle of the region.
 *  @param {Turn} turn @param {number[]} region @param {number[]} box @returns {Turn} */
function seated(turn, region, box) {
  const w = box[2] - box[0], h = box[3] - box[1]
  if (!(w > 0 && h > 0)) return turn
  const size = Math.min((region[2] - region[0]) / w, (region[3] - region[1]) / h, GROWN)
  const middle = turn.from
  return { ...turn, size, to: [middle[0] - ((box[0] + box[2]) / 2 - middle[0]) * size, middle[1] - ((box[1] + box[3]) / 2 - middle[1]) * size] }
}
/** The turn of `boxes` into the region. @param {number[]} region @param {number} angle @param {number[][]} boxes */
export function turnInto(region, angle, boxes) {
  const turn = turnAbout(region, angle)
  return angle % 90 === 0 || !boxes.length ? turn : seated(turn, region, union(boxes.map(box => boxOf(turn, box))))
}

/** The box round flat points. @param {ArrayLike<number>[]} rows */
function bounds(rows) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const row of rows) for (let i = 0; i < row.length; i += 2) {
    box[0] = Math.min(box[0], row[i]); box[2] = Math.max(box[2], row[i])
    box[1] = Math.min(box[1], row[i + 1]); box[3] = Math.max(box[3], row[i + 1])
  }
  return box
}

/** Whether every contour of a part is still where a turn left it. @param {any} p */
const isTurned = p => p.part?.contours?.length > 0 && p.part.contours.every((/** @type {any} */ c) => c.upright && c.light === c.upright.drawn)

/** A placed part as it stands before any turn, and the turn from there to where it is drawn: itself and
 *  none, unless a turn inside this one has moved it.
 *  @param {any} p @returns {{ turn: Turn, contours: any[], scale: number[] }} */
function untilNow(p) {
  const [sx, sy] = scaleOf(p), middle = [(p.target[0] + p.target[2]) / 2, (p.target[1] + p.target[3]) / 2]
  const inner = isTurned(p) ? /** @type {Turn} */ (p.part.contours[0].upright.turn) : null
  if (!inner) {
    const light = drawnContours({ ...p, weight: [0, 0] }), heavy = drawnContours({ ...p, weight: [1, 1] })
    return { turn: { m: [1, 0, 0, 1], size: 1, from: middle, to: middle }, scale: [sx, sy], contours: p.part.contours.map((/** @type {any} */ c, /** @type {number} */ k) => ({
      light: light[k], heavy: heavy[k], scaled: [(c.scaled?.[0] ?? 1) * sx, (c.scaled?.[1] ?? 1) * sy],
      width: c.width && [c.width[0] * sx, c.width[1] * sy] })) }
  }
  // A part between the axes that was stretched since keeps the stretch in its turned axes.
  const mean = Math.sqrt(sx * sy), square = isSquare(inner), scale = onSide(inner) ? [sy, sx] : square ? [sx, sy] : [mean, mean]
  const m = square ? inner.m.slice() : inner.m.map((v, i) => v * [sx, sy][i >> 1] / mean)
  const to = [0, 1].map(axis => middle[axis] + (inner.to[axis] - (p.source[axis] + p.source[axis + 2]) / 2) * [sx, sy][axis])
  for (const flip of p.flips ?? []) {
    if (flip.x) { m[0] = -m[0]; m[1] = -m[1]; to[0] = 2 * flip.about[0] - to[0] }
    if (flip.y) { m[2] = -m[2]; m[3] = -m[3]; to[1] = 2 * flip.about[1] - to[1] }
  }
  /** @param {ArrayLike<number>} row */
  const sized = row => Float64Array.from(row, (v, i) => inner.from[i % 2] + (v - inner.from[i % 2]) * scale[i % 2])
  return { turn: { m, size: 1, from: inner.from, to }, scale, contours: p.part.contours.map((/** @type {any} */ { upright: u }) => ({
    light: sized(u.light), heavy: sized(u.heavy), scaled: u.scaled.map((/** @type {number} */ v, /** @type {number} */ i) => v * scale[i]),
    width: u.width?.map((/** @type {number} */ v, /** @type {number} */ i) => v * scale[i]) })) }
}

/** The placed parts turned by `angle` degrees clockwise within the region, in place.
 *  @param {any[]} parts @param {number[]} region @param {number} angle */
export function turnParts(parts, region, angle) {
  const about = turnAbout(region, angle)
  // The strokes that wait for their part's last box take the one they are turned in.
  fitNestedHostChains(parts)
  // Only what is seen is fitted into the region, and the room of an empty slot.
  const seen = parts.filter(p => !p.operandOnly && !p.cut), shown = seen.length ? seen : parts
  const rows = shown.flatMap(p => p.part.contours.length ? drawnContours({ ...p, weight: [0, 0] }).map((/** @type {ArrayLike<number>} */ row) => turnedPoints(about, row))
    : p.empty !== undefined ? [boxOf(about, drawnBox(p))] : [])
  const turn = angle % 90 === 0 || !rows.length ? about : seated(about, region, bounds(rows))
  for (const p of parts) {
    if (!p.part.contours.length) {
      p.target = slotOf(turn, drawnBox(p))
      p.source = p.target.slice()
    } else turnPart(p, turn)
    // A flip that moves nothing: repairs made for upright glyphs pass a part with flips over.
    p.flips = [{ x: false, y: false, about: turn.to }]
    delete p.hostPlacement
  }
}

/** @param {any} p @param {Turn} outer */
function turnPart(p, outer) {
  const { turn: inner, contours: stood, scale } = untilNow(p), back = runsBack(p), box = drawnBox(p), { size } = outer, { from } = inner
  const [a, b, c, d] = outer.m, [e, f, g, h] = inner.m
  const turn = { m: [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h], size: 1, from, to: at(outer, inner.to[0], inner.to[1]) }
  /** @param {ArrayLike<number>} row */
  const sized = row => Float64Array.from(row, (v, i) => from[i % 2] + (v - from[i % 2]) * size)
  const contours = p.part.contours.map((/** @type {any} */ contour, /** @type {number} */ k) => {
    const light = sized(stood[k].light), heavy = sized(stood[k].heavy), drawn = turnedPoints(turn, light)
    const scaled = stood[k].scaled.map((/** @type {number} */ v) => v * size), width = stood[k].width?.map((/** @type {number} */ v) => v * size)
    return { ...contour, light: drawn, heavy: turnedPoints(turn, heavy), scaled: across(turn, scaled), ...(width ? { width: across(turn, width) } : {}),
      upright: { light, heavy, scaled, width, turn, drawn } }
  })
  if (p.balanceBox) {
    // The room a stroke is weighted in, half its width and height, as it stands upright.
    const room = mapped(p.balanceBox, p.source, p.target)
    p.balanceHalf = p.balanceHalf ? p.balanceHalf.map((/** @type {number} */ v, /** @type {number} */ i) => v * size * scale[i])
      : [(room[2] - room[0]) / 2 * size, (room[3] - room[1]) / 2 * size]
    p.balanceBox = boxOf(outer, room)
  }
  // Turned by quarters a box stays a box; by any other angle the ink's own is closer.
  p.source = isSquare(outer) ? boxOf(outer, box) : bounds(contours.map((/** @type {any} */ c) => c.light))
  p.target = p.source.slice()
  p.part = derived({ reverse: back }, contours, p.source)
  if (onSide(outer)) {
    p.weight = [p.weight[1], p.weight[0]]
    if (p.weightLimit) p.weightLimit = [p.weightLimit[1], p.weightLimit[0]]
  }
  if (p.leafParts) divideUpright(p)
}

/** The points between two masters. @param {ArrayLike<number>} light @param {ArrayLike<number>} heavy @param {number[]} weight */
const mixed = (light, heavy, weight) => Float64Array.from(light, (v, k) => v + (heavy[k] - v) * weight[k % 2])

/** A part as its weight is changed: a turned one stands upright, `turned` lays what comes of it back.
 *  @param {any} p @returns {{ contours: any[], weight: number[], turned: (contours: any[]) => any[] } | null} */
export function standing(p) {
  if (!isTurned(p)) return null
  const { turn, weight } = p.part.contours[0].upright
  return {
    contours: p.part.contours.map((/** @type {any} */ c) => ({ ...c, light: c.upright.light, heavy: c.upright.heavy, scaled: c.upright.scaled, width: c.upright.width })),
    weight: weight ?? (onSide(turn) ? [p.weight[1], p.weight[0]] : p.weight),
    turned: contours => contours.map(c => { const light = turnedPoints(turn, c.light); return { ...c, light, heavy: light } }),
  }
}

/** Whether a part carries a weight; one turned between the axes has taken it into its outlines.
 *  @param {any} p */
export const isWeighted = p => Boolean(p.weight?.some(Boolean) || isTurned(p) && p.part.contours[0].upright.weight?.some(Boolean))

/** Neighbours kept apart, `[axis, first, second]`, once `parts` are turned, or mirrored (`angle` 0): a quarter
 *  turn stands them along the other axis. The first is the one now on the left or above, whatever mirrors lie
 *  between. Between the axes no gap is kept.
 *  @param {[number, any[], any[]][]} spaced @param {any[]} parts @param {number} angle @returns {[number, any[], any[]][]} */
export function turnedSpacing(spaced, parts, angle) {
  const turned = new Set(parts)
  return spaced.flatMap(pair => {
    const [axis, a, b] = pair, along = angle % 180 ? 1 - axis : axis
    if (![...a, ...b].every(p => turned.has(p))) return [pair]
    if (angle % 90) return []
    /** @param {any[]} group */
    const middle = group => { const box = union(group.map(drawnBox)); return box[along] + box[along + 2] }
    return [middle(a) < middle(b) === (along === 0) ? [along, a, b] : [along, b, a]]
  })
}

/** The operands a part is divided into at the end are told apart on its upright outlines.
 *  @param {any} p */
function divideUpright(p) {
  const divide = p.leafPartsUpright ?? p.leafParts
  p.leafPartsUpright = divide
  p.leafParts = (/** @type {any} */ part) => {
    if (!isTurned({ part })) return divide(part)
    const { turn, weight } = part.contours[0].upright
    const stood = derived(part, part.contours.map((/** @type {any} */ c) => {
      const { light, heavy, scaled, width } = c.upright
      return { ...c, light, heavy, scaled, width, upright: undefined }
    }))
    return divide(stood).map((/** @type {any[]} */ [piece, origin]) => [derived(part, piece.contours.map((/** @type {any} */ c) => {
      const { light, heavy, scaled = [1, 1], width } = c, drawn = turnedPoints(turn, weight ? mixed(light, heavy, weight) : light)
      return { ...c, light: drawn, heavy: weight ? drawn : turnedPoints(turn, heavy), scaled: across(turn, scaled), ...(width ? { width: across(turn, width) } : {}),
        upright: { light, heavy, scaled, width, turn, drawn, ...(weight ? { weight } : {}) } }
    })), origin])
  }
}

/** `balance` with every turned part shown to it upright: a stem lying down keeps a stem's width.
 *  @param {any[]} group @param {(group: any[]) => void} balance */
export function balanceUpright(group, balance) {
  if (!group.some(isTurned)) { balance(group); return }
  const seen = group.map(p => {
    if (!isTurned(p)) return null
    const turn = /** @type {Turn} */ (p.part.contours[0].upright.turn), side = onSide(turn), square = isSquare(turn)
    const contours = p.part.contours.map((/** @type {any} */ c) => ({ ...c, light: c.upright.light, heavy: c.upright.heavy, scaled: c.upright.scaled, width: c.upright.width }))
    const source = bounds(contours.map((/** @type {any} */ c) => c.light)), [sx, sy] = scaleOf(p)
    const scale = across(turn, [sx, sy])
    const middle = [(source[0] + source[2]) / 2, (source[1] + source[3]) / 2]
    const half = [(source[2] - source[0]) / 2 * scale[0], (source[3] - source[1]) / 2 * scale[1]]
    /** @param {number[]} v */
    const round = v => [middle[0] - v[0], middle[1] - v[1], middle[0] + v[0], middle[1] + v[1]]
    return { view: { ...p, part: derived(p.part, contours, source), source, target: round(half), flips: undefined,
      balanceBox: p.balanceBox && p.balanceHalf ? round(p.balanceHalf) : undefined,
      ...(p.weightLimit && side ? { weightLimit: [p.weightLimit[1], p.weightLimit[0]] } : {}) }, half, middle, side, square }
  })
  balance(group.map((p, i) => seen[i]?.view ?? p))
  group.forEach((p, i) => {
    const was = seen[i]
    if (!was) return
    const { view, half, middle, side, square } = was
    // A lone stroke is brought to its width by its box.
    const grown = [0, 1].map(axis => half[axis] > 0 ? (view.target[axis + 2] - view.target[axis]) / 2 / half[axis] : 1)
    if (square) {
      p.weight = side ? [view.weight[1], view.weight[0]] : view.weight
      const x = (p.target[0] + p.target[2]) / 2, y = (p.target[1] + p.target[3]) / 2
      const w = (p.target[2] - p.target[0]) / 2 * grown[side ? 1 : 0], h = (p.target[3] - p.target[1]) / 2 * grown[side ? 0 : 1]
      p.target = [x - w, y - h, x + w, y + h]
      return
    }
    // Between the axes neither master's growth lies along x or y: the part is weighted, then turned.
    p.weight = [0, 0]
    p.part = derived(p.part, p.part.contours.map((/** @type {any} */ c) => {
      /** @param {ArrayLike<number>} row */
      const sized = row => Float64Array.from(row, (v, k) => middle[k % 2] + (v - middle[k % 2]) * grown[k % 2])
      const light = sized(c.upright.light), heavy = sized(c.upright.heavy), drawn = turnedPoints(c.upright.turn, mixed(light, heavy, view.weight))
      return { ...c, light: drawn, heavy: drawn, upright: { ...c.upright, light, heavy, weight: view.weight, drawn } }
    }), p.part.box)
  })
}
