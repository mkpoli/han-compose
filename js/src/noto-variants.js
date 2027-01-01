// @ts-check
// Native Noto Sans / Noto Serif IDS decompositions for IVS selector leaves that otherwise fall back
// to foreign Jigmo Mincho outlines, keeping native Noto strokes, terminals, and variable-font weights.
// Leaves already handled natively on main (冒 E0103, 幵 E0102/E0103, 肖 E0101, 半 E0101) are omitted.

/** @type {Record<string, string>} */
export const NOTO_VARIANT_SEQUENCES = {
  '啇\u{E0102}': '啇',
  '舀\u{E0104}': '⿱爫臼',
  '兼\u{E0105}': '⿱丷秉',
  '鬲\u{E0102}': '鬲',
  '𦈢\u{E0103}': '𦈢',
  '邦\u{E0104}': '邦',
  '卽\u{E0102}': '⿰皀卩',
  '俞\u{E0102}': '⿳亼一⿰月刂',
  '臿\u{E0102}': '臿',
  '章\u{E0102}': '章',
  '𠦅\u{E0101}': '⿰千干',
  '蒦\u{E0103}': '蒦',
  '監\u{E0102}': '監',
  '离\u{E0102}': '离',
  '蔑\u{E0104}': '⿳艹罒戍',
  '呈\u{E0104}': '呈',
  '留\u{E0102}': '留',
  '埶\u{E0102}': '埶',
  '鄕\u{E0102}': '鄕',
  '歲\u{E0101}': '歲',
  '卻\u{E0102}': '⿰谷卩',
  '將\u{E0104}': '⿰爿⿱夕寸',
  '隨\u{E0102}': '隨',
  '洴\u{E0102}': '洴',
  '凶\u{E0102}': '凶',
}

/** Native Noto IDS sequence for a selector leaf in Sans or Serif, or null.
 *  @param {string} key @param {string} style @returns {string | null} */
export function notoVariantSequence(key, style) {
  if (style !== 'sans' && style !== 'serif') return null
  return Object.hasOwn(NOTO_VARIANT_SEQUENCES, key) ? NOTO_VARIANT_SEQUENCES[key] : null
}
