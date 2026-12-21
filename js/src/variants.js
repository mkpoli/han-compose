// @ts-check
// The variation sequences an export draws: `variants.json`, each character with the selectors its
// font draws as a glyph of its own. An export of a font with none has no such file.
import { download } from './retry.js'

/** @type {Map<string, Promise<Map<string, string[]>>>} */
const lists = new Map()

/**
 * Every character of the export at `base` with the variation sequences it draws, the plain character
 * left out: 者 → [者 U+8005 U+E0101]. Read once a page; an export without the file answers an empty map.
 * @param {string} base The folder holding the export.
 * @param {{ fetch?: (url: string) => Promise<Response> }} [options]
 * @returns {Promise<Map<string, string[]>>}
 */
export function variationSequences(base, { fetch: get = download } = {}) {
  const root = base.endsWith('/') ? base : `${base}/`
  let list = lists.get(root)
  if (!list) {
    list = (async () => {
      const response = await get(`${root}variants.json`)
      if (response.status === 404) return new Map()
      if (!response.ok) throw new Error(`variants.json: ${response.status}`)
      const index = /** @type {Record<string, string>} */ (await response.json())
      return new Map(Object.entries(index).map(([char, selectors]) => [char, [...selectors].map(selector => char + selector)]))
    })()
    // A failed read is asked for again by the next caller.
    list.catch(() => { if (lists.get(root) === list) lists.delete(root) })
    lists.set(root, list)
  }
  return list
}

/** @type {Map<string, string[]> | null} */
let compatibilityByBase = null
/** The CJK compatibility ideograph a standardized variation sequence stands for: 艹 U+8279 U+FE01 is
 *  艹 U+FA5E, 勺 U+52FA U+FE01 is 勺 U+2F828. StandardizedVariants.txt gives each compatibility
 *  ideograph its unified ideograph with U+FE00 onward, counted in code point order among the
 *  compatibility ideographs of that unified ideograph. Null for any other key.
 *  @param {string} key */
export function compatibilityIdeograph(key) {
  const chars = [...key]
  if (chars.length !== 2) return null
  const selector = chars[1].codePointAt(0) ?? 0
  if (selector < 0xFE00 || selector > 0xFE0F) return null
  if (!compatibilityByBase) {
    compatibilityByBase = new Map()
    for (const [first, last] of [[0xF900, 0xFAFF], [0x2F800, 0x2FA1F]]) {
      for (let point = first; point <= last; point++) {
        const char = String.fromCodePoint(point), unified = char.normalize('NFC')
        if (unified === char) continue
        const list = compatibilityByBase.get(unified) ?? []
        list.push(char)
        compatibilityByBase.set(unified, list)
      }
    }
  }
  return compatibilityByBase.get(chars[0])?.[selector - 0xFE00] ?? null
}

// Unicode IVD 2026-08-03, U+8279. Adobe-Japan1 CIDs 14197, 14198 and 14199
// correspond respectively to MJ021481, MJ030293 and MJ030292. FE00 and FE01
// are the standardized variants for compatibility ideographs FA5D and FA5E.
export const grassIVS = Object.freeze({ connected: '艹\u{E0100}', split: '艹\u{E0102}', inward: '艹\u{E0101}' })
const grassShapes = new Map([
  ...['艹', '⺾', grassIVS.connected, '艹\u{E0105}'].map(s => [s, '艹']),
  ...['⺿', '艹', '艹\uFE01', grassIVS.split, '艹\u{E0104}'].map(s => [s, '⺿']),
  ...['⻀', '艹', '艹\uFE00', grassIVS.inward, '艹\u{E0103}'].map(s => [s, '⻀']),
].map(([text, shape]) => /** @type {[string,string]} */ ([text, shape])))

/** Contextual drawing key for a single grass radical token. @param {string} text */
export const grassShape = text => grassShapes.get(text)

// Equivalent compositional parts that share a cut/form pool while retaining their own
// written code point in the parsed tree (all non-split CJK Radical Supplement duplicates,
// exact CJK Stroke equivalents, 卝 -> ⻀, and 1-dot walk compat/IVS forms -> 辶).
const partKeys = new Map([
  ['卝', '⻀'],
  ['辶', '辶'], ['辶\uFE00', '辶'], ['辶\u{E0102}', '辶'],
  // CJK Radical Supplement (U+2E80..U+2EFF) -> compositional Unified Ideograph head
  ['⺁', '厂'], ['⺂', '乛'], ['⺃', '乚'], ['⺄', '乙'], ['⺅', '亻'],
  ['⺆', '冂'], ['⺇', '𠘨'], ['⺉', '刂'], ['⺊', '卜'], ['⺋', '㔾'],
  ['⺎', '兀'], ['⺏', '尣'], ['⺐', '尢'], ['⺑', '𡯂'], ['⺒', '巳'],
  ['⺓', '幺'], ['⺔', '彑'], ['⺕', '𫜹'], ['⺖', '忄'], ['⺘', '扌'],
  ['⺙', '攵'], ['⺛', '旡'], ['⺝', '月'], ['⺞', '歺'], ['⺟', '母'],
  ['⺠', '民'], ['⺡', '氵'], ['⺢', '氺'], ['⺣', '灬'], ['⺤', '爫'],
  ['⺥', '爫'], ['⺦', '丬'], ['⺨', '犭'], ['⺩', '王'], ['⺪', '𤴔'],
  ['⺬', '示'], ['⺭', '礻'], ['⺮', '𥫗'], ['⺯', '糹'],
  ['⺰', '纟'], ['⺱', '罓'], ['⺲', '罒'], ['⺳', '㓁'], ['⺴', '冗'],
  ['⺵', '𦉫'], ['⺶', '羊'], ['⺷', '𦍌'], ['⺸', '𦍋'], ['⺹', '耂'],
  ['⺺', '肀'], ['⺻', '聿'], ['⺽', '𦥑'], ['⻁', '虎'], ['⻂', '衤'],
  ['⻃', '覀'], ['⻄', '西'], ['⻅', '见'], ['⻆', '角'], ['⻇', '𧢲'],
  ['⻈', '讠'], ['⻉', '贝'], ['⻊', '𧾷'], ['⻋', '车'], ['⻌', '辶'],
  ['⻍', '辶'], ['⻎', '辶'], ['⻏', '阝'], ['⻐', '钅'], ['⻑', '長'],
  ['⻒', '镸'], ['⻓', '长'], ['⻔', '门'], ['⻕', '𨸏'], ['⻖', '阝'],
  ['⻗', '雨'], ['⻘', '青'], ['⻙', '韦'], ['⻚', '页'], ['⻛', '风'],
  ['⻜', '飞'], ['⻝', '飠'], ['⻞', '𩙿'], ['⻟', '飠'], ['⻠', '饣'],
  ['⻡', '𩠐'], ['⻢', '马'], ['⻣', '骨'], ['⻤', '鬼'], ['⻥', '鱼'],
  ['⻦', '鸟'], ['⻧', '卤'], ['⻨', '麦'], ['⻩', '黄'], ['⻪', '黾'],
  ['⻫', '斉'], ['⻬', '齐'], ['⻭', '歯'], ['⻮', '齿'], ['⻯', '竜'],
  ['⻰', '龙'], ['⻱', '龜'], ['⻲', '亀'], ['⻳', '龟'],
  // CJK Strokes (U+31C0..U+31E5) with exact Unicode EUI Unified Ideograph equivalents
  ['㇆', '𠃌'], ['㇏', '乀'], ['㇐', '一'], ['㇑', '丨'], ['㇒', '丿'],
  ['㇓', '丿'], ['㇔', '丶'], ['㇕', '𠃍'], ['㇖', '乛'], ['㇗', '𠃊'],
  ['㇘', '𠃎'], ['㇙', '𠄌'], ['㇚', '亅'], ['㇛', '𡿨'], ['㇜', '𠃋'],
  ['㇝', '乀'], ['㇞', '𠃑'], ['㇟', '乚'], ['㇠', '乙'], ['㇡', '𠄎'],
])

/** Minimum contour count required for a host cut of a split/inward grass part (rejects 1-contour 艹 cuts). */
export const MIN_VARIANT_CONTOURS = new Map([
  ['卝', 2], ['⺿', 2], ['⻀', 2],
])

/** Parts with dots that stand apart, by the place their hosts hold them in, with how many dots make
 *  a row and how many a column (0 where the dots form no columns). Some hosts give such a dot to the
 *  neighbouring part: the lower right dot of 雨 in Nôm Na Tống's 靄 goes to 謁, both lower dots in
 *  Zhuque Fangsong's 霏 to 非, and the fourth dot of 魚 in Kureedo's 魞 to 入.
 *  @type {ReadonlyMap<string, { place: string, row: number, column: number }>} */
export const DOTTED_PARTS = new Map([
  ['雨', { place: 'T', row: 2, column: 2 }],
  ['魚', { place: 'L', row: 4, column: 0 }],
])

/** Compositional part key for form/cut lookup (`卝` -> `⻀`, `⺅` -> `亻`, Kangxi Radicals U+2F00..U+2FD5 -> Unified Ideographs, grass variants -> `艹`/`⺿`/`⻀`). @param {string} text */
export const partKey = text => {
  const mapped = partKeys.get(text) ?? grassShapes.get(text)
  if (mapped) return mapped
  if (text.length === 1) {
    const cp = text.charCodeAt(0)
    if (cp >= 0x2F00 && cp <= 0x2FD5) return text.normalize('NFKC')
  }
  return text
}

/** Attested spellings of the grass radical, grouped by the contextual shape used by the
 * composer. The literal drawings are feature values. Look up each exact sequence in the
 * IVD catalogue for its collection-specific glyph identifiers. */
export const grassFamily = {
  id: 'grass/8279',
  subjects: [...grassShapes.keys()],
  reference: '艹',
  axes: [
    { id: 'crossbar', property: 'continuity', locus: [{ path: [] }], values: ['joined', 'divided'] },
    { id: 'shape', property: 'outline', locus: [{ path: [] }], values: ['艹', '⺿', '⻀'] },
  ],
  forms: [...grassShapes].filter(([text]) => text !== '艹').map(([text, shape]) => {
    const [base, selector] = [...text]
    const id = (selector ?? base).codePointAt(0)?.toString(16).toUpperCase() ?? ''
    const kind = !selector ? 'character' : id.startsWith('E01') ? 'ivs' : 'svs'
    return { id, text, kind, traits: { crossbar: shape === '艹' ? 'joined' : 'divided', shape } }
  }),
  sources: [
    'https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt',
    'https://www.unicode.org/Public/16.0.0/ucd/StandardizedVariants.txt',
  ],
}

/** Compare the horizontal span of stroke 1 with stroke 2. Only the longer
 * form has a registered IVS in the 2026-08-03 IVD. */
export const tianFamily = {
  id: 'VR/5929', subjects: ['天'], reference: '天',
  axes: [{ id: 'firstHorizontal', property: 'relativeLength', locus: [{ path: [], strokes: [1, 2] }],
    values: ['longer', 'shorter'] }],
  forms: [
    { id: 'longer', text: '天\u{E0100}', kind: 'ivs', traits: { firstHorizontal: 'longer' },
      sources: [
        { author: 'Unicode Consortium', edition: '2026-08-03', collection: 'Adobe-Japan1', identifier: 'CID+3121',
          url: 'https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt' },
        { author: 'GlyphWiki contributors', retrieved: '2026-12-16', url: 'https://glyphwiki.org/api/glyph?name=u5929-ue0100@7' },
        { author: 'GlyphWiki contributors', retrieved: '2026-12-16', url: 'https://glyphwiki.org/api/glyph?name=u5929-j@2' },
      ] },
    { id: 'shorter', text: '天', kind: 'character', aliases: ['&GW-u5929-g;'], traits: { firstHorizontal: 'shorter' },
      sources: [{ author: 'GlyphWiki contributors', retrieved: '2026-12-16', url: 'https://glyphwiki.org/api/glyph?name=u5929-g@4' }] },
  ],
}
