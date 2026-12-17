import { derived, partInk, partOf, pointsBox, segments } from './geometry.js'
import { outlineDigest } from './sha256.js'
import { siCounterContours } from './si-counter.js'

// 統外字登記, row 579, small parenthesized variant of 巳.
// https://rare.glyphatlas.org/en/entry/3156#sighting-3322
// The attested rightward bend in 匸 and 四: https://www.unicode.org/L2/L2023/23116-unicode-appf.pdf#page=9
export const SI_CHAIN = '#(一-𠃍㇄)'

/** @typedef {{donor: string, hostHash: string, donorHash: string, host: number[], bend: number[], stretch?: number[]}} Cut */
// Each triple selects a contour and two on-curve endpoints on opposite edges of its upright.
/** @type {Record<string, Cut>} */
const cuts = {
  'sans': {
    donor: '匸', host: [2, 2, 30], bend: [1, 2, 27],
    hostHash: '80dc6d6caa513cabaf80f953b3a4e826f31c79a5079bf5c4d868fc2813a51a6b',
    donorHash: '36001d9bbbbbd083e59b1c8b1109af1ac02a104932c5d8d46e7b754ab6c13264',
  },
  'serif': {
    donor: '匸', host: [1, 2, 22], bend: [1, 4, 26],
    hostHash: '25d8dca9762f0ce36d93e0800c6353f63f93ad394776344fe72c642d39289f96',
    donorHash: '82720c0d486ee46bca96ce3dd3f8988b1260a6959e0a82fe217844c6ef93cae6',
  },
  'regular': {
    donor: '匹', host: [0, 12, 49], bend: [0, 36, 67],
    hostHash: '4c28221dabb1c2b557552a3fddea4b14457cd8eb7fc03f3ecf41da9862fce3e4',
    donorHash: '4d2c04cc08ed28dfc27381d823ac139a19ee943d2b8e052524a3c5323a07bb89',
  },
  'fangsong': {
    donor: '四', host: [0, 33, 3], bend: [1, 24, 33], stretch: [26, 28],
    hostHash: '7978f42c50b2b037b2d83182bdd8a8993b3d73119dab06d1c655f68c6ca1e225',
    donorHash: '35f971d92a3e09d927ce6804522ceca0801acdc2b5873c2abbb3429592c67122',
  },
  'pen-writing': {
    donor: '匸', host: [0, 31, 12], bend: [0, 22, 38],
    hostHash: '34e96aecf93292c99d7fb7dde1ce4d5d065f9088845998fce73d859349cee398',
    donorHash: 'd2cbd26494966ad953f7d0a2ba290de7471be3a6c0720085c93a428ad5708bd2',
  },
  'woodblock': {
    donor: '四', host: [1, 29, 20], bend: [1, 11, 21], stretch: [13, 18],
    hostHash: 'a27dd35e2ff22d3521db3af5a8b7c39621a617101b075b8266783a2dccb1b2a4',
    donorHash: 'fd3a8dc8c12234bb765910904ef059b80c89e7532dc99fa9758b4ba6448d75a6',
  },
}

export const siBendDonor = (/** @type {string} */ style) => cuts[style]?.donor

/** @typedef {[string, number[][]]} Segment */
/** @param {Segment} segment */
const endpoint = ([, points]) => points[points.length - 1]
/** @param {Segment[]} path */
const coordinates = path => Float64Array.from(path.flatMap(([, points]) => points.flat()))

/** Join the incoming and outgoing edges on the upright, above the donor's bend.
 * Only the middle of the short stroke in 四 needs extra length. Its corner and tip
 * travel intact to opposite ends of that span.
 * @param {Segment[]} host @param {Segment[]} donor @param {Cut} cut @returns {Segment[]}
 */
function graftBend(host, donor, cut) {
  const [, start, stop] = cut.host, [, from, to] = cut.bend
  const removed = start <= stop ? host.slice(start, stop + 1) : [...host.slice(start), ...host.slice(0, stop + 1)]
  /** @type {Segment[]} */
  const bend = [['L', [endpoint(donor[from])]], ...donor.slice(from + 1, to + 1)]
  const hostBox = pointsBox(coordinates(removed)), bendBox = pointsBox(coordinates(bend))
  const [outer, inner] = [endpoint(donor[from])[0], endpoint(donor[to])[0]].sort((a, b) => a - b)
  const [left, right] = [endpoint(host[start])[0], endpoint(host[stop])[0]].sort((a, b) => a - b)

  // Match the stem width, then fit the horizontal run to the host's right bearing.
  const stemScale = (right - left) / (inner - outer)
  const [lo, hi] = cut.stretch?.map(index => endpoint(donor[index])[0]) ?? [inner, bendBox[2]]
  const extra = (hostBox[2] - right) - (bendBox[2] - inner)
  const shiftY = hostBox[1] - bendBox[1]
  /** @param {number[]} point */
  const fit = ([x, y]) => [
    x <= inner ? left + (x - outer) * stemScale :
      right + (x - inner) + extra * Math.max(0, Math.min(1, (x - lo) / (hi - lo))),
    y + shiftY,
  ]
  /** @type {Segment[]} */
  const fitted = bend.map(([op, points]) => [op, points.map(fit)])
  if (start <= stop) return [...host.slice(0, start), ...fitted, ...host.slice(stop + 1)]
  return [['M', [endpoint(fitted[fitted.length - 1])]], ...host.slice(stop + 1, start), ...fitted]
}

/** @param {import('./compose.js').Composer} composer */
export function siChainForm(composer) {
  if (!Object.hasOwn(cuts, composer.fontStyle)) return null
  const cut = cuts[composer.fontStyle]
  if ([SI_CHAIN, '巳', '一', '𠃍', '㇄', cut.donor].some(key => composer.excluded(key))) return null
  const host = composer.glyphRecord('巳'), donor = composer.glyphRecord(cut.donor)
  if (host?.v !== 1 || donor?.v !== 1 ||
      outlineDigest(host.p) !== cut.hostHash || outlineDigest(donor.p) !== cut.donorHash) return null

  const glyph = partOf(host), contours = siCounterContours(glyph.contours, composer.fontStyle)
  const body = contours[cut.host[0]], stroke = partOf(donor).contours[cut.bend[0]]
  /** @param {'light' | 'heavy'} master */
  const splice = master => graftBend(
    /** @type {Segment[]} */ (segments(body.ops, body[master])),
    /** @type {Segment[]} */ (segments(stroke.ops, stroke[master])), cut)
  const light = splice('light'), heavy = splice('heavy')
  contours[cut.host[0]] = { ...body, ops: light.map(([op, points]) => [op, points.length, false]),
    light: coordinates(light), heavy: coordinates(heavy) }
  const part = { ...derived(glyph, contours, glyph.box), inkLength: partInk(glyph) }
  const { f, u, ink } = composer.rec('巳')
  return { part, f, u, ink, o: contours.length }
}
