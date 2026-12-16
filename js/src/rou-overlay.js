// @ts-nocheck
import { contourSections, cutContours, derived, EM_BOX, mapped, partInk, partOf, placed } from './geometry.js'
import { hexOf } from './sha256.js'

// In 禺 the central stroke of 禸 passes through 日. Keep it attached to the
// lower frame and open the two upper counters by omitting 日's middle bar.
// Each section names a contour and its first and last commands in the donor.
const forms = {
  sans: {
    digest: '0b13d32cbb85bbb1d7a0a2bb85251b6b82e4470eab0bea0d697708d1336143fd',
    cut: g => [derived(g, [g.contours[5], contourSections(g.contours, [3, 1, 2], [4, 3, 3], [4, 0, 0])]),
      cutContours(g, [0, 1, 2, 6, 7])],
  },
  serif: {
    digest: '1a10a772013d9869fdaa081050bec84b8df618e525870d16b5ed8a9cd954b805',
    cut: g => [cutContours(g, [4, 5, 6]), cutContours(g, [0, 1, 2, 3, 8])],
  },
  woodblock: {
    digest: '36fdfe05da0bc62c87a3176cb8d7763625230e17020318871a5351d72899b0a2',
    mouth: [0, 27, 40],
    counter: [[1, 0, 1], [3, 1, 1], [4, 2, 2], [2, 4, 4], [2, 0, 0]],
    body: [[2, 1, 1], [0, 40, 46], [0, 0, 27], [1, 4, 4], [1, 0, 0]],
  },
  regular: {
    digest: '8684792629a5473d4d221ee4d03a184f24da9c216ef9ef40245f97d2baad0579',
    mouth: [0, 2, 45],
    counter: [[1, 6, 6], [1, 0, 1], [2, 8, 8], [2, 0, 2], [4, 0, 6], [3, 12, 18], [3, 0, 0]],
    body: [[3, 0, 7], [4, 7, 7], [4, 0, 0], [0, 45, 157], [0, 0, 2], [2, 2, 3], [1, 2, 6]],
  },
  fangsong: {
    digest: 'cb3111defc0c0d9f68e85ae843ca001c404b5080aeaa3e36b10986c0f91895cb',
    mouth: [0, 51, 83],
    counter: [[1, 8, 10], [1, 0, 0], [2, 16, 19], [2, 0, 4]],
    body: [[2, 4, 7], [2, 14, 16], [0, 83, 100], [0, 0, 51], [1, 0, 1], [1, 7, 8]],
  },
  'pen-writing': {
    digest: '069536c1484e641bad8e97bb84f4e2e0c921a25ac3e367cb4cbc963d51551d62',
    mouth: [0, 13, 33],
    counter: [[1, 0, 0], [3, 1, 2], [4, 1, 2], [2, 3, 3], [2, 0, 0], [1, 3, 3]],
    body: [[2, 0, 0], [0, 33, 64], [0, 0, 13], [1, 3, 3]],
  },
}

// The brush and woodblock faces join the two parts in one contour. The cut
// starts and ends under the top bar. Carry the cap a short way into its ink
// so separately rasterized layers meet without a hairline seam.
function joinedParts(donor, form) {
  const arc = (...sections) => contourSections(donor.contours, ...sections)
  const stem = arc(...form.body)
  for (const points of [stem.light, stem.heavy]) {
    points[1] += 8
    points[points.length - 1] += 8
  }
  return [derived(donor, [arc(form.mouth), arc(...form.counter)]), derived(donor, [stem])]
}

export function isRouOverlay(node) {
  return Array.isArray(node) && node[0] === '⿻' && !node.note && node.length === 3 &&
    ((node[1] === '口' && node[2] === '禸') || (node[1] === '禸' && node[2] === '口'))
}

export function rouOverlayParts(composer, node, region) {
  if (!isRouOverlay(node) || ['禺', '禸', '口'].some(ch => composer.excluded(ch))) return null
  const form = forms[composer.fontStyle]
  if (composer.disabledRules?.has('rou-overlay')) return null
  const record = composer.glyphRecord('禺')
  if (!form || !record || hexOf(JSON.stringify(record.p)) !== form.digest || !composer.ruleOn('rou-overlay')) return null
  const donor = partOf(record)
  const parts = form.cut ? form.cut(donor) : joinedParts(donor, form)
  const rou = composer.glyph('禸')
  const frame = rou ? mapped(rou.box, EM_BOX, region) : region
  const result = parts.map((part, i) => ({
    ...placed(part, part.box, mapped(part.box, donor.box, frame), partInk(part), '口禸'[i] + ' from 禺'),
    fixed: true, sharedFrame: 'rou-overlay',
  }))
  return node[1] === '口' ? result : result.reverse()
}
