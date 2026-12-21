import { derived, mapped, partInk, partOf, placed } from './geometry.js'
import { drawingChain } from './chain-corrections.js'
import { partitionChainHost } from './host-chain.js'
import { parseChain } from './stroke-chain.js'
import { outlineDigest } from './sha256.js'
import { reconnectStroke } from './stroke-donors.js'

// Bai IDS guide §5.1, examples E009 and E00C (NightFurySL2001).
// https://nightfurysl2001.github.io/bai-ids/
// The cuts use the identified export outlines of 卬 and 母. In 母, each
// brush face draws the middle bar into both walls, with two counters.
const angled = '#(丿𠄌)'
const crossed = '#(-𠃌𠃊x0)'
const sources = new Map([
  [angled, { char: '卬', strokes: ['丿', '𠄌'] }],
  [crossed, { char: '母', strokes: ['𠃌', '𠃊'] }],
])
const angleCuts = new Map([
  ['88a9e49d4ab99a96ccc0276c6e6c067f0356968ed9b6eb36e9ce45556390c430', [0, 2, 4]],
  ['fd9e7cfbf40f59acad5e87da71dfb3f7886d0020f84fb77a33398c3bc5909df9', [2, 4, 5]],
  ['e24e746f7661e174a6104c9084deac94ab8819967052b4f70184c42e4366cf92', [0]],
  ['0cce4d1a40ae016e6c57146983ee850d9a1ccb068ca0ce9add6a1c73a58e6a07', [1]],
  ['0bd29a684cf61b0790f1693a186c315410671a4d763c77e62ba51395bfbadc22', [0]],
  ['c1f43acdab5cee26a35ea81c2ca6c4717c9476c25a0984e91fd2d21fb3e3dce3', [0]],
])
// Yi Bai lv0 writes ⿰#(丿𠄌)卩 for 卬; lv2 uses #(丿𠃊) in the same slot.
// Both levels give ⿰亻卬 for 仰. These complete contexts share the native
// rising foot, while the flat component within 乐 has its own donor.
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv0.txt#L1389
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv2.txt#L1389
// https://github.com/yi-bai/ids/blob/2597437b/ids_lv0.txt#L241
// https://github.com/yi-bai/ids/blob/629d0b74/ids_lv0.txt#L1389
// https://github.com/yi-bai/ids/blob/629d0b74/ids_lv2.txt#L1389
/** @type {Map<string, {host: string, leaves: string[], inputs: string[]}>} */
const angContexts = new Map([['⿰亻卬', { host: '仰', leaves: ['亻', '卬'], inputs: ['亻', '卬'] }]])
for (const left of [angled, '#(丿𠃊)', '#(丿𠄌>)', '#(丿𠃊>)']) {
  const pair = `⿰${left}卩`, canonical = drawingChain(left)
  const canonicalPair = `⿰${canonical}卩`
  const strokes = parseChain(canonical)?.strokes.map(s => s.char) ?? []
  const inputs = [pair, canonicalPair, left, canonical, '卩', ...strokes]
  angContexts.set(pair, { host: '卬', leaves: [left, '卩'], inputs })
  angContexts.set('⿰亻' + pair, { host: '仰', leaves: ['亻', left, '卩'],
    inputs: ['亻', '卬', '⿰亻卬', '⿰亻' + canonicalPair, ...inputs] })
}

// 亻, the rising frame and 卩 in reading order, from the six annotated strokes of 仰.
const yangCuts = new Map([
  ['b6ec3a71fa77bca9cd43235b7811210abf3c52228e62dec72a7471e68d8740cc', [[5, 6], [0, 1, 2], [3, 4]]],
  ['0de73d9cacf7b6f724fc74f87f3c87c3817b5170139b682089ed682713be2896', [[5, 6], [2, 4, 7], [0, 1, 3]]],
  ['4109ab767de55366cd61e06d0ab087fd949eb7104672d2d2b31df3d8bf1c44b7', [[1], [0], [2]]],
  ['127cb190976f0e0bac36e591bbba311be69c44f347f974ecd8df91329f1860ed', [[0], [1], [2]]],
  ['76f07d183406f8554fe61cd328c9670b908897a8641f771250a5dd75b8187651', [[0], [1], [2]]],
  ['f708ecf450f46c52fc48172b595ec52f5c01c7f1371433668fb8a61fe6e651c0', [[0], [1], [2]]],
])

/** @param {string} key */
export function angContextDonors(key) {
  const context = angContexts.get(key)
  return context ? [context.host] : []
}

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function angContextParts(composer, key, region) {
  const context = angContexts.get(key)
  if (!context) return null
  const { host, leaves, inputs } = context
  if ([host, key, ...inputs].some(input => composer.excluded(input))) return null
  const record = composer.glyphRecord(host)
  if (record?.v !== 1) return null
  const digest = outlineDigest(record.p), glyph = partOf(record)
  let groups
  if (host === '卬') {
    const frame = angleCuts.get(digest)
    if (!frame) return null
    const rest = Array.from({ length: glyph.contours.length }, (_, i) => i).filter(i => !frame.includes(i))
    groups = [frame, rest]
  } else {
    const cuts = yangCuts.get(digest)
    if (!cuts) return null
    groups = leaves.length === 2 ? [cuts[0], [...cuts[1], ...cuts[2]]] : cuts
  }
  return partitionChainHost(composer, glyph, region, host, leaves, groups)
}

const mother = new Map([
  ['09eda71e347b78b34128e9af4346fb864d661687b863179ff03d5e1ccab48653', [0, 1, 3, 4]],
  ['22ae3aaad8574db062966f29eb9d750dbd4a9162dac15479a21912be0da737fc', [2, 4, 5, 6]],
])

// Each run is [contour, first endpoint, last endpoint] through explicit
// pen segments. Keep the wall ends and reconnect across the omitted bar.
const joined = new Map([
  ['7b0eae960780a558bd70c1cfddf6b889614ef8d3ff6562da2fe9f01e31666ebd', [
    [[2, 18, 83], [2, 99, 126], [2, 0, 0]],
    [[3, 5, 15], [3, 0, 3], [4, 1, 12], [4, 0, 0]],
  ]],
  ['f56aa2d53b8545b2c1d33b5c57f23c0cf12ac4ae9545acc55cb216f7c18f6a03', [
    [[0, 61, 76], [0, 0, 19], [0, 29, 48]],
    [[1, 2, 6], [3, 0, 3]],
  ]],
  ['3dc80c92d6e9bec2bc3111a93d6aa20fde11cba7a2cc1e5ec8196ba8e76c5461', [
    [[0, 19, 36], [0, 49, 73], [0, 0, 9]],
    [[1, 4, 6], [1, 0, 3], [3, 1, 6]],
  ]],
  ['e13b44a02d34738568290c3035cd20eda239be34719f9b4e8525b698b13023db', [
    [[3, 0, 10], [3, 14, 21], [3, 27, 43]],
    [[1, 0, 1], [0, 0, 3], [1, 2, 3]],
  ]],
])

/** @param {string} key */
export const guideChainDonor = key => sources.get(key)?.char

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region @param {boolean} [atRoot] */
export function guideChainParts(composer, key, region, atRoot = false) {
  const source = sources.get(key)
  if (!source || [key, source.char, ...source.strokes].some(stroke => composer.excluded(stroke))) return null
  const record = composer.glyphRecord(source.char)
  if (record?.v !== 1) return null
  const digest = outlineDigest(record.p)
  const indices = (key === angled ? angleCuts : mother).get(digest)
  const reconnects = key === crossed ? joined.get(digest) : null
  if (!indices && !reconnects) return null

  const glyph = partOf(record)
  const contours = indices ? indices.map(i => glyph.contours[i])
    : (reconnects ?? []).map(runs => reconnectStroke(glyph.contours, runs))
  const piece = derived(glyph, contours)
  // 卬 compresses the frame into half an em. Restore the standalone proportions
  // measured from the Bai guide U+E009 before matching the face's ink metrics.
  let target = region
  if (atRoot) {
    const face = composer.C.face
    const box = key === angled ? [133, -59, 882, 825] : piece.box
    target = mapped(box, face, region)
  }
  return [placed(piece, piece.box, target, partInk(piece), `chain ${key}, cut from ${source.char}`)]
}
