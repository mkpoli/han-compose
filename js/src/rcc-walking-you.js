import { cutContours, derived, mapped, partInk, partOf, placed } from './geometry.js'
import { outlineDigest } from './sha256.js'
import { reconnectStroke } from './stroke-donors.js'

export const walkingYou = '⿺#(㇋乀)由'
const operands = [walkingYou, '#(㇋乀)', '㇋', '乀', '由']

// Printed R+0A97: https://rare.glyphatlas.org/en/entry/2711#sighting-2875
// For handwriting, follow the short entry into the sweep seen in each face’s 迪.
// Cut the continuation below that join from 廴 in the same face’s 延.
/** @typedef {{ yan: string, contour: number, runs: number[][], inner: string,
 * digest: string, body: number[], inside: number[] }} WalkingCut */
/** @type {Record<string, WalkingCut>} */
const cuts = {
  regular: {
    yan: '52c48306a4b3d69f2205136bf8f6c5ff9a52b128ca7995519b9dc46edeb17e1d',
    contour: 0, runs: [[0, 0, 96], [0, 113, 130]], inside: [.371, .260, .987, 1],
    inner: '廸', digest: '6106effdff9eef5a4a8fcd7f16185afbcb624b54bc355a38e3264b3c4359d1c3', body: [1, 2, 3, 4, 5],
  },
  fangsong: {
    yan: 'ed96b85ac5f3accc718b887a40f0d2dd1ea85226d2090492bc0d0e3c58744099',
    contour: 0, runs: [[0, 0, 45]], inside: [.403, .255, .987, 1],
    inner: '迪', digest: '2a8bccb5d243dfec79e8b0b15b58ce217752c02edb418666a89a8da27bdfa399', body: [1, 3, 4, 5],
  },
  'pen-writing': {
    yan: 'e87fd3132d52881a87526a6628742b6f7eda124733473587c01ad65eb763ce8f',
    contour: 1, runs: [[1, 0, 55], [1, 62, 76]], inside: [.360, .271, .987, 1],
    inner: '廸', digest: '1202e2adf9dfc052ca4596514e75a0e13fd9876071aeffa17669c7abb738575f', body: [0, 2, 3, 4, 5],
  },
  woodblock: {
    yan: 'f651d92bc061bbbacd3f7042849766b35f196f1545d1b36f3699766e528496ab',
    contour: 0, runs: [[0, 0, 44]], inside: [.40, .24, .987, 1],
    inner: '廸', digest: '8fd43820eed735af896ff43c11d80223cd6cbb23da889ec132b890d1da151fa2', body: [0, 1, 2, 3, 5],
  },
}
const unit = [0, 0, 1, 1]
const frame = [0, 0, 1, .958]
/** @type {WeakMap<object, any>} */
const pieces = new WeakMap()

/** @param {string} style */
export const walkingYouDonors = style => Object.hasOwn(cuts, style) ? ['延', cuts[style].inner] : []

/** @param {import('./compose.js').Composer} composer @param {number[]} region */
export function walkingYouParts(composer, region) {
  const donors = walkingYouDonors(composer.fontStyle)
  if (!donors.length || [...operands, ...donors].some(ch => composer.excluded(ch))) return null
  const cut = cuts[composer.fontStyle], parts = []
  for (const [rccLeaf, char] of donors.entries()) {
    const record = composer.glyphRecord(char)
    if (record?.v !== 1 || outlineDigest(record.p) !== (rccLeaf ? cut.digest : cut.yan)) return null
    const glyph = partOf(record)
    let piece = pieces.get(glyph)
    if (!piece) {
      piece = cutContours(glyph, rccLeaf ? cut.body : [cut.contour])
      if (!rccLeaf) {
        const edge = reconnectStroke(glyph.contours, cut.runs)
        piece = { ...derived(piece, [edge]), strokes: piece.strokes }
      }
      pieces.set(glyph, piece)
    }
    const target = mapped(rccLeaf ? cut.inside : frame, unit, region)
    const origin = (rccLeaf ? '由' : '#(㇋乀)') + ' from ' + char
    parts.push({ ...placed(piece, piece.box, target, partInk(piece), origin), rccLeaf, fixed: true })
  }
  return parts
}
