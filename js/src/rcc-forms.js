import { twentyDonors, twentyParts } from './twenty-host.js'
import { goldDonors, goldParts } from './rcc-gold.js'
import { rccChainContextParts, rccChainDonors } from './rcc-chain-contexts.js'
import { numeralDonors, numeralParts } from './rcc-numerals.js'
import { overlayContextDonors, overlayContextParts } from './rcc-overlays.js'
import { k5Donors, k5Parts } from './k5h00030.js'
import { angContextDonors, angContextParts } from './guide-chain-cuts.js'
import { hostContextDonors, hostContextParts } from './host-chain.js'
import { leContextDonors, leContextParts } from './le-context.js'
import { shiContextDonors, shiContextParts } from './shi-context.js'
import { boatVerticalDonors, boatVerticalParts } from './boat-vertical.js'
import { mapped, union } from './geometry.js'

/** @param {string} key @param {string} style */
export const rccDonors = (key, style) => [
  ...twentyDonors(key, style), ...hostContextDonors(key, style), ...angContextDonors(key), ...leContextDonors(key), ...shiContextDonors(key),
  ...boatVerticalDonors(key),
  ...rccChainDonors(key, style),
  ...numeralDonors(key, style), ...overlayContextDonors(key, style), ...k5Donors(key), ...goldDonors(key, style),
]

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region @returns {any[] | null} */
export function rccParts(composer, key, region) {
  /** @type {any[] | null} */
  const parts = twentyParts(composer, key, region) ?? hostContextParts(composer, key, region) ?? angContextParts(composer, key, region) ?? leContextParts(composer, key, region) ??
    shiContextParts(composer, key, region) ?? boatVerticalParts(composer, key, region) ?? rccChainContextParts(composer, key, region) ?? numeralParts(composer, key, region) ??
    overlayContextParts(composer, key, region) ?? k5Parts(composer, key, region) ?? goldParts(composer, key, region)
  if (parts && composer.separate && parts.every(p => Number.isInteger(p.rccLeaf))) {
    // Equal spellings can occur several times in one IDS. Each occurrence
    // owns its own group, including contours emitted in paint order.
    const group = { key }
    for (const part of parts) part.rccGroup = group
  }
  return parts
}

/** Split registered native hosts after their final placement and weight are known.
 * @param {any[]} parts */
export function editableRccParts(parts) {
  if (!parts.some(p => p.leafParts)) return parts
  return parts.flatMap(p => {
    if (!p.leafParts) return [p]
    const { leafParts, rccLeafCount: _groupSize, ...finished } = p
    const hostPlacement = { source: p.source, target: p.target }
    return leafParts(p.part).map((/** @type {any[]} */ [part, origin], /** @type {number} */ index) => ({
      ...finished, part, origin, hostPlacement, source: part.box, target: mapped(part.box, p.source, p.target),
      rccLeaf: p.rccLeaf + index, leaf: p.leaf === undefined ? undefined : p.leaf + index,
    }))
  })
}

/** Combine all contours belonging to one source operand for its editor box.
 * @param {any[]} parts @param {number} count */
export function rccLeafBoxes(parts, count) {
  if (!parts[0]?.rccGroup) return null
  parts = editableRccParts(parts)
  const boxes = []
  for (let i = 0; i < count; i++) {
    const group = parts.filter(p => p.rccLeaf === i)
    if (!group.length) return null
    boxes.push(union(group.map(p => p.target)))
  }
  return boxes
}

/** Carry record-local operand numbers into the original IDS. Ordinary pieces
 * between two known groups can also be numbered when they match one for one.
 * @param {any} tree @param {any[]} parts @param {(node: any) => string} keyOf
 * @param {(node: any) => string[]} leafTexts */
export function numberRccLeaves(tree, parts, keyOf, leafTexts) {
  if (!parts.some(p => p.rccGroup)) return
  const groups = [...new Set(parts.map(p => p.rccGroup).filter(Boolean))]
  let groupIndex = 0, leafIndex = 0, partIndex = 0, firstPlainLeaf = 0
  const assignPlain = (/** @type {number} */ endLeaf) => {
    const first = partIndex
    while (partIndex < parts.length && !parts[partIndex].rccGroup) partIndex++
    // What a subtraction leaves is one piece for all of its leaves.
    const plain = parts.slice(first, partIndex), span = (/** @type {any} */ part) => part.sameLeaf ? 0 : part.leafSpan ?? 1
    // Owners already told, as of a grid drawn out of order, stand.
    if (plain.some(part => part.sameLeaf) && plain.every(part => part.leaf !== undefined)) return
    if (plain.reduce((sum, part) => sum + span(part), 0) === endLeaf - firstPlainLeaf) {
      // A further piece belongs with the piece before it, whatever that one spans.
      let leaf = firstPlainLeaf, last = parts[first - 1]?.leaf ?? leaf
      for (const part of plain) { if (!part.sameLeaf) last = leaf; part.leaf = last; leaf += span(part) }
    }
  }
  const visit = (/** @type {any} */ node) => {
    if (!Array.isArray(node)) { leafIndex++; return }
    const group = groups[groupIndex]
    if (group && keyOf(node) === group.key) {
      assignPlain(leafIndex)
      const count = leafTexts(node).length
      while (parts[partIndex]?.rccGroup === group) {
        const part = parts[partIndex++]
        if (part.rccLeaf >= 0 && part.rccLeaf < count) part.leaf = leafIndex + part.rccLeaf
      }
      leafIndex += count
      firstPlainLeaf = leafIndex
      groupIndex++
    } else node.slice(1).forEach(visit)
  }
  visit(tree)
  assignPlain(leafIndex)
}
