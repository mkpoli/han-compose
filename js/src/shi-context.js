import { derived, partOf } from './geometry.js'
import { partitionChainHost } from './host-chain.js'
import { reconnectStroke } from './stroke-donors.js'
import { outlineDigest } from './sha256.js'
import { drawingChain } from './chain-corrections.js'
import { parseChain } from './stroke-chain.js'

// Yi Bai gives the same 氏 with 𠄌 at level 0 and 𠃊 at level 2 in both revisions.
// 𫠠 owns the crossing 一 and the sweeping ㇂. The enclosure owns 丿 and the left turn.
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv0.txt#L7696
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv2.txt#L7696
// https://github.com/yi-bai/ids/blob/629d0b74/ids_lv0.txt#L7696
// https://github.com/yi-bai/ids/blob/629d0b74/ids_lv2.txt#L7696
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv0.txt#L74700
const spellings = new Map(['#(丿𠄌)', '#(丿𠃊)', '#(丿𠄌>)', '#(丿𠃊>)'].map(written => {
  const key = `⿸${written}𫠠`, canonical = drawingChain(written)
  const strokes = parseChain(canonical)?.strokes.map(stroke => stroke.char) ?? []
  return [key, { written, inputs: [key, `⿸${canonical}𫠠`, '氏', written, canonical, '𫠠', ...strokes] }]
}))

// A brush joins the two components. Following complementary runs on its outer
// boundary and counter, then closing each cut, preserves the original joints.
/** @type {Record<string, {hash: string, contours: number[][]} | {hash: string, runs: number[][][]}>} */
const cuts = {
  sans: { hash: 'fb9d170962bc2bc86f1d7ecaca5c41c008b3b1160a0933d8209f2fc4b060c73d', contours: [[2, 3, 4], [0, 1]] },
  serif: { hash: '6287432ed9af11fb2f3241889e4eaeae6de532452aacbb254f3d07226dca3b1b', contours: [[0, 1, 3], [2, 4]] },
  regular: { hash: 'bb673c944ce866504275a6aff3728e6d19830caf9d65bea47ac6dfc095ba56ed', runs: [
    [[0, 54, 112], [0, 0, 0], [1, 7, 10], [1, 0, 0]], [[0, 0, 54], [1, 0, 7]],
  ] },
  fangsong: { hash: '55e3a28163bbaff518c5c613f4c35455ab587d5b9f6752705cd2622dfb8473ad', runs: [
    [[0, 14, 53]], [[0, 53, 85], [0, 0, 14]],
  ] },
  'pen-writing': { hash: '445a51a633090a630f9ef5ba3f254afd7acfef9e4fb8062f6ab48198971049b9', runs: [
    [[0, 10, 55], [1, 1, 4]], [[0, 55, 79], [0, 0, 10], [1, 4, 6], [1, 0, 1]],
  ] },
  woodblock: { hash: 'ff9a01680290ab886b1e1aa81f44dbee1b1620c377650ea491db5761ac1e3cbf', runs: [
    [[0, 28, 46], [1, 6, 6], [1, 0, 3]], [[0, 46, 53], [0, 0, 28], [1, 3, 6]],
  ] },
}

/** @param {string} key */
export const shiContextDonors = key => spellings.has(key) ? ['氏'] : []

/** @param {import('./compose.js').Composer} composer @param {string} key */
export const excludedShiContext = (composer, key) => spellings.get(key)?.inputs.some(input => composer.excluded(input)) ?? false

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function shiContextParts(composer, key, region) {
  const context = spellings.get(key), cut = cuts[composer.fontStyle]
  if (!context || !cut || excludedShiContext(composer, key)) return null
  const record = composer.glyphRecord('氏')
  if (record?.v !== 1 || outlineDigest(record.p) !== cut.hash) return null
  const leaves = [context.written, '𫠠']
  const groups = 'contours' in cut ? cut.contours : (/** @type {any} */ final) => cut.runs.map(operand =>
    derived(final, [reconnectStroke(final.contours, operand)]))
  return partitionChainHost(composer, partOf(record), region, '氏', leaves, groups)
}
