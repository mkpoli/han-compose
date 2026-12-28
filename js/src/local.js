// @ts-check
import { resolveYaoForm } from './yao-forms.js'
import { resolveSilkBottomForm } from './silk-forms.js'
import { resolveShiTopForm } from './shi-forms.js'
import { containsSilkBottomVariant } from './yao-surgical.js'
import { isNode, isSpace, parseDescription as parse, splitDescription, tonesOf, withoutMarks, writeDescription as write } from './tree.js'
import { isComponentForm, isAtomicForm, isGroupedForm, isNumberedReference, tianLength } from './component-forms.js'
import { u26201Choice } from './u26201-forms.js'
import { rateRenderChoice } from './rate-forms.js'
import { hasPaletteGlyph } from './palette.js'
import { hasBundledGlyph } from './bundled-coverage.js'
import { grassShape, partKey } from './variants.js'
import { chainHost } from './host-chain.js'
import { drawingChain } from './chain-corrections.js'
import { hasNewKorean } from './new-korean.js'
import { hasBundledSmallSealTemplate } from './small-seal.js'
import { hasUnicodeGlyph } from './unicode.js'
import { isPua } from './pua.js'

/** Whether every filled leaf has bundled outlines.
 *  @param {string} sequence @param {boolean} [separate] @param {boolean} [unicode] @param {string} [fontStyle] @param {boolean} [preferNativeHosts]
 *  @returns {boolean} */
export function onlyBundled(sequence, separate = false, unicode = false, fontStyle = 'sans', preferNativeHosts = false) {
  // A loose mark loads from the bundled Unicode outlines; the description before it decides the rest.
  const { base, marks } = splitDescription(sequence)
  if (marks && ![...marks].every(hasUnicodeGlyph)) return false
  let tree = null
  try { tree = parse(base) } catch { return false }
  if (tree === null) return false
  // A tone mark on a syllable loads like a loose one; the syllable decides the rest.
  if (![...tonesOf(tree)].every(hasUnicodeGlyph)) return false
  let filled = false
  /** @param {import('./tree.js').Part} part @param {boolean} [atRoot] @returns {boolean} */
  const local = (part, atRoot = true) => {
    if (part === null) return true
    const bare = isNode(part) ? part : /** @type {string} */ (withoutMarks(part))
    const node = typeof bare === 'string' ? (atRoot ? grassShape(bare) ?? bare : partKey(bare)) : bare
    // A cached component cut can coexist with a cut in the export's own font.
    const key = write(node)
    if ((key === '𦈁' || key === '幺󠄀') && preferNativeHosts) return false
    if (preferNativeHosts && atRoot && containsSilkBottomVariant(key) && !resolveSilkBottomForm(key)) return false
    if (rateRenderChoice(key) || u26201Choice(key) || resolveYaoForm(key) || resolveSilkBottomForm(key) || resolveShiTopForm(key)) { filled = true; return true }
    if (preferNativeHosts && typeof node === 'string' && key.startsWith('#(') && chainHost(drawingChain(key), fontStyle)) return false
    if (preferNativeHosts && !atRoot && tianLength(key)) return false
    // Over an export the face draws its own letters, and those it borrows are weighed by its strokes.
    if (preferNativeHosts && typeof node === 'string' && hasBundledGlyph('bopomofo', node)) return false
    if (isAtomicForm(key, fontStyle) || isNumberedReference(key, fontStyle) || (separate ? isGroupedForm : isComponentForm)(key, fontStyle)) { filled = true; return true }
    // What ㇯ leaves of a character is read from the character's description and cuts, which only
    // the export holds: its outlines alone do not draw it.
    if (isNode(node) && node.op === '㇯') return false
    if (isNode(node)) {
      const nextRoot = atRoot && (node.op === '⿾' || node.op === '⿿' || node.op === '〾')
      return node.parts.every(child => local(child, nextRoot))
    }
    filled = true
    const written = /** @type {string} */ (bare)
    return isSpace(written) || (unicode && (hasUnicodeGlyph(written) || hasUnicodeGlyph(node) || isPua(node) || node === '艹' && hasUnicodeGlyph('⺾'))) || ((unicode || fontStyle === 'sans') && (hasPaletteGlyph(written) || hasPaletteGlyph(node))) || hasBundledGlyph('tangut', node) || hasBundledGlyph('jurchen', node) || (hasBundledGlyph('bopomofo', node) && (fontStyle !== 'fangsong' || !'ㆸㆹㆺㆼㆽㆾㆿ'.includes(node))) || hasBundledGlyph('small-seal', node) || hasBundledSmallSealTemplate(node) || hasNewKorean(node) || hasBundledGlyph('shuishu', node)
  }
  return local(tree) && filled
}
