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

// owners assigns whole contours in font order to source leaves. Only
// fused contours and their counters (.) need the face-specific cuts.
/** @typedef {{ digest: string, bar: number[], owners: string, short?: number[], cuts?: number[] }} Cut */
const faces = /** @type {Record<string, Record<string, Cut>>} */ (cuts)
/** @param {string} key @param {string} style */
export function twentyDonors(key, style) {
  const input = inputs.get(key)
  const row = input && faces[style]?.[input.host]
  if (!row) return []
  return input.form === '龷' || row.short ? [input.host, '一'] : [input.host]
}

/** Partition a fused glyph only for the editable view, after placement.
 * @param {string} host @param {number[]} edges */
function partitions(host, [x, y, top, walk, floor]) {
  const lo = -250, hi = 1250
  if (host === '革') {
    // The centre stroke of 中 continues below 一.
    return [[[lo, x, hi, hi]], [[lo, top, hi, x], [455, y, 545, top], [lo, lo, hi, y]],
      [[lo, y, 455, top], [545, y, hi, top]]]
  }
  if (host === '漢') {
    // 氵 is always separate. 人 crosses the mouth and both bars of 𠮡.
    return [[], [[lo, x, hi, hi]], [[lo, lo, hi, y], [top, y, top + 58, x]],
      [[lo, y, top, x], [top + 58, y, hi, x]]]
  }
  const left = walk ?? lo, bottom = floor ?? lo
  const road = walk ? [[[lo, lo, walk, hi], [walk, lo, hi, bottom]]] : []
  return [...road, [[left, bottom, x, hi], [x, top, hi, hi]], [[x, y, hi, top]], [[x, bottom, hi, y]]]
}

/** @param {import('./compose.js').Composer} composer @param {string} key */
export function twentyHost(composer, key) {
  const input = inputs.get(key)
  if (!input) return null
  const { host, leaves } = input
  const cut = faces[composer.fontStyle]?.[host]
  if (!cut || [key, host, ...leaves].some(k => composer.excluded(k))) return null
  const record = composer.glyphRecord(host)
  return record?.v === 1 && outlineDigest(record.p) === cut.digest ? host : null
}

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function twentyParts(composer, key, region) {
  const host = twentyHost(composer, key)
  if (!host) return null
  const { form, leaves } = inputs.get(key)
  const { bar, short, cuts, owners } = faces[composer.fontStyle][host]
  const glyph = partOf(composer.glyphRecord(host))
  const bounds = form === '龷' ? bar : short && [short[0], bar[1], short[1], bar[3]]
  /** @type {any[]} */
  const extra = []
  if (bounds) {
    const stroke = !composer.excluded('一') && composer.glyph('一')
    if (!stroke) return null
    const aligned = { ...stroke, reverse: Boolean(stroke.reverse) !== Boolean(glyph.reverse) }
    extra.push(...joinedDrawing([placed(aligned, aligned.box, bounds, 0, '一')], host).part.contours)
  }

  const boxes = cuts ? partitions(host, cuts) : []
  const parts = partitionChainHost(composer, glyph, region, host, leaves, final => {
    const all = final.contours
    const fused = all.filter((/** @type {any} */ _, /** @type {number} */ i) => owners[i] === '.')
    return leaves.map((/** @type {string} */ name, /** @type {number} */ index) => {
      const contours = all.filter((/** @type {any} */ _, /** @type {number} */ i) => owners[i] === String(index))
      if (boxes[index]?.length) contours.push(...clipContoursToRects(fused, boxes[index]))
      if (name === form) contours.push(...(all.length === owners.length ? extra : all.slice(owners.length)))
      return wound(makePart(contours))
    })
  })
  // Balance the native contours before projecting the tips of the bar.
  const finishOutline = (/** @type {any} */ placedHost) => {
    const base = placedHost.part
    const revised = derived(base, [...base.contours, ...extra], base.box)
    if (!composer.separate) return { part: revised }
    const points = drawnContours({ ...placedHost, part: revised, source: glyph.box, target: glyph.box, flips: [] })
    const contours = revised.contours.map((/** @type {any} */ c, /** @type {number} */ i) => ({ ...c, light: points[i], heavy: points[i] }))
    return { part: derived(glyph, contours, glyph.box), weight: [0, 0] }
  }
  return [{ ...parts[0], finishOutline }]
}
