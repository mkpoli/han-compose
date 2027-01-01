// @ts-check
// Provisional GA-IDS [@…] operator modifier parser and contact IR.
// Grammar:
//   Operator   ::= IDC BaiModifier? GAModifier?
//   GAModifier ::= "[@" Flag ("," Flag)* "]"
//   ContactFlag ::= "c" | "c0" | "ct" | "cb" | "cl" | "cr"
//                 | "c:" [01?]+
//                 | "c:" Index "-" Index

/**
 * @typedef {{ top: boolean | null, bottom: boolean | null, left: boolean | null, right: boolean | null }} ContactSides
 * @typedef {{
 *   raw: string,
 *   flags: string[],
 *   sides: ContactSides,
 *   vector: string | null,
 *   boundaries: string[],
 *   pairs: Array<[number, number]>,
 * }} ContactSpec
 */

const CONTACT_FLAG = /^(?:c0|ct|cb|cl|cr|c|c:[01?]+(?:\/[01?]+)*|c:(?:0|[1-9][0-9]*)-(?:0|[1-9][0-9]*))$/u
const GA_MODIFIER_MAX = 64

/** Whether `text` (without `[@` and `]`) is a valid GA-IDS modifier body. @param {string} text */
export function isGAModifier(text) {
  if (!text || text.length > GA_MODIFIER_MAX) return false
  const flags = text.split(',')
  return flags.length > 0 && flags.every(flag => CONTACT_FLAG.test(flag))
}

/**
 * Read a GA-IDS `[@…]` modifier starting at `chars[at]`, returning its inner body (without `[@`
 * and `]`), or `''` if none starts there.
 * @param {string[]} chars
 * @param {number} at
 * @returns {string}
 */
export function gaModifierAt(chars, at) {
  if (chars[at] !== '[' || chars[at + 1] !== '@') return ''
  const end = chars.indexOf(']', at + 2)
  if (end < 0 || end - at - 2 > GA_MODIFIER_MAX) return ''
  const body = chars.slice(at + 2, end).join('')
  return isGAModifier(body) ? body : ''
}

/**
 * Parse a GA-IDS modifier body (without `[@` and `]`) into a structured contact specification.
 * Returns `null` when `ga` is empty or has no contact flags.
 * @param {string | undefined | null} ga
 * @returns {ContactSpec | null}
 */
export function parseContactModifier(ga) {
  if (!ga || !isGAModifier(ga)) return null
  const flags = ga.split(',')
  /** @type {ContactSides} */
  const sides = { top: null, bottom: null, left: null, right: null }
  /** @type {string | null} */
  let vector = null
  /** @type {string[]} */
  let boundaries = []
  /** @type {Array<[number, number]>} */
  const pairs = []

  // First pass: closed-world base flags set unspecified sides to detached/touched.
  const hasClosedSide = flags.some(f => f === 'ct' || f === 'cb' || f === 'cl' || f === 'cr')
  if (hasClosedSide) {
    sides.top = false
    sides.bottom = false
    sides.left = false
    sides.right = false
  }
  for (const flag of flags) {
    if (flag === 'c') {
      sides.top = true
      sides.bottom = true
      sides.left = true
      sides.right = true
    } else if (flag === 'c0') {
      sides.top = false
      sides.bottom = false
      sides.left = false
      sides.right = false
    } else if (flag === 'ct') {
      sides.top = true
    } else if (flag === 'cb') {
      sides.bottom = true
    } else if (flag === 'cl') {
      sides.left = true
    } else if (flag === 'cr') {
      sides.right = true
    } else if (flag.startsWith('c:')) {
      const rest = flag.slice(2)
      const pair = /^(0|[1-9][0-9]*)-(0|[1-9][0-9]*)$/u.exec(rest)
      if (pair) {
        pairs.push([Number(pair[1]), Number(pair[2])])
      } else {
        vector = rest
        boundaries = rest.split('/')
        // A 4-element single-boundary vector on an enclosure maps clockwise: top, right, bottom, left.
        if (boundaries.length === 1 && rest.length === 4) {
          /** @param {string} ch */
          const decode = ch => (ch === '1' ? true : ch === '0' ? false : null)
          sides.top = decode(rest[0])
          sides.right = decode(rest[1])
          sides.bottom = decode(rest[2])
          sides.left = decode(rest[3])
        }
      }
    }
  }
  return { raw: ga, flags, sides, vector, boundaries, pairs }
}
