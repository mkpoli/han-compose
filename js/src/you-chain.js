import { backwards, derived, fitted, mapped, partInk, partOf, placed, rings, segments, union } from './geometry.js'
import { nativeStroke, strokeDonor } from './stroke-donors.js'
import { outlineDigest } from './sha256.js'
import { drawingChain } from './chain-corrections.js'

const key = '#(-㇝x1㇇)'

/** Whether `node` is the Korean hooked `又` chain (`#(-㇝x1㇇)` or its legacy spelling).
 * @param {any} node */
export const isYouChain = node => typeof node === 'string' && (node === key || drawingChain(node) === key)

// The Korean form joins a short rising entry to the top bar of 又.
// GlyphWiki u53c8-k: (33,65)–(47,51)–(57,31) in a glyph spanning
// x=14..177, y=31..183. The fourth stroke is absent from neutral 又.
// https://glyphwiki.org/wiki/u53c8-k
// The join is measured on the top bar of each pinned font. In faces that
// leave the descending stroke open, lift its cap to meet the rising entry.
/** @typedef {{ range: number[], bottom: number, top: number, offset: number[] }} Lift */
/** @typedef {{ digest: string, join: number[], lift?: Lift, normal?: number, dx?: number, dy?: number }} FaceSpec */
/** @type {Record<string, FaceSpec>} */
const faces = {
  sans: { digest: '8b123e3ca5d0eb7924c9a14d7dcf5982f52ebc79c329347738e59c37343e6aac', join: [238, 700], normal: 0.90, dx: 26 / 163, dy: 33 / 152, lift: { range: [0, 12], bottom: 350, top: 643, offset: [8, 39] } },
  serif: { digest: '86a008042f8ebd2d74e7ff3778dd4f0e24de475601fe8ec5a8b44fce9b0397b3', join: [265, 717] },
  fangsong: { digest: 'e36142f5efedd52ad519f1267258909d84257af84dad8dc407496bd0a2c48b3a', join: [359, 606], lift: { range: [0, 17], bottom: 305, top: 457, offset: [12, 132] } },
  regular: { digest: '8fb4ee9e664e6ce36092ce2f519383667f998f4a1fdfca0d4a19806667ce534d', join: [268, 603] },
  'pen-writing': { digest: '398d3e4fb7d885c4b1bf299f9fb91bb022324392c47158fd61b89e5c9437dbe2', join: [313, 638], lift: { range: [4, 18], bottom: 320, top: 578, offset: [10, 41] } },
  woodblock: { digest: 'ebf3d82b16c38be7d8247590416c12493f10aaae6d34c41ae212dca27a294601', join: [285, 819] },
}

/** @param {string} chain @param {string} style */
export function youChainDonors(chain, style) {
  if (chain !== key || !Object.hasOwn(faces, style)) return []
  const donor = strokeDonor('㇀', style)
  return donor ? ['又', '㇀', donor] : ['又', '㇀']
}

/** @param {any} body @param {Lift} spec */
function raisedCap(body, spec) {
  const { range: [first, last], bottom, top, offset: [dx, dy] } = spec
  const c = body.contours[0]
  /** @param {Float64Array} points */
  const move = points => {
    const result = points.slice()
    for (let k = 2 * first; k < points.length && k <= 2 * last; k += 2) {
      const weight = Math.max(0, Math.min(1, (c.light[k + 1] - bottom) / (top - bottom)))
      result[k] += dx * weight
      result[k + 1] += dy * weight
    }
    return result
  }
  return derived(body, [{ ...c, light: move(c.light), heavy: move(c.heavy) }, ...body.contours.slice(1)])
}

/** @param {any} stroke @param {number[]} body @param {FaceSpec} face @param {{ xBoost?: number, yBoost?: number, wBoost?: number, lenBoost?: number }} [comp] */
function risingEntry(stroke, body, face, { xBoost = 1, yBoost = 1, wBoost = 1, lenBoost = 1 } = {}) {
  const tip = face.join
  const [left, bottom, right, top] = stroke.box
  const w = right - left, h = top - bottom, source = Math.hypot(w, h)
  const dx = (face.dx ?? 24 / 163) * (body[2] - body[0]) * xBoost * lenBoost
  const dy = (face.dy ?? 34 / 152) * (body[3] - body[1]) * yBoost * lenBoost
  const length = Math.hypot(dx, dy)
  if (!(w > 0 && h > 0 && length > 0)) return null
  const normal = (face.normal ?? Math.sqrt(length / source)) * wBoost
  /** @param {Float64Array} points */
  const fit = points => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] - right, y = points[i + 1] - top
      const along = (x * w + y * h) / (source * source)
      const across = (y * w - x * h) / source * normal / length
      out[i] = tip[0] + dx * along - dy * across
      out[i + 1] = tip[1] + dy * along + dx * across
    }
    return out
  }
  return derived(stroke, stroke.contours.map((/** @type {any} */ c) => ({ ...c, light: fit(c.light), heavy: fit(c.heavy) })))
}

/** The ink runs a line crosses in a part's flattened outline, joined where they overlap.
 * @param {number[][]} outline @param {number} at @param {0 | 1} axis 0 for the runs along x at height
 *   `at`, 1 for the runs along y at abscissa `at`. @returns {number[][]} */
function inkRuns(outline, at, axis) {
  /** @type {number[][]} */
  const hits = []
  for (const ring of outline) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      const u = ring[i + 1 - axis], v = ring[j + 1 - axis]
      if ((u <= at) === (v <= at)) continue
      hits.push([ring[i + axis] + (ring[j + axis] - ring[i + axis]) * (at - u) / (v - u), v > u ? 1 : -1])
    }
  }
  hits.sort((a, b) => a[0] - b[0])
  const runs = []
  let depth = 0, from = 0
  for (const [x, turn] of hits) {
    if (!depth) from = x
    depth += turn
    if (!depth && x > from) runs.push([from, x])
  }
  return runs
}

const STEPS = 160
/** The gaps between the bar and `乀`, as shares of the cut's height: up to the first the stroke is
 *  carried into the bar, and from the second on the stroke is the short `丶` of 欢, which stands apart from the bar. */
const TOUCHING = 0.02, APART = 0.075

/** The outline that carries a tracked stroke's head on to height `y`, each edge the way it runs there.
 * @param {number[][]} track @param {number} y0 @param {number} step @param {number} y */
function carried(track, y0, step, y) {
  // The cap itself is cut aslant: read the edges from the rows below it, where the stroke has its full width.
  const from = track[Math.max(0, track.length - 9)], under = track[Math.max(0, track.length - 21)]
  const at = y0 + (from[0] + 0.5) * step, on = (y - at) / Math.max(1, (from[0] - under[0]) * step)
  const [left, right] = [1, 2].map(edge => from[edge] + (from[edge] - under[edge]) * on)
  return [[from[1], at], [from[2], at], [right, y], [left, y]]
}

/** `piece` with the head of its descending stroke moved `by` to the right, giving way evenly down to the
 *  crossing, which stays. Only the stroke's own outline moves, in both masters alike.
 * @param {any} piece @param {{ track: number[][], headY: number }} head @param {number} by */
function headMoved(piece, { track, headY }, by) {
  const foot = track[0][0], rise = headY - foot, slack = 0.03 * (piece.box[2] - piece.box[0])
  return derived(piece, piece.contours.map((/** @type {any} */ c) => {
    const offsets = new Float64Array(c.light.length / 2)
    for (let i = 0; i < offsets.length; i++) {
      const x = c.light[2 * i], y = c.light[2 * i + 1]
      if (y <= foot || y > headY + 0.02 * (piece.box[3] - piece.box[1])) continue
      const [, l, r] = track[Math.min(track.length - 1, Math.round((y - foot) / (track[1][0] - foot)))]
      if (x > l - slack && x < r + slack) offsets[i] = by * Math.min(1, (y - foot) / rise) ** 1.5
    }
    const move = (/** @type {Float64Array} */ points) => points.map((v, i) => i % 2 ? v : v + offsets[i >> 1])
    return { ...c, light: move(c.light), heavy: move(c.heavy) }
  }))
}

/** Where the descending stroke of a cut of `又` starts: followed upward from the crossing until it
 *  meets the bar or ends below it. Null where the outline has no such crossing.
 * @param {any} piece */
function descendingHead(piece) {
  const outline = rings(piece.contours, piece.contours.map((/** @type {any} */ c) => c.light))
  const [x0, y0, x1, y1] = piece.box, w = x1 - x0, h = y1 - y0, step = h / STEPS
  const rows = Array.from({ length: STEPS }, (_, i) => inkRuns(outline, y0 + (i + 0.5) * step, 0))
  // Above the crossing a row meets two strokes, below it one; above a short `丶` it meets one again.
  let at = -1, parted = false
  for (let i = Math.round(0.85 * STEPS); i > 0.1 * STEPS; i--) {
    if (rows[i].length > 1) parted = true
    else if (parted && rows[i].length === 1 && rows[i][0][1] - rows[i][0][0] < 0.4 * w) { at = i; break }
  }
  if (at < 0) return null
  while (at < STEPS && rows[at].length === 1) at++
  if (at >= STEPS) return null
  let run = rows[at][0]
  const track = [[at, ...run]]
  // Ink left of the stroke that runs into it is the face's own entry while `㇇` still stands apart; the
  // bar's end, hanging as a wedge, meets both strokes at once.
  let beside = 0, entered = false
  for (at++; at < STEPS; at++) {
    const next = rows[at].find(([l, r]) => l < run[1] && r > run[0])
    if (!next) break
    // The run widens at once where the stroke enters the bar.
    const recent = track[Math.max(0, track.length - 6)]
    if (next[1] - next[0] > 1.8 * (recent[2] - recent[1]) + 0.02 * w) {
      entered = beside > 0 && rows[at].some(([l]) => l > next[1])
      break
    }
    if (rows[at].some(([, r]) => r < next[0])) beside++
    run = next
    track.push([at, ...run])
  }
  if (track.length < 8) return null
  const last = track[track.length - 1], low = track[Math.floor(0.45 * track.length)]
  const high = track[Math.floor(0.85 * (track.length - 1))]
  const mid = (/** @type {number[]} */ t) => (t[1] + t[2]) / 2
  const slope = (mid(high) - mid(low)) / Math.max(1, (high[0] - low[0]) * step)
  const headY = y0 + (last[0] + 1) * step, highY = y0 + (high[0] + 0.5) * step
  const above = inkRuns(outline, mid(last), 1).find(([, top]) => top > headY + step)
  const gap = above ? Math.max(0, above[0] - headY) : Infinity
  if (gap > TOUCHING * h && gap < APART * h) return null
  const joined = above !== undefined && gap <= TOUCHING * h
  // A stroke running into the bar reaches it at `headY`; one ending below meets the bar's own underside.
  const under = joined ? Math.max(headY, above[0]) : headY
  const y = joined ? (under + above[1]) / 2 : headY - step
  const x = joined ? mid(high) + slope * (y - highY) : last[1] + 0.25 * (last[2] - last[1])
  const bar = joined ? inkRuns(outline, y, 0).find(([l, r]) => l <= x + 0.05 * w && r > x) : undefined
  return {
    x, y, headY: under, track: track.map(([row, l, r]) => [y0 + (row + 0.5) * step, l, r]), hooked: entered || beside >= 0.05 * STEPS,
    left: bar?.[0] ?? null, thick: joined ? above[1] - under : null,
    neck: joined ? carried(track, y0, step, y) : null,
  }
}

/** @param {Float64Array | number[]} points */
function signedArea(points) {
  let sum = 0
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length
    sum += points[i] * points[j + 1] - points[j] * points[i + 1]
  }
  return sum
}

/** A contour drawn the other way round, in both masters.
 * @param {any} c */
function reversedContour(c) {
  const [light, heavy] = [c.light, c.heavy].map(points => /** @type {[string, number[][]][]} */ (backwards(segments(c.ops, points))))
  /** @param {[string, number[][]][]} segs */
  const points = segs => Float64Array.from(segs.flatMap(([, pts]) => pts.flat()))
  return { ...c, ops: light.map(([op, pts]) => [op, pts.length, false]), light: points(light), heavy: points(heavy) }
}

/** `piece` read by its heavy master.
 * @param {any} piece */
const heavier = piece => ({ ...piece, contours: piece.contours.map((/** @type {any} */ c) => ({ ...c, light: c.heavy })) })

/** `piece` with the contours of its entry, one rigid part.
 * @param {any} piece @param {any[]} added */
function hooked(piece, added) {
  // Every contour that adds ink runs the way the body's outer contour does.
  const body = piece.contours.map((/** @type {any} */ c) => signedArea(c.light))
    .reduce((/** @type {number} */ a, /** @type {number} */ b) => Math.abs(b) > Math.abs(a) ? b : a)
  const wind = (/** @type {any} */ c) => signedArea(c.light) * body < 0 ? reversedContour(c) : c
  return Object.assign(derived(piece, [...piece.contours, ...added.map(wind)]), { rigid: true })
}

/** A four-cornered contour with its light and heavy corners.
 * @param {any} like @param {number[][]} light @param {number[][]} heavy */
const quad = (like, light, heavy) => ({
  ...like, ops: ['M', 'L', 'L', 'L'].map(op => [op, 1, false]),
  light: Float64Array.from(light.flat()), heavy: Float64Array.from(heavy.flat()),
})

/** The entry of a short `丶` in a face of even strokes: as thick as the stroke, its upper edge
 *  running on along the stroke's cap, so that the two turn in one clean corner.
 * @param {number[][]} track @param {number} reach */
function flushEntry(track, reach) {
  const low = track[Math.floor(0.45 * track.length)], high = track[Math.floor(0.8 * track.length)]
  const run = (low[1] + low[2] - high[1] - high[2]) / 2, fall = low[0] - high[0], long = Math.hypot(run, fall)
  const [ax, ay] = [run / long, fall / long], thick = (high[2] - high[1]) * -ay
  // A row is read at its middle: the outline reaches half a row past it.
  const last = track[track.length - 1], row = track[1][0] - track[0][0], [x, y] = [last[2], last[0] + row / 2]
  // The cap runs from that corner down to the stroke's leftmost point.
  const tail = track.reduce((a, b) => b[1] < a[1] ? b : a), side = tail[0] + 1.5 * row, cap = Math.hypot(x - tail[1], y - side)
  const [cx, cy] = cap > 0.6 * thick ? [(tail[1] - x) / cap, (side - y) / cap] : [ay, -ax]
  const end = [x + cx * reach, y + cy * reach]
  return [[x, y], end, [end[0] + ax * thick, end[1] + ay * thick], [x + ax * thick, y + ay * thick]]
}

/** The width `乀` leaves between its head and the bar's left end for the entry, of the cut's width, in the
 *  faces whose outlines are drawn with a pen of even width or a serif. The written faces keep their own. */
/** @type {Record<string, number>} */
const ROOM = { sans: 0.2, serif: 0.2, woodblock: 0.14 }

/** Attach the face's rising entry onto a native positional cut of `又` (R of 叹, B of 受, L of 欢), at
 *  the head of its own descending stroke. The entry ends just past the bar's left end, clear of the part
 *  beside it. A cut its face already draws with the entry is returned as it is.
 *  @param {import('./compose.js').Composer} composer @param {any} cut */
export function youHookPiece(composer, cut) {
  let piece = cut
  if (!piece?.contours?.length || [key, '又', '㇀', '㇝', '㇇'].some(char => composer.excluded(char))) return null
  const face = faces[composer.fontStyle]
  if (!face) return null
  const direct = composer.glyphRecord('㇀'), donor = strokeDonor('㇀', composer.fontStyle)
  const stroke = direct?.v === 1 ? partOf(direct) : donor && !composer.excluded(donor)
    ? nativeStroke('㇀', composer.fontStyle, char => composer.glyphRecord(char)) : null
  if (!stroke) return null
  const [x0, y0, x1, y1] = piece.box, bw = x1 - x0, bh = y1 - y0
  if (!(bw > 0 && bh > 0)) return null
  let head = descendingHead(piece)
  if (!head) return null
  if (head.hooked) return piece
  // A Gothic such as Malgun starts 乀 well in from the bar's end and hangs the entry in the room between.
  const room = (ROOM[composer.fontStyle] ?? 0) * Math.min(bw, 0.8 * bh)
  if (head.left !== null && head.x - head.left < room) {
    piece = headMoved(piece, head, room - (head.x - head.left))
    head = descendingHead(piece) ?? head
  }
  const dxOf = face.dx ?? 24 / 163, dyOf = face.dy ?? 34 / 152
  // A narrow cut stands close to its neighbour: the entry keeps to the bar's end.
  const past = 0.0625 * Math.min(1, bw / bh) ** 4 * Math.min(bw, bh)
  const [left, bottom, right, top] = stroke.box
  const long = Math.hypot(right - left, top - bottom)
  if (!(long > 0)) return null
  const reaching = (/** @type {number} */ dx) => {
    // The entry rises as steeply as on the standalone glyph, or more to keep the length of a stroke.
    const dy = Math.max(ROOM[composer.fontStyle] ? (head.left === null ? 0.15 : 0.21) * bh : 0, Math.min(0.28 * bh, dx * dyOf / dxOf * 0.89))
    const normal = face.normal
      ? face.normal * (head.thick ? Math.min(1.05, Math.max(0.7, head.thick / 75)) : 0.95)
      : Math.sqrt(Math.hypot(dx, dy) / long)
    return risingEntry(stroke, [0, 0, 1, 1], { ...face, join: [head.x, head.y], normal, dx, dy })
  }
  if (head.left === null && face.normal) {
    const reach = 0.13 * bh + 0.1 * bw
    const heavy = descendingHead(heavier(piece)) ?? head
    return hooked(piece, [quad(piece.contours[0], flushEntry(head.track, reach), flushEntry(heavy.track, reach))])
  }
  const reach = head.left === null ? 1.22 * dxOf * bw : Math.min(0.24 * bw, head.x - head.left + past)
  let entry = reaching(reach)
  // The butt of the entry stands out past its axis: its ink, not its axis, ends at `reach`.
  if (entry && head.left !== null) entry = reaching(Math.max(0.12 * bw, 2 * reach - (head.x - entry.box[0])))
  if (!entry) return null
  const added = [...entry.contours]
  // Sans cuts the head aslant just under the bar, which leaves a slit beside the entry.
  if (head.neck && face.normal) {
    added.push(quad(added[0], head.neck, descendingHead(heavier(piece))?.neck ?? head.neck))
  }
  return hooked(piece, added)
}

/** @param {import('./compose.js').Composer} composer @param {string} chain @param {number[]} region @param {boolean} atRoot */
export function youChainParts(composer, chain, region, atRoot) {
  if (chain !== key || [key, '又', '㇀', '㇝', '㇇'].some(char => composer.excluded(char))) return null
  const face = faces[composer.fontStyle], record = composer.glyphRecord('又')
  if (!face || record?.v !== 1 || outlineDigest(record.p) !== face.digest) return null
  const direct = composer.glyphRecord('㇀'), donor = strokeDonor('㇀', composer.fontStyle)
  const stroke = direct?.v === 1 ? partOf(direct) : donor && !composer.excluded(donor)
    ? nativeStroke('㇀', composer.fontStyle, char => composer.glyphRecord(char)) : null
  if (!stroke) return null
  const glyph = partOf(record)
  const body = face.lift ? raisedCap(glyph, face.lift) : glyph
  let comp
  if (!atRoot) {
    const bw = body.box[2] - body.box[0], bh = body.box[3] - body.box[1]
    const fitBox = fitted(body.box, region, composer.C.STRETCH)
    const sx = bw > 0 ? (fitBox[2] - fitBox[0]) / bw : 1
    const sy = bh > 0 ? (fitBox[3] - fitBox[1]) / bh : 1
    const aspect = sy > 0 ? sx / sy : 1
    comp = {
      xBoost: aspect < 1 ? Math.min(1.85, Math.pow(1 / aspect, 0.90)) : 1,
      yBoost: aspect > 1 ? Math.min(1.5, Math.pow(aspect, 0.5)) : 1,
      wBoost: aspect < 1 ? Math.min(1.45, Math.pow(1 / aspect, 0.45)) : 1,
      lenBoost: 1.05,
    }
  }
  const rising = risingEntry(stroke, glyph.box, face, comp)
  if (!rising) return null
  const entry = Object.assign(rising, { rigid: true })
  const frame = union([body.box, entry.box]), target = atRoot ? mapped(frame, composer.C.face, region) : fitted(frame, region, composer.C.STRETCH)
  return [body, entry].map(part => ({
    ...placed(part, part.box, mapped(part.box, frame, target), partInk(part), 'chain ' + key + ', native 又 and 提, GlyphWiki u53c8-k (又 K)'),
    fixed: atRoot,
  }))
}
