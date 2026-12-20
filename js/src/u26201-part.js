// @ts-check
import { parsePath, splitSubpaths } from './document-path.js'
import { ASCENT, makePart, wound } from './geometry.js'
import { renderU26201, yaoOutline } from './render-u26201.js'
import penDesign from './yao-pen.json' with { type: 'json' }
import returningFaces from './yao-returning-faces.json' with { type: 'json' }
import foldedReturningFaces from './yao-folded-returning-faces.json' with { type: 'json' }

/** @type {Record<string, string>} */
const returningFaceOutlines = {
  ...returningFaces,
  'pen-writing': penDesign.forms.returning.standalone,
}
/** @type {Record<string, string>} */
const foldedReturningFaceOutlines = { ...foldedReturningFaces }

/** @type {Map<string, ReturnType<typeof makePart>>} */
const cache = new Map()

/** Read the sourced whole-character SVG into the composer's font coordinate system.
 * @param {{left?: string, right?: string}} choice */
export function u26201Part({ left, right }) {
  const key = (left ?? '') + '/' + (right ?? '')
  const saved = cache.get(key)
  if (saved) return saved
  const part = svgPart(renderU26201(left, right).d)
  cache.set(key, part)
  return part
}

/** @param {string} id Canonical variant ID. @param {string} [style] */
export function yaoPart(id, style) {
  const custom = id === 'returning' && style && style in returningFaceOutlines ? returningFaceOutlines[style]
    : id === 'folded-returning' && style && style in foldedReturningFaceOutlines ? foldedReturningFaceOutlines[style]
    : null
  const key = custom ? `${style}:${id}` : id
  const saved = cache.get(key)
  if (saved) return saved
  const part = svgPart(custom ?? yaoOutline(id).d)
  cache.set(key, part)
  return part
}

/** @param {string} d SVG path in a 1000-unit em. */
export function svgPart(d) {
  const contours = splitSubpaths(d).map(path => {
    const ops = [], points = []
    for (const s of parsePath(path).segments) {
      if (s.type === 'Z') continue
      const coordinates = s.type === 'C' ? [s.c1, s.c2, s.end] : s.type === 'Q' ? [s.c, s.end] : [s.p]
      ops.push([s.type, coordinates.length, false])
      for (const [x, y] of coordinates) points.push(x, ASCENT - y)
    }
    return { ops, light: points, heavy: points }
  })
  return wound(makePart(contours))
}
