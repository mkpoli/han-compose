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
/** Foundry-native Noto Sans CJK Regular (CFF cubics) standalone 幺 forms:
 *  `detached` = JP/KR `cid16866`, `folded` = SC/TC/HK `cid16867`.
 * @type {Record<string, Record<string, string>>} */
const nativeFaceOutlines = {
  sans: {
    detached: 'M89 350C194 421 324 522 399 596C328 678 255 755 189 819L51 821L58 901C250 897 548 888 830 880C850 911 866 941 879 967L952 921C903 825 796 681 697 575L628 613C680 671 735 741 783 809L290 818C452 656 643 433 780 246L702 206C635 307 546 423 453 533C409 492 346 443 281 395C358 305 448 178 516 72L434 38C383 135 297 262 223 354L135 294Z',
    folded: 'M154 508C179 499 218 493 490 478C380 592 279 682 235 717C167 773 124 805 92 813C104 836 121 875 127 893C167 877 226 872 799 825C824 866 845 905 859 937L930 895C886 802 791 663 699 559L634 594C675 643 718 700 756 757L259 793C433 657 617 481 779 275L708 223C662 285 611 346 560 402L258 415C350 320 441 201 516 80L443 35C366 176 248 322 211 359C175 398 151 423 126 428C136 450 150 491 154 508Z',
  },
}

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
    : style && style in nativeFaceOutlines && id in nativeFaceOutlines[style] ? nativeFaceOutlines[style][id]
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
