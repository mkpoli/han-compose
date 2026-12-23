// @ts-check
import shiTopFaces from './shi-top-faces.json' with { type: 'json' }
import yiTopFaces from './yi-top-faces.json' with { type: 'json' }
import { commands, fitted, makePart, placed, svgPath, wound } from './geometry.js'

const shiData = /** @type {Record<string, Record<string, [string, number[]][]>>} */ (/** @type {unknown} */ (shiTopFaces))
const yiData = /** @type {Record<string, Record<string, [string, number[]][]>>} */ (/** @type {unknown} */ (yiTopFaces))
/** @type {Map<string, any>} */
const partCache = new Map()
/** @type {Map<string, { viewBox: string, d: string }>} */
const outlineCache = new Map()

/** Face-native outline part for a 礻 or 衤 top-stroke choice (`dot`, `vertical`, or `bar`).
 * @param {string} id @param {string} [fontStyle] @param {string} [radical] */
export function shiTopPart(id, fontStyle = 'serif', radical = '礻') {
  const faceData = radical === '衤' ? yiData : shiData
  const style = Object.hasOwn(faceData, fontStyle) ? fontStyle : 'serif'
  const key = `${radical}:${style}:${id}`
  const saved = partCache.get(key)
  if (saved) return saved
  const raw = faceData[style]?.[id] ?? faceData.serif[id]
  if (!raw) throw new RangeError(`Unknown ${radical} top form: ${id}`)
  const part = wound(makePart(raw.map(([ops, points]) => ({ ops: commands(ops), light: points, heavy: points }))))
  partCache.set(key, part)
  return part
}

/** Standalone 1000×1000 SVG outline for the 礻 or 衤 top-stroke picker button (`dot`, `vertical`, or `bar`).
 * @param {string} id @param {string} [fontStyle] @param {string} [radical] @returns {{ viewBox: string, d: string }} */
export function shiTopOutline(id, fontStyle = 'serif', radical = '礻') {
  const key = `${radical}:${fontStyle}:${id}`
  const saved = outlineCache.get(key)
  if (saved) return saved
  const part = shiTopPart(id, fontStyle, radical)
  const frame = [140, 20, 860, 820]
  const d = svgPath([placed(part, part.box, fitted(part.box, frame, 1.0), 0, '')])
  const outline = { viewBox: '0 0 1000 1000', d }
  outlineCache.set(key, outline)
  return outline
}
