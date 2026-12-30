import cuts from './twenty-cuts.json' with { type: 'json' }
import { clipContoursToRects } from './clip-contours.js'
import { derived, drawnContours, joinedDrawing, makePart, partOf, placed, wound } from './geometry.js'
import { partitionChainHost } from './host-chain.js'
import { outlineDigest } from './sha256.js'

// The inner 广 and the overlaid bases in these source paths do not occupy
// independent rectangular cells. Keep their native joins and change one bar.
const inputs = new Map()
for (const [host, ids] of Object.entries({
  庶: '⿸⿸广廿灬', 遮: '⿺辶⿸⿸广廿灬', 度: '⿸⿸广廿又', 革: '⿱廿⿻中一', 漢: '⿰氵⿱廿⿻人𠮡',
})) {
  for (const form of ['廿', '龷']) {
    const key = ids.replace('廿', form)
    inputs.set(key, { host, form, leaves: [...key].filter(c => !'⿸⿺⿱⿻⿰'.includes(c)) })
  }
}

// Each measured native outline gives the bounding box of the long bar,
// followed by the cuts for the editor and optional short-bar endpoints.
const faces = /** @type {Record<string, Record<string, [string, ...number[]]>>} */ (/** @type {unknown} */ (cuts))
/** @param {string} key @param {string} style */
export function twentyDonors(key, style) {
  const input = inputs.get(key)
  return input && faces[style]?.[input.host] ? [input.host, '一'] : []
}

/** Partition a fused glyph only for the editable view, after placement.
 * @param {string} host @param {number[]} edges */
function partitions(host, [x, y, top, walk, floor]) {
  const lo = -250, hi = 1250
  if (host === '革') return [[[lo, x, hi, hi]], [[lo, y, hi, x]], [[lo, lo, hi, y]]]
  if (host === '漢') return [[[lo, lo, x, hi]], [[x, y, hi, hi]], [[x, lo, hi, top]], [[x, top, hi, y]]]
  const left = walk ?? lo, bottom = floor ?? lo
  const road = walk ? [[[lo, lo, walk, hi], [walk, lo, hi, bottom]]] : []
  return [...road, [[left, bottom, x, hi], [x, top, hi, hi]], [[x, y, hi, top]], [[x, bottom, hi, y]]]
}

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function twentyParts(composer, key, region) {
  const input = inputs.get(key)
  if (!input) return null
  const { host, form, leaves } = input
  const cut = faces[composer.fontStyle]?.[host]
  if (!cut || [key, host, ...leaves].some(k => composer.excluded(k))) return null
  const [digest, left, bottom, right, top, ...edges] = cut
  const record = composer.glyphRecord(host)
  if (!record || outlineDigest(record.p) !== digest) return null
  const glyph = partOf(record)
  let revised = glyph
  // Some faces leave a gap between the two uprights of 漢 and the mouth.
  const short = host === '漢' && edges.length === 5
  if (form === '龷' || short) {
    const stroke = !composer.excluded('一') && composer.glyph('一')
    if (!stroke) return null
    const box = form === '龷' ? [left, bottom, right, top] : [edges[3], bottom, edges[4], top]
    // Keep both host masters. Wind the extra stroke in the host's direction.
    const bar = { ...stroke, reverse: Boolean(stroke.reverse) !== Boolean(glyph.reverse) }
    const extra = joinedDrawing([placed(bar, bar.box, box, 0, '一')], host)
    revised = derived(glyph, [...glyph.contours, ...extra.part.contours], glyph.box)
  }
  const boxes = partitions(host, edges)
  const parts = partitionChainHost(composer, glyph, region, host, leaves, final =>
    boxes.map(rects => wound(makePart(clipContoursToRects(final.contours, rects)))))
  // Balance the original contours first, so the projecting tips do not
  // change the weight or bounds of any of the surrounding strokes.
  const finishOutline = (/** @type {any} */ placedHost) => {
    if (!composer.separate) return { part: revised }
    const points = drawnContours({ ...placedHost, part: revised, source: glyph.box, target: glyph.box, flips: [] })
    const contours = revised.contours.map((/** @type {any} */ c, /** @type {number} */ i) => ({ ...c, light: points[i], heavy: points[i] }))
    return { part: derived(glyph, contours, glyph.box), weight: [0, 0] }
  }
  return [{ ...parts[0], finishOutline }]
}
