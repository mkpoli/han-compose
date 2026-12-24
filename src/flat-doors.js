// @ts-check
// 戸, the door with a flat top, in the faces that draw it in some characters and 戶 or 户 in the rest.
// `flat-doors.json` lists, per face, the characters whose own glyph draws 戸: Noto Sans CJK JP writes
// 扇 with it and 搧 with 户, so ⿰扌扇 is no 搧 there. A face without a list writes one door throughout.
import flat from './flat-doors.json' with { type: 'json' }

/** @type {Map<string, Set<string>>} */
const FLAT = new Map(Object.entries(flat).map(([style, chars]) => [style, new Set(chars)]))
/** A character as it stands: one with a variation selector is drawn as its sequence. */
const PLAIN = /&[^;]+;|.[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]|(.)/gu

/** Whether the description `key` holds a part `style` draws with 戸. @param {string} style @param {string} key */
export function holdsFlatDoor(style, key) {
  const chars = FLAT.get(style)
  if (!chars) return false
  for (const [, char] of key.matchAll(PLAIN)) if (char && chars.has(char)) return true
  return false
}

/** Whether `char`'s glyph can stand for, or lend a part to, the description `key`: one that asks for
 *  戸 takes it only from a glyph that draws 戸. @param {string} style @param {string} key @param {string} char */
export const flatDoorAgrees = (style, key, char) => !holdsFlatDoor(style, key) || /** @type {Set<string>} */ (FLAT.get(style)).has(char)
