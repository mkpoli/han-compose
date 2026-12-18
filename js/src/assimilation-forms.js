// @ts-check
// Cross-script component assimilation families (楷化 / 假名化): distinct code points that stand in
// for one another in mixed-script IDS descriptions (e.g. ⿵門T ↔ ⿵門丅/⿵門丁, ⿰3他 ↔ ⿰了他,
// ⿰彳ヱ ↔ ⿰彳卫 / ⿰イヱ, ⿰丨云 ↔ ⿰ト云). Each entry records its evidence tier and source so
// editorial correspondences stay distinct from attested ones.
//
// A family is one comparison group, and search finds every form of it from any other. Its forms
// fall into strands (`strand`, the family's reference unless a form names another). Forms of one
// strand are the same component; forms of different strands only may be (有可能統合), so a
// description written with one is found by, but never rewritten to or filed as, the other.

/** @typedef {'attested' | 'editorial'} EvidenceTier */
/** @typedef {{ id: string, text: string, traits: { script: string }, relation: 'assimilation', tier: EvidenceTier, strand: string }} AssimilationForm */
/** @typedef {{ id: string, kind: 'assimilation', subjects: string[], reference: string, axes: { id: 'script', property: 'assimilation', locus: { path: number[] }[], values: string[] }[], forms: AssimilationForm[], sources: string[] }} AssimilationFamily */

const ISSUE_2576 = 'https://github.com/mkpoli/glyph-atlas/issues/2576'
const ISSUE_2602 = 'https://github.com/mkpoli/glyph-atlas/issues/2602'
const ISSUE_2616 = 'https://github.com/mkpoli/glyph-atlas/issues/2616'
const ISSUE_2664 = 'https://github.com/mkpoli/glyph-atlas/issues/2664'
const ISSUE_2674 = 'https://github.com/mkpoli/glyph-atlas/issues/2674'
const ISSUE_2752 = 'https://github.com/mkpoli/glyph-atlas/issues/2752'
const ISSUE_779 = 'https://github.com/mkpoli/han-compose/issues/779'
const UCD = 'https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt'

/** @type {readonly { id: string, reference: string, forms: { text: string, script: string, tier: EvidenceTier, strand?: string }[], sources: string[] }[]} */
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
      { text: '\u110B', script: 'hangul', tier: 'editorial' },
      { text: '\u11BC', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2602, ISSUE_2664],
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
    ['八', 'ハ'],
    ['夕', 'タ'],
    ['千', 'チ'],
    ['刂', 'リ'],
    ['三', 'ミ'],
    ['礻', 'ネ'],
    ['宀', 'ウ'],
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
  // Katakana + Bopomofo ↔ Han families (#2616 + #2674).
  {
    id: '厶',
    reference: '厶',
    forms: [
      { text: '厶', script: 'han', tier: 'attested' },
      { text: 'ム', script: 'kana', tier: 'attested' },
      { text: 'ㄙ', script: 'bopomofo', tier: 'attested' },
    ],
    sources: [ISSUE_2616, ISSUE_2674],
  },
  {
    id: '又',
    reference: '又',
    forms: [
      { text: '又', script: 'han', tier: 'attested' },
      { text: 'ヌ', script: 'kana', tier: 'attested' },
      { text: 'ㄡ', script: 'bopomofo', tier: 'attested' },
    ],
    sources: [ISSUE_2616, ISSUE_2674],
  },
  // Katakana + Hangul ↔ Han families (#2616 + #2664).
  {
    id: '二',
    reference: '二',
    forms: [
      { text: '二', script: 'han', tier: 'attested' },
      { text: 'ニ', script: 'kana', tier: 'attested' },
      { text: '\u1196', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2616, ISSUE_2664],
  },
  {
    id: '口',
    reference: '口',
    forms: [
      { text: '口', script: 'han', tier: 'attested' },
      { text: 'ロ', script: 'kana', tier: 'attested' },
      { text: 'ㅁ', script: 'hangul', tier: 'editorial' },
      { text: '\u1106', script: 'hangul', tier: 'editorial' },
      { text: '\u11B7', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2616, ISSUE_2664],
  },
  // Clean 1-to-1 Bopomofo ↔ Han historical source / kStrange component pairs (#zh, 2026-12-17).
  ...[
    ['丂', 'ㄎ'],
    ['丩', 'ㄐ'],
    ['乀', 'ㄟ'],
    ['巜', 'ㄍ'],
    ['帀', 'ㄭ'],
    ['㞢', 'ㄓ'],
    ['𠀀', 'ㄛ'],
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
  // Bopomofo + Hangul ↔ Han family (#2576 + #2664).
  {
    id: '𠃊',
    reference: '𠃊',
    forms: [
      { text: '𠃊', script: 'han', tier: 'attested' },
      { text: 'ㆹ', script: 'bopomofo', tier: 'attested' },
      { text: 'ㄴ', script: 'hangul', tier: 'editorial' },
      { text: '\u1102', script: 'hangul', tier: 'editorial' },
      { text: '\u11AB', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2576, ISSUE_2664],
  },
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
  // The crossed shapes are searched as one group (#2752). 㐅 and 乂 are different characters,
  // and X is a Latin letter: ⿰X也 finds ⿰㐅也 and ⿰乂也 without being one of their descriptions.
  {
    id: '㐅',
    reference: '㐅',
    forms: [
      { text: '㐅', script: 'han', tier: 'attested' },
      { text: 'ㄨ', script: 'bopomofo', tier: 'attested' },
      { text: '〤', script: 'suzhou', tier: 'editorial' },
      { text: '乂', script: 'han', tier: 'attested', strand: '乂' },
      { text: 'メ', script: 'kana', tier: 'attested', strand: '乂' },
      { text: 'X', script: 'latin', tier: 'editorial', strand: 'X' },
    ],
    sources: [ISSUE_2576, ISSUE_2616, ISSUE_779, ISSUE_2752],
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
  // Common-Han Bopomofo ↔ Han pairs omitted by Unihan kStrange (issue #2674).
  ...[
    ['勹', 'ㄅ'],
    ['攵', 'ㄆ'],
    ['冂', 'ㄇ'],
    ['厂', 'ㄏ'],
    ['彳', 'ㄔ'],
    ['幺', 'ㄠ'],
    ['尢', 'ㄤ'],
    ['儿', 'ㄦ'],
    ['凵', 'ㄩ'],
    ['万', 'ㄪ'],
    ['兀', 'ㄫ'],
    ['广', 'ㄬ'],
  ].map(([han, bopomofo]) => ({
    id: han,
    reference: han,
    forms: [
      { text: han, script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      { text: bopomofo, script: 'bopomofo', tier: /** @type {EvidenceTier} */ ('attested') },
    ],
    sources: [ISSUE_2674],
  })),
  // Bopomofo + Hangul ↔ Han families (#2664 + #2674).
  {
    id: '匚',
    reference: '匚',
    forms: [
      { text: '匚', script: 'han', tier: 'attested' },
      { text: 'ㄈ', script: 'bopomofo', tier: 'attested' },
      { text: 'ㄷ', script: 'hangul', tier: 'editorial' },
      { text: '\u1103', script: 'hangul', tier: 'editorial' },
      { text: '\u11AE', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2664, ISSUE_2674],
  },
  {
    id: '一',
    reference: '一',
    forms: [
      { text: '一', script: 'han', tier: 'attested' },
      { text: 'ㄧ', script: 'bopomofo', tier: 'attested' },
      { text: 'ㅡ', script: 'hangul', tier: 'editorial' },
      { text: '\u1173', script: 'hangul', tier: 'editorial' },
    ],
    sources: [ISSUE_2664, ISSUE_2674],
  },
  // Hangul Jamo + Hangul Compatibility Jamo ↔ Han component pairs (issue #2664).
  ...[
    ['𠃍', ['ㄱ', '\u1100', '\u11A8']],
    ['己', ['ㄹ', '\u1105', '\u11AF']],
    ['人', ['ㅅ', '\u1109', '\u11BA']],
    ['从', ['ㅆ', '\u110A', '\u11BB']],
    ['𰀄', ['ㅌ', '\u1110', '\u11C0']],
    ['𮯰', ['ㅍ', '\u1111', '\u11C1']],
  ].map(([han, jamos]) => ({
    id: /** @type {string} */ (han),
    reference: /** @type {string} */ (han),
    forms: [
      { text: /** @type {string} */ (han), script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      .../** @type {string[]} */ (jamos).map(text => ({ text, script: 'hangul', tier: /** @type {EvidenceTier} */ ('editorial') })),
    ],
    sources: [ISSUE_2664],
  })),
  // Hangul + Suzhou numeral ↔ Han family (glyph-atlas #2664, han-compose #779).
  {
    id: '丨',
    reference: '丨',
    forms: [
      { text: '丨', script: 'han', tier: 'attested' },
      { text: 'ㅣ', script: 'hangul', tier: 'editorial' },
      { text: '\u1175', script: 'hangul', tier: 'editorial' },
      { text: '〡', script: 'suzhou', tier: 'editorial' },
    ],
    sources: [ISSUE_2664, ISSUE_779],
  },
  // Suzhou numerals (蘇州碼子) that Unicode gives a compatibility decomposition to one ideograph.
  ...[
    ['十', '〸'],
    ['卄', '〹'],
    ['卅', '〺'],
  ].map(([han, numeral]) => ({
    id: han,
    reference: han,
    forms: [
      { text: han, script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      { text: numeral, script: 'suzhou', tier: /** @type {EvidenceTier} */ ('attested') },
    ],
    sources: [UCD, ISSUE_779],
  })),
  // Suzhou numerals drawn like one Han component. 〢 〥 〧 〨 〩 look like no single one.
  ...[
    ['川', '〣'],
    ['亠', '〦'],
  ].map(([han, numeral]) => ({
    id: han,
    reference: han,
    forms: [
      { text: han, script: 'han', tier: /** @type {EvidenceTier} */ ('attested') },
      { text: numeral, script: 'suzhou', tier: /** @type {EvidenceTier} */ ('editorial') },
    ],
    sources: [ISSUE_779],
  })),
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
      strand: form.strand ?? entry.reference,
    })),
    sources: [...entry.sources],
  }
}))

/** @type {Map<string, AssimilationFamily[]>} */
const byText = new Map()
/** @type {Map<string, string[]>} */
const equivalents = new Map()
/** @type {Map<string, string[]>} */
const options = new Map()

/** @param {Map<string, string[]>} map @param {string} text @param {string} other */
const add = (map, text, other) => {
  const peers = map.get(text) ?? []
  if (other !== text && !peers.includes(other)) peers.push(other)
  map.set(text, peers)
}

for (const family of assimilationFamilies) {
  for (const form of family.forms) {
    const list = byText.get(form.text)
    if (list) list.push(family)
    else byText.set(form.text, [family])
    equivalents.set(form.text, equivalents.get(form.text) ?? [])
    options.set(form.text, options.get(form.text) ?? [])
    for (const other of family.forms) {
      add(equivalents, form.text, other.text)
      if (other.strand !== form.strand) add(options, form.text, other.text)
    }
  }
}
for (const list of byText.values()) Object.freeze(list)
for (const peers of [...equivalents.values(), ...options.values()]) Object.freeze(peers)

/** Assimilation families containing `text`.
 * @param {string} text @returns {readonly AssimilationFamily[]} */
export const assimilationFamiliesFor = text => byText.get(text) ?? []

/** Cross-script assimilated counterparts of `text` (excluding `text` itself), for search expansion.
 * @param {string} text @returns {readonly string[]} */
export const assimilationEquivalents = text => equivalents.get(text) ?? []

/** Counterparts of `text` from other strands, which may be the same component but are not taken
 * for it (e.g. `X` and `乂` for `㐅`): search finds them, and nothing rewrites one into another.
 * @param {string} text @returns {readonly string[]} */
export const assimilationOptions = text => options.get(text) ?? []
