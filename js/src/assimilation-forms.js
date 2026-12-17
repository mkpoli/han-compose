// @ts-check
// Cross-script component assimilation families (楷化 / 假名化): distinct code points that stand in
// for one another in mixed-script IDS descriptions (e.g. ⿵門T ↔ ⿵門丅/⿵門丁, ⿰3他 ↔ ⿰了他,
// ⿰彳ヱ ↔ ⿰彳卫 / ⿰イヱ, ⿰丨云 ↔ ⿰ト云). Each entry records its evidence tier and source so
// editorial correspondences stay distinct from attested ones.

/** @typedef {'attested' | 'editorial'} EvidenceTier */
/** @typedef {{ id: string, text: string, traits: { script: string }, relation: 'assimilation', tier: EvidenceTier }} AssimilationForm */
/** @typedef {{ id: string, kind: 'assimilation', subjects: string[], reference: string, axes: { id: 'script', property: 'assimilation', locus: { path: number[] }[], values: string[] }[], forms: AssimilationForm[], sources: string[] }} AssimilationFamily */

const ISSUE_2576 = 'https://github.com/mkpoli/glyph-atlas/issues/2576'
const ISSUE_2602 = 'https://github.com/mkpoli/glyph-atlas/issues/2602'
const ISSUE_2616 = 'https://github.com/mkpoli/glyph-atlas/issues/2616'

/** @type {readonly { id: string, reference: string, forms: { text: string, script: string, tier: EvidenceTier }[], sources: string[] }[]} */
const ENTRIES = [
  {
    id: 'T',
    reference: 'T',
    forms: [
      { text: 'T', script: 'latin', tier: 'editorial' },
      { text: '丅', script: 'han', tier: 'editorial' },
      { text: '丁', script: 'han', tier: 'editorial' },
      { text: 'ㄒ', script: 'bopomofo', tier: 'attested' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '3',
    reference: '3',
    forms: [
      { text: '3', script: 'latin', tier: 'editorial' },
      { text: '了', script: 'han', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: 'ヱ',
    reference: 'ヱ',
    forms: [
      { text: 'ヱ', script: 'kana', tier: 'attested' },
      { text: '卫', script: 'han', tier: 'attested' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '亻',
    reference: '亻',
    forms: [
      { text: '亻', script: 'han', tier: 'attested' },
      { text: 'イ', script: 'kana', tier: 'attested' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: 'ト',
    reference: 'ト',
    forms: [
      { text: 'ト', script: 'kana', tier: 'attested' },
      { text: '卜', script: 'han', tier: 'attested' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '〇',
    reference: '〇',
    forms: [
      { text: '〇', script: 'han', tier: 'attested' },
      { text: 'O', script: 'latin', tier: 'attested' },
      { text: 'o', script: 'latin', tier: 'editorial' },
      { text: '0', script: 'latin', tier: 'editorial' },
      { text: 'ㅇ', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2602],
  },
  {
    id: '丿',
    reference: '丿',
    forms: [
      { text: '丿', script: 'han', tier: 'attested' },
      { text: 'ノ', script: 'kana', tier: 'attested' },
    ],
    sources: [ISSUE_2602],
  },
  {
    id: '龴',
    reference: '龴',
    forms: [
      { text: '龴', script: 'han', tier: 'attested' },
      { text: 'マ', script: 'kana', tier: 'attested' },
    ],
    sources: [ISSUE_2602],
  },
  // Clean 1-to-1 Katakana ↔ Han component pairs (issue #2616 / Ashide).
  ...[
    ['力', 'カ'],
    ['𠂇', 'ナ'],
    ['工', 'エ'],
    ['二', 'ニ'],
    ['八', 'ハ'],
    ['口', 'ロ'],
    ['厶', 'ム'],
    ['夕', 'タ'],
    ['千', 'チ'],
    ['乂', 'メ'],
    ['刂', 'リ'],
    ['三', 'ミ'],
    ['礻', 'ネ'],
    ['宀', 'ウ'],
    ['又', 'ヌ'],
    ['匕', 'ヒ'],
    ['井', 'ヰ'],
  ].map(([han, kana]) => ({
    id: han,
    reference: han,
    forms: [
      { text: han, script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      { text: kana, script: 'kana', tier: /** @type {EvidenceTier} */ ('attested') },
    ],
    sources: [ISSUE_2616],
  })),
  // Clean 1-to-1 Bopomofo ↔ Han historical source / kStrange component pairs (#zh, 2026-12-17).
  ...[
    ['丂', 'ㄎ'],
    ['丩', 'ㄐ'],
    ['乀', 'ㄟ'],
    ['巜', 'ㄍ'],
    ['帀', 'ㄭ'],
    ['㞢', 'ㄓ'],
    ['𠀀', 'ㄛ'],
    ['𠃊', 'ㆹ'],
    ['𠀅', 'ㄞ'],
    ['𠃋', 'ㄥ'],
    ['𠄎', 'ㄋ'],
    ['𠚣', 'ㄉ'],
    ['𠫓', 'ㄊ'],
    ['𠮚', 'ㄖ'],
    ['𡰣', 'ㄕ'],
    ['𰆊', 'ㄗ'],
    ['𲏆', 'ㄌ'],
  ].map(([han, bopomofo]) => ({
    id: han,
    reference: han,
    forms: [
      { text: han, script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      { text: bopomofo, script: 'bopomofo', tier: /** @type {EvidenceTier} */ ('attested') },
    ],
    sources: [ISSUE_2576],
  })),
  // Multi-script Bopomofo ↔ Han ↔ Latin/Kana component families (#zh, 2026-12-17).
  {
    id: '丫',
    reference: '丫',
    forms: [
      { text: '丫', script: 'han', tier: 'attested' },
      { text: 'ㄚ', script: 'bopomofo', tier: 'attested' },
      { text: 'Y', script: 'latin', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '㐅',
    reference: '㐅',
    forms: [
      { text: '㐅', script: 'han', tier: 'attested' },
      { text: 'ㄨ', script: 'bopomofo', tier: 'attested' },
      { text: 'X', script: 'latin', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '乜',
    reference: '乜',
    forms: [
      { text: '乜', script: 'han', tier: 'attested' },
      { text: 'ㆤ', script: 'bopomofo', tier: 'attested' },
      { text: 'セ', script: 'kana', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '𠃒',
    reference: '𠃒',
    forms: [
      { text: '𠃒', script: 'han', tier: 'attested' },
      { text: 'ㄝ', script: 'bopomofo', tier: 'attested' },
      { text: 'せ', script: 'kana', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
  {
    id: '𡿨',
    reference: '𡿨',
    forms: [
      { text: '𡿨', script: 'han', tier: 'attested' },
      { text: 'ㄑ', script: 'bopomofo', tier: 'attested' },
      { text: 'く', script: 'kana', tier: 'editorial' },
    ],
    sources: [ISSUE_2576],
  },
]

/** @type {readonly AssimilationFamily[]} */
export const assimilationFamilies = Object.freeze(ENTRIES.map(entry => {
  const values = [...new Set(entry.forms.map(form => form.script))]
  return {
    id: `assimilation/${entry.id}`,
    kind: /** @type {const} */ ('assimilation'),
    subjects: entry.forms.map(form => form.text),
    reference: entry.reference,
    axes: [
      {
        id: /** @type {const} */ ('script'),
        property: /** @type {const} */ ('assimilation'),
        locus: [{ path: [] }],
        values,
      },
    ],
    forms: entry.forms.map(form => ({
      id: form.text,
      text: form.text,
      traits: { script: form.script },
      relation: /** @type {const} */ ('assimilation'),
      tier: form.tier,
    })),
    sources: [...entry.sources],
  }
}))

/** @type {Map<string, AssimilationFamily[]>} */
const byText = new Map()
/** @type {Map<string, string[]>} */
const equivalents = new Map()

for (const family of assimilationFamilies) {
  for (const text of family.subjects) {
    const list = byText.get(text)
    if (list) list.push(family)
    else byText.set(text, [family])
    const peers = equivalents.get(text) ?? []
    for (const other of family.subjects) {
      if (other !== text && !peers.includes(other)) peers.push(other)
    }
    equivalents.set(text, peers)
  }
}
for (const list of byText.values()) Object.freeze(list)
for (const peers of equivalents.values()) Object.freeze(peers)

/** Assimilation families containing `text`.
 * @param {string} text @returns {readonly AssimilationFamily[]} */
export const assimilationFamiliesFor = text => byText.get(text) ?? []

/** Cross-script assimilated counterparts of `text` (excluding `text` itself), for search expansion.
 * @param {string} text @returns {readonly string[]} */
export const assimilationEquivalents = text => equivalents.get(text) ?? []
