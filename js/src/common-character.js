// @ts-check
/** How common a character's block is, the basic ideographs first, then Extension A, then the later
 *  extensions: `common_rank` of the Python composer orders them the same way. */
const blockRank = (/** @type {number} */ code) => code >= 0x4E00 && code <= 0x9FFF ? 0 : code >= 0x3400 && code <= 0x4DBF ? 1 : code >= 0x20000 ? 2 : 3
/** Whether `a` comes before `b` as the character a shared sequence names: ⿸虍文 is 虔, not 𪪐.
 *  @param {string} a @param {string} b */
export function commoner(a, b) {
  const x = a.codePointAt(0) ?? 0, y = b.codePointAt(0) ?? 0
  return blockRank(x) - blockRank(y) < 0 || (blockRank(x) === blockRank(y) && x < y)
}
