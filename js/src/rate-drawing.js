// @ts-check
import sans from '../data/rate-forms/sans.json' with { type: 'json' }
import serif from '../data/rate-forms/serif.json' with { type: 'json' }
import regular from '../data/rate-forms/regular.json' with { type: 'json' }
import pen from '../data/rate-forms/pen-writing.json' with { type: 'json' }
import fangsong from '../data/rate-forms/fangsong.json' with { type: 'json' }
import woodblock from '../data/rate-forms/woodblock.json' with { type: 'json' }
import slots from './rate-yao-slots.json' with { type: 'json' }
import design from './yao-serif.json' with { type: 'json' }
import penDesign from './yao-pen.json' with { type: 'json' }
import returningFaces from './yao-returning-faces.json' with { type: 'json' }
import foldedReturningFaces from './yao-folded-returning-faces.json' with { type: 'json' }
import { prepareWeight } from './mix-contours.js'
import { svgPart } from './u26201-part.js'
import { rateRenderChoice } from './rate-forms.js'
import { ASCENT, commands, fill, makePart, mapped, partInk, pathRings, placed, pointsBox, svgPath, union, windingOf, wound } from './geometry.js'
import constants from './constants.json' with { type: 'json' }
import { containsYaoVariant, replaceYaoInPart } from './yao-surgical.js'

/** @type {Record<string,{contours:string[][],forms:Record<string,number[][]>}>} */
const faces = {sans, serif, regular, 'pen-writing':pen, fangsong, woodblock}
/** @type {Map<string, ReturnType<typeof makePart>>} */
const cache = new Map()

/** @param {number[][]} rings @param {number[]} [box] */
function density(rings, box) {
  const mask = fill(rings, 96, box ?? union(rings.map(pointsBox)))
  return mask.reduce((sum, value) => sum + value, 0) / mask.length
}

/** @type {Record<string, string>} */
const returningSources = {
  ...returningFaces,
  // Kureedo's 率 host keeps its native lower half; this reviewed rate drawing matches it.
  'pen-writing': penDesign.forms.returning.rate,
  serif: design.forms.returning.standalone,
}
/** @type {Record<string, string>} */
const foldedReturningSources = {
  ...foldedReturningFaces,
  serif: design.forms['folded-returning'].standalone,
}
/** @type {Map<string, ReturnType<typeof makePart>>} */
const rateReturningCache = new Map()
/** @param {ReturnType<typeof makePart>} target @param {string} style @param {string} [formId] */
function matchedReturning(target, style, formId = 'returning') {
  const table = formId === 'folded-returning' ? foldedReturningSources : returningSources
  const key = style in table ? style : 'serif'
  const targetBox = target.box
  const targetInk = density(pathRings(svgPath([placed(target, targetBox, targetBox, 0, '')])), targetBox)
  const cacheKey = [formId, key, ...targetBox.map(Math.round), Math.round(targetInk * 1000)].join(':')
  const cached = rateReturningCache.get(cacheKey)
  if (cached) return cached
  const base = svgPart(table[key])
  const fittedSvg = svgPath([placed(base, base.box, targetBox, 0, '')])
  const fittedRings = pathRings(fittedSvg, 12)
  // pathRings returns font-Y-up points where positive windingOf is opposite to prepareWeight's
  // outward-normal convention; flip when positive so weight > 1 grows ink monotonically.
  const flip = windingOf(fittedRings) > 0
  const sourceRings = fittedRings.map(flat => {
    const points = []
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i], flat[i + 1]])
    if (flip) points.reverse()
    return [...points, points[0]]
  })
  const weight = prepareWeight(sourceRings)
  let low = 0.4, high = 1.9
  const grows = density(weight(high).map(r => r.flat()), targetBox) > density(weight(low).map(r => r.flat()), targetBox)
  let rings = weight(1)
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2
    rings = weight(mid)
    if ((density(rings.map(r => r.flat()), targetBox) < targetInk) === grows) low = mid
    else high = mid
  }
  const d = rings.map(r => r.slice(0, -1).map(([x, y], i) =>
    (i ? 'L' : 'M') + x.toFixed(2) + ' ' + (ASCENT - y).toFixed(2)).join('') + 'Z').join('')
  const part = svgPart(d)
  rateReturningCache.set(cacheKey, part)
  return part
}

/** @param {string} text @param {string} style */
export function ratePart(text, style) {
  const choice = rateRenderChoice(text)
  const data = faces[style]
  if (!choice || !data) return null
  const { host, index, returning, returningForm } = choice
  const surgical = (style === 'sans' || style === 'serif') && host === '率' && containsYaoVariant(text)
  const key = [style, host, index, returningForm ?? returning, surgical].join(':')
  let part = cache.get(key)
  if (!part) {
    // Each entry names a synthetic cell with a separable center. The same
    // body and center precede either side setting in the reviewed contour arrays.
    const [startCell, first, end] = /** @type {Record<string,Record<string,number[]>>} */ (slots)[style][host]
    const cell = surgical ? startCell + index % 2 : returning ? startCell + index % 2 : index
    const contours = data.forms[host][cell].map(i => {
      const [ops, coords] = data.contours[i]
      const points = coords.split(' ').map(Number)
      return {ops:commands(ops), light:points, heavy:points}
    })
    if (surgical) {
      // The detached/strokes cell has a contiguous native five-stroke center.
      // All four explicit 幺 forms share the folded cell's surrounding strokes.
      const nativeContours = data.forms[host][3].slice(first, end).map(i => {
        const [ops, coords] = data.contours[i]
        const points = coords.split(' ').map(Number)
        return { ops: commands(ops), light: points, heavy: points }
      })
      const native = makePart(nativeContours)
      const formId = returningForm ?? (index >= 2 ? 'detached' : 'folded')
      const edited = replaceYaoInPart(native, '幺', [[]], [{ index: 0, path: [], formId }], native.box, false, { fontStyle: style })
      if (!edited) return null
      part = wound(makePart([...contours.slice(0, first), ...edited[0].part.contours, ...contours.slice(end)]))
    } else if (returning) {
      const surround = wound(makePart([...contours.slice(0, first), ...contours.slice(end)]))
      const originalCenter = makePart(contours.slice(first, end))
      const center = matchedReturning(originalCenter, style, returningForm ?? 'returning')
      part = svgPart(svgPath([
        placed(surround, surround.box, surround.box, partInk(surround), host),
        placed(center, center.box, originalCenter.box, partInk(center), '幺'),
      ]))
    } else part = /** @type {ReturnType<typeof makePart>} */ (wound(makePart(contours)))
    if (part) cache.set(key, part)
  }
  return part
}

/** @param {string} text @param {string} style @param {number[]} region @param {boolean} atRoot */
export function rateParts(text, style, region, atRoot) {
  const part = ratePart(text, style)
  const choice = rateRenderChoice(text)
  if (!part || !choice) return null
  const target = atRoot ? mapped(part.box, constants.face, region) : region
  return [{...placed(part, part.box, target, partInk(part), choice.host + ' · ' + text), fixed:true}]
}

/** A reviewed whole-glyph outline in the 1000-unit SVG em. @param {string} text @param {string} style */
export function rateDrawing(text, style) {
  const parts = rateParts(text, style, constants.face, true)
  return parts ? svgPath(parts) : null
}
