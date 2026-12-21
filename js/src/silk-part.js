// @ts-check
import silkBottomFaces from './silk-bottom-faces.json' with { type: 'json' }
import { commands, fitted, makePart, placed, svgPath, wound } from './geometry.js'

const faceData = /** @type {Record<string, Record<string, [string, number[]][]>>} */ (/** @type {unknown} */ (silkBottomFaces))
/** @type {Map<string, any>} */
const partCache = new Map()
/** @type {Map<string, { viewBox: string, d: string }>} */
const outlineCache = new Map()

/** Face-native outline part for a 糹/糸 lower-part choice (`small`, `straight`, or `dots`).
 * @param {string} id @param {string} [fontStyle] */
export function silkBottomPart(id, fontStyle = 'serif') {
  const style = Object.hasOwn(faceData, fontStyle) ? fontStyle : 'serif'
  const key = `${style}:${id}`
  const saved = partCache.get(key)
  if (saved) return saved
  const raw = faceData[style]?.[id] ?? faceData.serif[id]
  if (!raw) throw new RangeError('Unknown 糹 bottom form: ' + id)
  const part = wound(makePart(raw.map(([ops, points]) => ({ ops: commands(ops), light: points, heavy: points }))))
  partCache.set(key, part)
  return part
}

/** Standalone 1000×1000 SVG outline for the 糹/糸 lower-part picker button (`small`, `straight`, or `dots`).
 * @param {string} id @param {string} [fontStyle] @returns {{ viewBox: string, d: string }} */
export function silkBottomOutline(id, fontStyle = 'serif') {
  const key = `${fontStyle}:${id}`
  const saved = outlineCache.get(key)
  if (saved) return saved
  const part = silkBottomPart(id, fontStyle)
  const frame = id === 'dots' ? [120, 180, 880, 620] : [140, 20, 860, 820]
  const d = svgPath([placed(part, part.box, fitted(part.box, frame, 0.2), 0, '')])
  const outline = { viewBox: '0 0 1000 1000', d }
  outlineCache.set(key, outline)
  return outline
}
