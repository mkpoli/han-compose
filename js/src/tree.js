// @ts-check
// The engine's own text layer: a description read, written and measured,
// where a description stops inside longer text (an input method's marked text, ⿰亻哥と), and the loose
// marks that may trail one. It reads the same notation the composer is given: zi.tools stroke chains,
// Emoji and jamo runs as one part, an operator's modifier, a slot (⬚, or ＋ as older drafts write it).
import properties from '../data/unicode/properties.json' with { type: 'json' }
import { gaModifierAt, isGAModifier, parseContactModifier } from './ga-contact.js'
export { gaModifierAt, isGAModifier, parseContactModifier }

/** A component: its text, with any variation selector. @typedef {string} Component */
/** @typedef {{ op: string, parts: Part[], note?: string, ga?: string, marks?: string }} Node */
/** @typedef {Component | Node | null} Part A part; null is a slot still to fill. */

/** The operators, by how many operands they take. */
const OPERATORS = new Map([
  ['⿰', 2], ['⿱', 2], ['⿲', 3], ['⿳', 3], ['⿴', 2], ['⿵', 2], ['⿶', 2], ['⿷', 2], ['⿸', 2], ['⿹', 2],
  ['⿺', 2], ['⿻', 2], ['⿼', 2], ['⿽', 2], ['⿾', 1], ['⿿', 1], ['㇯', 2], ['〾', 1],
])
/** A slot still to fill (U+2B1A DOTTED SQUARE), and ＋ as older drafts and links write it. */
export const EMPTY = '⬚'
export const EMPTY_MARKS = [EMPTY, '＋']
/** The operators that take a modifier after them: an overlay's matrix, an enclosure's index, a turn's angle. */
const MODIFIABLE = new Set(['⿻', '⿴', '⿵', '⿶', '⿷', '⿼', '㇯', '⿿'])
/** Whether an operator takes a modifier written after it. @param {string} op */
export const takesModifier = op => MODIFIABLE.has(op)
const MODIFIER = /^[0-9:,._xabcdlr|-]+$/u
/** The angle after ⿿ in whole degrees (`⿿[90]足`), at most a full turn. Source: 鹏鹏喵, 对于⿿这一IDS的补充,
 *  V1.0.2, 2024-07-02, slides 2 to 5; V1.0.1 writes `[45d]` where V1.0.2 has `[±45]`. */
const ANGLE = /^[-±]?(?:360|3[0-5][0-9]|[12]?[0-9]{1,2})d?$/u
/** Whether `text` may stand in brackets after `op`. @param {string} op @param {string} text */
const isModifier = (op, text) => (op === '㇯' && (text === '首' || text === '末')) || (op === '⿿' ? ANGLE : MODIFIER).test(text)
/** How far ⿿ with the modifier `note` turns its part, in degrees clockwise from 0 to 359: the slides draw
 *  `[90]` clockwise and `[-90]` the other way. Without a modifier, and with `[±180]`, it is a half turn;
 *  `±` leaves the way open, and is read clockwise. @param {string | undefined} note */
export function turnAngle(note) {
  if (!note) return 180
  return ((Number(note.replace(/[±d]/gu, '')) % 360) + 360) % 360
}

/** The letters the New Korean Orthography added, at the proposed allocations. */
const NEW_KOREAN = /[\u{A97D}-\u{A97F}\u{D7C7}\u{D7FC}-\u{D7FE}]/u
/** The Shuishu characters, at the tentative allocations of the proposed block. */
export const SHUISHU = /[\u{1B300}-\u{1B4E5}\u{1B500}-\u{1B52E}]/u
/** Whether `text` holds a Shuishu character. @param {string | null | undefined} text */
export const isShuishu = text => SHUISHU.test(text ?? '')

/** The Jurchen characters of Unicode 18.0, U+18E00..U+19191, and its 51 radicals, U+191A0..U+191D2. */
export const JURCHEN = /[\u{18E00}-\u{19191}\u{191A0}-\u{191D2}]/u
/** Whether `text` holds a Jurchen character or radical. @param {string | null | undefined} text */
export const isJurchen = text => JURCHEN.test(text ?? '')
/** A Jurchen character with one of the selectors its variant sequences use. */
export const JURCHEN_VARIANT = /^[\u{18E00}-\u{19191}][\uFE00-\uFE04]$/u
/** Whether `text` holds one of the New Korean letters. @param {string | null | undefined} text */
export const isNewKorean = text => NEW_KOREAN.test(text ?? '')

const MARK_RANGES = properties.marks
const LETTER_RANGES = properties.letters
const GRAPHIC_RANGES = properties.graphic

/**
 * The character a zi.tools stroke chain names, by its contents (without `#(` and `)`): the strokes in
 * writing order, joined. Only the chains the grammar gives a character are read as one; any other is
 * a shape the composer cannot draw yet. Source: NightFurySL2001, （白式）IDS 延展语法导论,
 * <https://nightfurySl2001.github.io/bai-ids/>, §5.3.
 * @type {Readonly<Record<string, string>>}
 */
export const STROKE_CHAINS = {
  H: '一', S: '丨', P: '丿', N: '乀', D: '丶', T: '㇀', SZ: '㇘',
  Qa: '◝', Qb: '◞', Qc: '◟', Qd: '◜',
  HNg: '⺄', Wg: '㇁', Ng: '㇂', SHw: '㇄', HSH: '㇅', HP: '㇇', HSHwg: '㇈', SHSg: '㇉',
  HST: '㇊', HSHP: '㇋', HPWg: '㇌', HSHw: '㇍', HSHS: '㇎', HN: '乁', J: '㇝', Pg: '㇢',
  HPHwg: '乙', SHwg: '乚', Hg: '乛', Sg: '亅', SH: '𠃊', PH: '𠃋', HSg: '𠃌', HS: '𠃍',
  SHS: '𠃑', ST: '𠄌', HSHSg: '𠄎', '◟◜◝◞z': '〇',
  '丿丿': '𠂆', '-一𠃊': '匚', '-𠃊㇈': '𠤬', '-𠃊㇎z': '𱍫', '𠃍-一㇉': '弓', '𠃍-一乚': '己',
  '一-𠃍乚': '巳', '-丨𠃍-一z': '口', '-乀x1㇇': '又',
}
/**
 * The character the stroke chain starting at `chars[at]` names and where it ends, or null where none
 * starts there or it names none.
 * @param {string[]} chars @param {number} at @returns {{ char: string, end: number } | null}
 */
export function strokeChain(chars, at) {
  if (chars[at] !== '#' || chars[at + 1] !== '(') return null
  const close = chars.indexOf(')', at + 2)
  if (close < 0 || close - at > 40) return null
  const char = STROKE_CHAINS[chars.slice(at + 2, close).join('')]
  return char === undefined ? null : { char, end: close + 1 }
}

/** The longest custom component, in code points. */
const CUSTOM_LONGEST = 128
/** @type {ReadonlyArray<readonly ['numbered' | 'entity' | 'chain', string, string, RegExp]>} */
const CUSTOM_FORMS = [
  ['numbered', '{', '}', /^[0-9]{1,4}$/],
  ['entity', '&', ';', /^[A-Za-z][A-Za-z0-9+_-]*$/],
  ['chain', '#(', ')', /^[^\s()[\]{}#&;]+$/u],
]
/**
 * The component no code point names that starts at `chars[at]`, in its source's spelling, and where
 * it ends: a numbered component of BabelStone IDS (`{53}`, IDS.TXT note 6), an entity reference of
 * CHISE IDS (`&CDP-8BD0;`) or a zi.tools stroke chain (`#(-𠃌㇉)`, 白式 IDS §5). Null where none
 * starts there. Each is one component of a description; a chain the grammar gives a character is
 * read as that character first (`strokeChain`).
 * @param {string[]} chars @param {number} [at]
 * @returns {{ text: string, kind: 'numbered' | 'entity' | 'chain', end: number } | null}
 */
export function customAt(chars, at = 0) {
  for (const [kind, open, close, inside] of CUSTOM_FORMS) {
    if (chars[at] !== open[0] || (open.length > 1 && chars[at + 1] !== open[1])) continue
    const start = at + open.length
    const end = chars.indexOf(close, start)
    if (end < 0 || end - at > CUSTOM_LONGEST) return null
    const body = chars.slice(start, end).join('')
    return inside.test(body) ? { text: open + body + close, kind, end: end + 1 } : null
  }
  return null
}
/** Custom/numbered components that have since been encoded in Unicode and are forcibly converted
 *  to their canonical Unicode code points on parse ({35} / &X-00035; -> 𲋄 U+322C4, CJK Ext. H). */
export const ENCODED_CUSTOM_COMPONENTS = new Map([
  ['{35}', '𲋄'],
  ['&X-00035;', '𲋄'],
  ['\u{F0023}', '𲋄'],
  ['\u{F2C3}', '𲋄'],
])
/** Whether a component is one no code point names. @param {string | null | undefined} component */
export const isCustom = component => { const chars = [...(component ?? '')]; return customAt(chars)?.end === chars.length }

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })
const EMOJI_START = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*])/u
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u
/** The Emoji sequence a text starts with, or ''. @param {string} text */
export function emojiPrefix(text) {
  if (!EMOJI_START.test(text)) return ''
  const segment = segmenter.segment(text)[Symbol.iterator]().next().value?.segment ?? ''
  return EMOJI.test(segment) ? segment : ''
}
/** Whether a part is an Emoji rather than a component: a sequence of one, or one pictograph. @param {string} part */
export const isEmojiPart = part => emojiPrefix(part) === part && ([...part].length > 1 || /\p{Emoji_Presentation}/u.test(part))
/**
 * The Emoji wrapped in `#(...)` starting at `chars[at]` and where it ends, or null where none
 * starts there. A multi-code-point Emoji such as `#(🤷‍♀️)` is sometimes grouped like a chain.
 * @param {string[]} chars @param {number} at @returns {{ char: string, end: number } | null}
 */
export function emojiChain(chars, at) {
  if (chars[at] !== '#' || chars[at + 1] !== '(') return null
  const limit = Math.min(chars.length, at + CUSTOM_LONGEST + 1)
  let close = -1
  for (let i = at + 2; i < limit; i++) {
    if (chars[i] === ')') { close = i; break }
  }
  if (close < 0) return null
  const body = chars.slice(at + 2, close).join('')
  return isEmojiPart(body) ? { char: body, end: close + 1 } : null
}

/** The class of a conjoining jamo, or null for anything else. @param {string | undefined} char */
const jamoClass = char => {
  const cp = char?.codePointAt(0)
  if (cp === undefined || cp === 0x115f || cp === 0x1160) return null
  if ((cp >= 0x1100 && cp <= 0x115e) || (cp >= 0xa960 && cp <= 0xa97c)) return 'L'
  if ((cp >= 0x1161 && cp <= 0x11a7) || (cp >= 0xd7b0 && cp <= 0xd7c6)) return 'V'
  if ((cp >= 0x11a8 && cp <= 0x11ff) || (cp >= 0xd7cb && cp <= 0xd7fb)) return 'T'
  return null
}
/** A jamo run that composes to a syllable, as the one component a field shows: initials, medials, finals.
 *  @param {string[]} chars @param {number} at @returns {{ text: string, end: number } | null} */
export function hangulClusterAt(chars, at) {
  if (jamoClass(chars[at]) !== 'L') return null
  let end = at
  while (jamoClass(chars[end]) === 'L') end++
  if (jamoClass(chars[end]) !== 'V') return null
  while (jamoClass(chars[end]) === 'V') end++
  while (jamoClass(chars[end]) === 'T') end++
  return { text: chars.slice(at, end).join(''), end }
}

/**
 * Whether `char`'s code point lies in one of the sorted `[first, last]` ranges.
 * @param {number[][]} ranges @param {string} char
 */
function inRanges(ranges, char) {
  const point = char.codePointAt(0)
  if (point === undefined) return false
  let lo = 0, hi = ranges.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, [first, last] = ranges[mid]
    if (point < first) hi = mid - 1
    else if (point > last) lo = mid + 1
    else return true
  }
  return false
}

/** How many operands an operator takes; 0 for anything else. @param {string | undefined} char */
export const arity = char => (char === undefined ? 0 : OPERATORS.get(char) ?? 0)

/** Whether `char` is a variation selector. @param {string | undefined} char */
export const isSelector = char => char !== undefined && /^(?:[\uFE00-\uFE0F]|[\u{E0100}-\u{E01EF}])$/u.test(char)

/** Whether `part` is a node. @param {Part | undefined} part @returns {part is Node} */
export const isNode = part => part !== null && typeof part === 'object'

/** Whether `node` is an empty slot, `⬚` or numbered (`⬚0`). @param {unknown} node */
export const isEmpty = node => node === null || typeof node === 'string' && node[0] === EMPTY

/** Whether `char` is a blank space operand: ASCII space (`U+0020`) or ideographic space (`U+3000`).
 *  @param {string | undefined | null} char */
export const isSpace = char => char === ' ' || char === '\u3000'

/** Whether `char` may stand as a component: a graphic character (or one at a bundled allocation the
 *  engine draws: Small Seal, the New Korean letters, Shuishu) that is no operator and no slot.
 *  @param {string | undefined | null} char */
export function isComponent(char) {
  const first = char && String.fromCodePoint(/** @type {number} */ (char.codePointAt(0)))
  return Boolean(first && (inRanges(GRAPHIC_RANGES, first) || /^[\u{3D000}-\u{3FC3F}]$/u.test(first) || NEW_KOREAN.test(first) || SHUISHU.test(first))
    && !OPERATORS.has(first) && !EMPTY_MARKS.includes(first))
}

/** Whether `char` is an alphabetic or syllabic letter, or a decimal digit. @param {string | undefined | null} char */
export function isLetter(char) {
  const first = char && String.fromCodePoint(/** @type {number} */ (char.codePointAt(0)))
  return Boolean(first && isComponent(first) && (inRanges(LETTER_RANGES, first) || NEW_KOREAN.test(first)))
}

/** Whether `char` may trail a description as a loose mark: a combining mark, a modifier letter, an
 *  accent or tone-letter symbol, a superscript or subscript digit. @param {string | undefined} char */
export const isMark = char => char !== undefined && inRanges(MARK_RANGES, char)

/** A Middle Korean tone mark, U+302E or U+302F. Unlike the other loose marks it names the tone of the
 *  syllable it follows, and stays on it inside a longer description. @param {string | undefined} char */
export const isToneMark = char => char === '\u302E' || char === '\u302F'

/** Where the tone marks running from `at` end. @param {string[]} chars @param {number} at @returns {number} */
export function toneMarksAt(chars, at) {
  let end = at
  while (isToneMark(chars[end])) end++
  return end
}

/** The tone marks ending `marks`, apart from what comes before them.
 *  @param {string} marks @returns {{ rest: string, tones: string }} */
export function splitToneMarks(marks) {
  const chars = [...marks]
  let at = chars.length
  while (at > 0 && isToneMark(chars[at - 1])) at--
  return { rest: chars.slice(0, at).join(''), tones: chars.slice(at).join('') }
}

/** The tone marks a part's components hold, in reading order. @param {Part} part @returns {string} */
export const tonesOf = part => {
  if (isNode(part)) return part.parts.map(tonesOf).join('')
  return part === null ? '' : [...splitText(part).marks].filter(isToneMark).join('')
}

/** Whether `text` is one or more loose marks and nothing else. @param {string | null | undefined} text */
export const isMarks = text => { const chars = [...(text ?? '')]; return chars.length > 0 && chars.every(isMark) }

/** The modifier at `chars[at]`, after its operator, or '' where none starts there. @param {string[]} chars @param {number} at */
export function modifierAt(chars, at) {
  if (chars[at] !== '[') return ''
  const end = chars.indexOf(']', at + 1)
  if (end < 0 || end - at > 65) return ''
  const text = chars.slice(at + 1, end).join('')
  return isModifier(chars[at - 1], text) ? text : ''
}

/**
 * A description as a tree. An operator missing an operand, and a slot written `⬚` or `＋`, read as
 * null, so a draft is read like a whole description. Loose marks after the last part go on the
 * root: a node's `marks`, or a component's text. Throws a `SyntaxError` naming what is
 * wrong: a part that is no component, or text that does not hold exactly one description.
 * @param {string} sequence
 * @returns {Part}
 */
export function parseDescription(sequence) {
  // Braces, & and # are graphic characters too: where a text does not read whole with a custom
  // component, its characters are read one by one (⿳{1} as {, 1 and }).
  const literal = () => { try { const read = readDescription(sequence, false); return read.short ? null : read.tree } catch { return null } }
  try {
    const read = readDescription(sequence, true)
    return read.short && /[{&#]/.test(sequence) ? literal() ?? read.tree : read.tree
  } catch (error) {
    const tree = /[{&#]/.test(sequence) ? literal() : null
    if (tree === null) throw error
    return tree
  }
}

/** A description read, and whether the text ended before its operators had their parts.
 * @param {string} sequence @param {boolean} customs @returns {{ tree: Part, short: boolean }} */
function readDescription(sequence, customs) {
  const chars = [...sequence]
  let at = 0, short = false
  /** @returns {Part} */
  const read = () => {
    const emoji = EMOJI_START.test(chars[at] ?? '') ? emojiPrefix(chars.slice(at).join('')) : ''
    const char = emoji || chars[at]
    at += emoji ? [...emoji].length : 1
    if (char === undefined) { short = true; return null }
    // A stroke chain that names a character, or a wrapped Emoji, stands for what it names.
    if (char === '#' && !emoji) {
      const chain = strokeChain(chars, at - 1)
      if (chain) {
        at = chain.end
        const written = isSelector(chars[at]) ? chain.char + chars[at++] : chain.char
        const end = toneMarksAt(chars, at)
        const tones = chars.slice(at, end).join('')
        at = end
        return written + tones
      }
      const wrapped = emojiChain(chars, at - 1)
      if (wrapped) {
        at = wrapped.end
        const end = toneMarksAt(chars, at)
        const tones = chars.slice(at, end).join('')
        at = end
        return wrapped.char + tones
      }
    }
    // A component no code point names is one part, written as its source writes it.
    const custom = emoji || !customs ? null : customAt(chars, at - 1)
    if (custom) { at = custom.end; return custom.text }
    const n = arity(char)
    if (!n) {
      if (EMPTY_MARKS.includes(char)) return null
      if (isSpace(char)) return char
      // An Emoji sequence may hold zero-width joiners; other invisible characters are not components.
      if (!emoji && /[\p{Cc}\p{Cf}\p{Z}]/u.test(char)) throw new SyntaxError(`${JSON.stringify(char)} is not a component.`)
      if (!isComponent(char)) throw new SyntaxError(`${JSON.stringify(char)} is not a component.`)
      const cluster = hangulClusterAt(chars, at - 1)
      if (cluster) at = cluster.end
      const base = cluster ? cluster.text : !emoji && isSelector(chars[at]) ? char + chars[at++] : char
      // A tone mark belongs to the syllable it follows, not to the whole description.
      const end = toneMarksAt(chars, at)
      const tones = chars.slice(at, end).join('')
      at = end
      return base + tones
    }
    const note = MODIFIABLE.has(char) ? modifierAt(chars, at) : ''
    if (note) at += [...note].length + 2
    const ga = gaModifierAt(chars, at)
    if (ga) at += [...ga].length + 3
    const parts = Array.from({ length: n }, read)
    return { op: char, parts, ...(note ? { note } : {}), ...(ga ? { ga } : {}) }
  }
  let tree = read()
  // Loose marks trail the whole description; where a mark fills an operand, it is that operand.
  if (at < chars.length && isMark(chars[at])) {
    let marks = ''
    while (at < chars.length && isMark(chars[at])) marks += chars[at++]
    tree = withMarks(tree, marks)
  }
  if (at < chars.length) throw new SyntaxError(`More follows one description in ${sequence}.`)
  return { tree, short }
}

/**
 * An operator with its modifier written after it.
 * @param {Node} node
 */
const operatorText = node => node.op
  + (node.note && isModifier(node.op, node.note) ? `[${node.note}]` : '')
  + (node.ga && isGAModifier(node.ga) ? `[@${node.ga}]` : '')

/** A tree written back as a description, an empty slot as ⬚. @param {Part} tree @returns {string} */
export const writeDescription = tree => isEmpty(tree) ? EMPTY : isNode(tree) ? operatorText(tree) + tree.parts.map(writeDescription).join('') + (tree.marks ?? '') : tree ?? EMPTY

/**
 * Where the description starting at `chars[at]` ends: the index just past it, or -1 where none starts
 * there. Text may run on past it (⿰亻哥 in `⿰亻哥と`, the marked text of an input method). A component
 * takes its variation selector; a stroke chain takes its own and the selector after it.
 * @param {string[]} chars
 * @param {number} [at]
 * @returns {number}
 */
export function descriptionEnd(chars, at = 0) {
  const end = endOf(chars, at, true)
  return end < 0 ? endOf(chars, at, false) : end
}

/** @param {string[]} chars @param {number} at @param {boolean} customs @returns {number} */
function endOf(chars, at, customs) {
  const char = chars[at]
  if (char === undefined) return -1
  const chain = strokeChain(chars, at)
  // A stroke chain stands for the character it names, and takes a variation selector like one.
  if (chain) return toneMarksAt(chars, isSelector(chars[chain.end]) ? chain.end + 1 : chain.end)
  const wrapped = emojiChain(chars, at)
  if (wrapped) return toneMarksAt(chars, wrapped.end)
  const custom = customs ? customAt(chars, at) : null
  if (custom) return custom.end
  const n = arity(char)
  if (!n) {
    const emoji = EMOJI_START.test(char) ? emojiPrefix(chars.slice(at).join('')) : ''
    if (emoji) return toneMarksAt(chars, at + [...emoji].length)
    if (isSpace(char)) return at + 1
    if (!isComponent(char) && !EMPTY_MARKS.includes(char)) return -1
    const cluster = hangulClusterAt(chars, at)
    if (cluster) return toneMarksAt(chars, cluster.end)
    // A slot takes no tone: a mark after it is the next operand, as it parses.
    if (EMPTY_MARKS.includes(char)) return isSelector(chars[at + 1]) ? at + 2 : at + 1
    return toneMarksAt(chars, isSelector(chars[at + 1]) ? at + 2 : at + 1)
  }
  let end = at + 1
  const note = MODIFIABLE.has(char) ? modifierAt(chars, end) : ''
  if (note) end += [...note].length + 2
  const ga = gaModifierAt(chars, end)
  if (ga) end += [...ga].length + 3
  for (let k = 0; k < n && end >= 0; k++) end = endOf(chars, end, customs)
  return end
}

/**
 * The description a text holds, and the loose marks that trail it: `{ base, marks }`. `base` is the
 * text when no description is found. A mark is kept only on the last part of the description; text
 * after that part is not a description's.
 * @param {string} text
 * @returns {{ base: string, marks: string }}
 */
export function splitDescription(text) {
  // Most descriptions end on a component: without a mark at the end there is nothing to read.
  const chars = [...text ?? '']
  if (!isMark(chars[chars.length - 1])) return { base: text ?? '', marks: '' }
  let tree
  try { tree = parseDescription(text ?? '') } catch { return { base: text ?? '', marks: '' } }
  // A slot alone holds no marks of its own, so they stay beside it.
  if (tree === null) return { base: chars[0] ?? '', marks: chars.slice(1).join('') }
  const marks = marksOf(tree)
  return marks ? { base: writeDescription(withoutMarks(tree)), marks } : { base: text ?? '', marks: '' }
}

/**
 * `tree` with `marks` trailing it: a component keeps them in its text, a node in `marks`.
 * @param {Part} tree @param {string} marks @returns {Part}
 */
export function withMarks(tree, marks) {
  if (!marks || tree === null) return tree
  if (typeof tree === 'string') return tree + marks
  return { ...tree, marks: (tree.marks ?? '') + marks }
}

/** A part or a component split at its first character: the base and the loose marks after it.
 *  @param {Part} part @returns {{ base: Part, marks: string }} */
export function splitMarks(part) {
  if (!isNode(part)) return { base: part ?? null, marks: '' }
  const node = { op: part.op, parts: part.parts, ...(part.note ? { note: part.note } : {}), ...(part.ga ? { ga: part.ga } : {}) }
  return { base: node, marks: part.marks ?? '' }
}

/** The loose marks a component or a tree carries (`木ˊ`, or a node's `marks`). @param {Part | string} part */
export const marksOf = part => typeof part === 'string' ? splitText(part).marks : splitMarks(part).marks

/** A component's text split at its first character, with any variation selector: the base and the
 *  loose marks after it. A component that is itself a mark keeps it as its base. @param {string} text */
function splitText(text) {
  const chars = [...text]
  if (chars.length === 1) return { base: text, marks: '' }
  // An Emoji sequence, a conjoining jamo run or a component no code point names is one component,
  // not its first character and marks.
  const emoji = EMOJI_START.test(chars[0]) ? emojiPrefix(text) : ''
  let at = customAt(chars)?.end ?? (emoji ? [...emoji].length : hangulClusterAt(chars, 0)?.end ?? 1)
  if (isSelector(chars[at])) at++
  // What follows and is no mark stays with the component.
  while (at < chars.length && !isMark(chars[at])) at++
  return { base: chars.slice(0, at).join(''), marks: chars.slice(at).join('') }
}

/** `part` without its loose marks. @param {Part | string} part */
export const withoutMarks = part => typeof part === 'string' ? splitText(part).base : splitMarks(part).base

/**
 * `tree` with every loose mark hoisted to its root, in reading order, and none left inside: the text
 * of a description carries marks only at its end. A tone mark stays on its syllable.
 * @param {Part} tree @returns {Part}
 */
export function normalizeMarks(tree) {
  /** @type {string[]} */
  const found = []
  /** @param {Part} part @returns {Part} */
  const strip = part => {
    if (part === null) return null
    if (typeof part === 'string') {
      const { base, marks } = splitText(part)
      // A tone mark stays on its syllable; any other mark hoists to the whole description.
      const chars = [...marks], tones = chars.filter(isToneMark).join(''), rest = chars.filter(ch => !isToneMark(ch)).join('')
      if (!rest) return part
      found.push(rest)
      return base + tones
    }
    const parts = part.parts.map(strip)
    if (part.marks) found.push(part.marks)
    return { op: part.op, parts, ...(part.note ? { note: part.note } : {}), ...(part.ga ? { ga: part.ga } : {}) }
  }
  const base = strip(tree)
  return found.length ? withMarks(base, found.join('')) : tree
}

/**
 * `tree` with the part at `path` (a list of operand indices) replaced by `part`.
 * @param {Part} tree @param {number[]} path @param {Part} part @returns {Part}
 */
export function replaceAt(tree, path, part) {
  if (!path.length) return part
  if (!isNode(tree)) return tree
  const [head, ...rest] = path
  return { ...tree, parts: tree.parts.map((child, i) => i === head ? replaceAt(child, rest, part) : child) }
}

/**
 * The leaves of a tree in reading order, with their paths: a node's operands, every level down.
 * @param {Part} tree
 * @param {number[]} [path]
 * @returns {{ path: number[], leaf: Part }[]}
 */
export function leaves(tree, path = []) {
  return isNode(tree) ? tree.parts.flatMap((part, i) => leaves(part, [...path, i])) : [{ path, leaf: tree }]
}
