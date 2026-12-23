// @ts-check
// Differentiate plain 羽 (U+7FBD, inner 冫 ticks) from Kangxi 羽 (羽󠄀 U+7FBD+E0100, 羽︀ U+7FBD+FE00,
// 羽 U+FA1E, inner ノノ parallel slants) across all six faces so both forms can be drawn natively
// in any font, standalone or in top position.
import { derived, pointsBox } from './geometry.js'

/** Kangxi 羽 spellings (two slant-left strokes ノノ per wing). */
export const KANGXI_YU = new Set(['羽\u{E0100}', '羽\uFE00', '\uFA1E'])

/** Encoded 羽 compounds whose native Sans/Serif glyph draws plain 冫 (rather than Kangxi ノノ). */
export const SANS_SERIF_PLAIN_YU = new Set(['翁', '翔', '翻', '扇', '耀', '翌', '翠', '翆', '翼', '習', '翜', '𫅤', '䎌', '𦐐', '䍿'])

/** Encoded 羽 compounds whose native Pen-writing glyph draws plain 冫 (rather than Kangxi ノノ). */
export const PEN_PLAIN_YU = new Set(['翁', '翔', '翻', '扇', '耀', '翌', '翠', '翆', '翼', '習', '䎌'])

/** Faces whose native 羽 glyphs draw Kangxi ノノ rather than plain 冫 in every position. */
export const KANGXI_YU_FACES = new Set(['woodblock'])

/**
 * Plain-冫 host whitelist for mixed JP faces (`sans`/`serif`/`pen-writing`), or null when all hosts
 * share one form (`woodblock`/`fangsong`/`regular`).
 * @param {string} style
 */
export function plainYuHostSet(style) {
  if (style === 'sans' || style === 'serif') return SANS_SERIF_PLAIN_YU
  if (style === 'pen-writing') return PEN_PLAIN_YU
  return null
}

/**
 * Whether an encoded whole glyph or host instance disagrees with a plain-羽 description.
 * @param {any} node
 * @param {string | null | undefined} encoded
 * @param {string} style
 */
export function yuGlyphDisagrees(node, encoded, style) {
  if (!Array.isArray(node) || !node.slice(1).some(child => child === '羽')) return false
  if (KANGXI_YU_FACES.has(style)) return true
  const plainSet = plainYuHostSet(style)
  return Boolean(plainSet && encoded && !plainSet.has(encoded))
}

/** Whether `key` asks for plain 羽 (冫 ticks). @param {string} key */
export const isPlainYu = key => key === '羽'

/** Whether `key` asks for Kangxi 羽 (ノノ slants). @param {string} key */
export const isKangxiYu = key => KANGXI_YU.has(key)

const KANGXI_YU_TOP_DONORS = /** @type {const} */ ([
  ['翣', 500],
  ['羿', 350],
])

/** @param {ArrayLike<number>} pts @param {number[]} src @param {number[]} dst */
function mapPoints(pts, src, dst) {
  const sx = (dst[2] - dst[0]) / Math.max(src[2] - src[0], 1)
  const sy = (dst[3] - dst[1]) / Math.max(src[3] - src[1], 1)
  const out = new Float64Array(pts.length)
  for (let i = 0; i < pts.length; i += 2) {
    out[i] = dst[0] + (pts[i] - src[0]) * sx
    out[i + 1] = dst[1] + (pts[i + 1] - src[1]) * sy
  }
  return out
}

/** @param {any} contour @param {number[]} src @param {number[]} dst @param {boolean} [bakeScale] */
function mapContour(contour, src, dst, bakeScale = false) {
  const sx = (dst[2] - dst[0]) / Math.max(src[2] - src[0], 1)
  const sy = (dst[3] - dst[1]) / Math.max(src[3] - src[1], 1)
  const prev = contour.scaled ?? [1, 1]
  const width = bakeScale && contour.width ? [contour.width[0] * sx, contour.width[1] * sy] : contour.width
  return {
    ...contour,
    light: mapPoints(contour.light, src, dst),
    heavy: mapPoints(contour.heavy, src, dst),
    ...(width !== undefined ? { width } : {}),
    ...(bakeScale ? { scaled: [prev[0] * sx, prev[1] * sy] } : {}),
  }
}

/** Combined bounding box of an array of contours. @param {any[]} contours */
function unionBox(contours) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const c of contours) {
    const b = pointsBox(c.light)
    if (b[0] < x0) x0 = b[0]
    if (b[1] < y0) y0 = b[1]
    if (b[2] > x1) x1 = b[2]
    if (b[3] > y1) y1 = b[3]
  }
  return [x0, y0, x1, y1]
}

/**
 * Top two downward-left slants (ノノ) of 彡 (or right-side 彡 of 彩 when `minX > -Infinity`), ordered by maxY descending.
 * @param {any} sanPart
 * @param {number} [minX]
 */
function slantsFromSan(sanPart, minX = -Infinity) {
  if (!sanPart) return null
  /** @type {any[]} */
  const pool = minX > -Infinity
    ? sanPart.contours.filter((/** @type {any} */ c) => pointsBox(c.light)[0] > minX)
    : sanPart.contours
  if (pool.length < 2) return null
  const sorted = pool
    .map((/** @type {any} */ c) => ({ c, b: pointsBox(c.light) }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => b.b[3] - a.b[3])
  return [sorted[0].c, sorted[1].c]
}

/** Left-wing 冫 ticks from a 6-contour native 羽 (e.g. pen-writing). @param {any} yuPart */
function ticksFromYu(yuPart) {
  if (!yuPart || yuPart.contours.length < 6) return null
  const withBox = yuPart.contours.map((/** @type {any} */ c) => ({ c, b: pointsBox(c.light) }))
  const byHeight = [...withBox].sort((a, b) => (b.b[3] - b.b[1]) - (a.b[3] - a.b[1]))
  const frames = new Set([byHeight[0].c, byHeight[1].c])
  const inners = withBox.filter((/** @type {any} */ item) => !frames.has(item.c))
  const midX = (yuPart.box[0] + yuPart.box[2]) / 2
  const left = inners.filter((/** @type {any} */ item) => (item.b[0] + item.b[2]) / 2 < midX).map((/** @type {any} */ item) => item.c)
  return left.length >= 2 ? left : null
}

/** Outer ㇆ frame contour of 习 (the tallest contour). @param {any} xiPart */
function frameFromXi(xiPart) {
  if (!xiPart || xiPart.contours.length < 2) return null
  return xiPart.contours
    .map((/** @type {any} */ c) => ({ c, b: pointsBox(c.light) }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (b.b[3] - b.b[1]) - (a.b[3] - a.b[1]))[0].c
}

/**
 * Seat `innerContours` inside each of the two wing frames, keeping the frames intact.
 * @param {any} hostPart
 * @param {any[]} frames
 * @param {any[]} innerContours
 * @param {number[]} [cavity]
 */
function seatInnersInFrames(hostPart, frames, innerContours, cavity = [0.02, 0.22, 0.72, 0.80]) {
  const innerBox = unionBox(innerContours)
  const out = []
  for (const frame of frames) {
    out.push(frame)
    const [fx0, fy0, fx1, fy1] = pointsBox(frame.light)
    const fw = fx1 - fx0, fh = fy1 - fy0
    const dst = [
      fx0 + cavity[0] * fw,
      fy0 + cavity[1] * fh,
      fx0 + cavity[2] * fw,
      fy0 + cavity[3] * fh,
    ]
    for (const ic of innerContours) out.push(mapContour(ic, innerBox, dst))
  }
  return derived(hostPart, out)
}

/**
 * Double a native 习 (all 3 contours: ㇆ + 冫) into twin wings for woodblock/fangsong 羽 (冫).
 * @param {any} xiPart
 * @param {boolean} [top]
 */
export function twinXiWings(xiPart, top = false) {
  if (!xiPart || xiPart.contours.length < 3) return null
  const src = xiPart.box
  const wings = top
    ? [[90, 415, 478, 815], [522, 415, 910, 815]]
    : [[45, -80, 480, 825], [520, -80, 955, 825]]
  const out = []
  for (const dst of wings) {
    for (const c of xiPart.contours) out.push(mapContour(c, src, dst, true))
  }
  return derived(xiPart, out)
}

/**
 * Double 习's outer ㇆ frame and seat 彡's top-2 ノノ slants inside each wing (for fangsong 羽󠄀).
 * @param {any} xiPart
 * @param {any} sanPart
 * @param {boolean} [top]
 */
export function twinXiSlants(xiPart, sanPart, top = false) {
  const frame = frameFromXi(xiPart)
  const slants = slantsFromSan(sanPart)
  if (!frame || !slants) return null
  const fBox = pointsBox(frame.light)
  const wings = top
    ? [[90, 415, 478, 815], [522, 415, 910, 815]]
    : [[55, -80, 475, 815], [525, -80, 945, 815]]
  const leftFrame = mapContour(frame, fBox, wings[0], true)
  const rightFrame = mapContour(frame, fBox, wings[1], true)
  const cavity = top ? [-0.04, 0.16, 0.72, 0.80] : [-0.02, 0.18, 0.72, 0.82]
  return seatInnersInFrames(xiPart, [leftFrame, rightFrame], slants, cavity)
}

/**
 * Swap inner strokes of a 2-wing native 羽 (or top cut) to 彡's ノノ slants or 羽's 冫 ticks.
 * @param {any} hostPart
 * @param {any} donorPart
 * @param {'slants' | 'ticks'} mode
 * @param {number} [minY]
 * @param {number} [donorMinX]
 */
export function swapYuInners(hostPart, donorPart, mode, minY = -Infinity, donorMinX = -Infinity) {
  if (!hostPart) return null
  /** @type {any[]} */
  const candidates = minY > -Infinity
    ? hostPart.contours.filter((/** @type {any} */ c) => pointsBox(c.light)[1] > minY)
    : hostPart.contours
  if (candidates.length < 6) return null
  const withBox = candidates.map((/** @type {any} */ c) => ({ c, b: pointsBox(c.light) }))
  const byHeight = [...withBox].sort((a, b) => (b.b[3] - b.b[1]) - (a.b[3] - a.b[1]))
  const frames = [byHeight[0], byHeight[1]].sort((a, b) => a.b[0] - b.b[0]).map(x => x.c)
  const inners = mode === 'slants' ? slantsFromSan(donorPart, donorMinX) : ticksFromYu(donorPart)
  if (!inners) return null
  const cavity = mode === 'slants'
    ? (minY > -Infinity ? [-0.04, 0.18, 0.72, 0.80] : [-0.04, 0.22, 0.72, 0.82])
    : [0.02, 0.16, 0.74, 0.82]
  return seatInnersInFrames(hostPart, frames, inners, cavity)
}

/**
 * Replace 羽's inner 冫 ticks with two 180°-rotated copies of its own lower rising tick (exact 1:1 weight ノノ).
 * @param {any} yuPart
 */
export function yuSlantsFromTick(yuPart) {
  if (!yuPart || yuPart.contours.length < 6) return null
  const withBox = yuPart.contours.map((/** @type {any} */ c) => ({ c, b: pointsBox(c.light) }))
  const byHeight = [...withBox].sort((a, b) => (b.b[3] - b.b[1]) - (a.b[3] - a.b[1]))
  const frames = [byHeight[0], byHeight[1]].sort((a, b) => a.b[0] - b.b[0]).map(x => x.c)
  const ticks = ticksFromYu(yuPart)
  if (!ticks) return null
  const lowTick = ticks.reduce((/** @type {any} */ best, /** @type {any} */ c) => (pointsBox(c.light)[1] < pointsBox(best.light)[1] ? c : best))
  const [sx0, sy0, sx1, sy1] = pointsBox(lowTick.light)
  /** @param {ArrayLike<number>} pts */
  const rot = pts => {
    const out = new Float64Array(pts.length)
    for (let i = 0; i < pts.length; i += 2) {
      out[i] = sx0 + sx1 - pts[i]
      out[i + 1] = sy0 + sy1 - pts[i + 1]
    }
    return out
  }
  const slant = { ...lowTick, light: rot(lowTick.light), heavy: rot(lowTick.heavy) }
  const b = pointsBox(slant.light)
  const sw = b[2] - b[0], sh = b[3] - b[1]
  const out = []
  for (const frame of frames) {
    out.push(frame)
    const [fx0, fy0, fx1, fy1] = pointsBox(frame.light)
    const cx = fx0 + 0.36 * (fx1 - fx0)
    for (const cyFrac of [0.64, 0.36]) {
      const cy = fy0 + cyFrac * (fy1 - fy0)
      out.push(mapContour(slant, b, [cx - sw / 2, cy - sh / 2, cx + sw / 2, cy + sh / 2]))
    }
  }
  return derived(yuPart, out)
}

/**
 * Preload donors needed to differentiate 羽 and 羽󠄀/羽︀/羽 on `style`.
 * @param {string} node
 * @param {string} style
 */
export function yuDonors(node, style) {
  const out = []
  if (isKangxiYu(node)) {
    if (style === 'sans' || style === 'serif') out.push('翣', '羿')
    else if (style === 'woodblock') out.push('羽', '羿')
    else if (style === 'fangsong') out.push('羽', '习', '彡')
    else if (style === 'regular') out.push('羽', '羿', '彡')
    else if (style === 'pen-writing') out.push('羽', '翣', '羿')
  } else if (isPlainYu(node)) {
    if (style === 'woodblock' || style === 'fangsong') out.push('习')
    else if (style === 'pen-writing') out.push('翠')
  }
  return out
}

/**
 * Native top-position Kangxi 羽 cut from 翣 or 羿 in Sans/Serif/Pen-writing.
 * @param {any} composer
 * @param {number[]} box
 * @param {(src: number[], dst: number[]) => number} stretchOf
 * @param {(record: any) => any} partOf
 * @param {boolean} [penWriting]
 */
export function sansSerifKangxiYuTop(composer, box, stretchOf, partOf, penWriting = false) {
  const donors = penWriting ? /** @type {const} */ ([['翣', 430], ['羿', 350]]) : KANGXI_YU_TOP_DONORS
  const minContours = penWriting ? 2 : 6
  let best = null, bestStretch = Infinity
  for (const [char, minY] of donors) {
    if (composer.excluded(char)) continue
    const record = composer.glyphRecord(char)
    if (!record || record.v !== 1) continue
    const glyph = partOf(record)
    const top = glyph.contours.filter((/** @type {any} */ c) => pointsBox(c.light)[1] > minY)
    if (top.length < minContours) continue
    const piece = derived(glyph, top)
    if (piece.box[2] - piece.box[0] <= 500 || piece.box[3] - piece.box[1] <= 200) continue
    const stretch = stretchOf(piece.box, box)
    if (stretch < bestStretch) { bestStretch = stretch; best = { record: { h: char, op: '⿱', wh: true }, piece } }
  }
  return best
}
