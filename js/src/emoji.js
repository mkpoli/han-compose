// @ts-check
// Emoji among a description's parts. The composer draws outlines; an Emoji (👩🏽‍💻, 🏳️‍⚧️) has none,
// so it takes an empty slot in a draft of the description: the layout gives it a box like any slot,
// and a view draws the Emoji there as text. A view may also mirror it, half-turn it, cut it by ㇯ or
// lay it over another part, which is what the flags below say.
import { groupParts } from './group-parts.js'
import { emojiPrefix, isEmojiPart, isNode, parseDescription, turnAngle, writeDescription } from './tree.js'

export { emojiPrefix, isEmojiPart }

/**
 * An Emoji part of a draft: its text and the slot it stands in.
 * @typedef {object} EmojiPart
 * @property {string} text
 * @property {number} slot The slot's number, in reading order.
 * @property {number} leaf The part's leaf, in reading order.
 * @property {[boolean, boolean]} [flip] Whether it is mirrored across each axis by ⿾ and ⿿ above it.
 * @property {number} [turn] How far ⿿ with an angle turns it after that, in degrees clockwise.
 * @property {boolean} [cut] Whether ㇯ cuts it away.
 * @property {boolean} [restored] Whether a subtraction inside the cut part puts it back.
 * @property {boolean} [overlay] Whether ⿻ lays it over another part.
 */

/**
 * A draft with its Emoji parts turned into slots, and what each was: `{ sequence, emoji }`, the
 * sequence the composer draws (every Emoji a ⬚) and the Emoji in reading order, each with its slot.
 * A draft that does not read is its own sequence with no Emoji. When `keep` returns true for an
 * Emoji part, it stays as a component in `sequence` instead of becoming a slot.
 * @param {string} sequence
 * @param {{ keep?: (part: string) => boolean }} [options]
 * @returns {{ sequence: string, emoji: EmojiPart[] }}
 */
export function emojiSlots(sequence, { keep } = {}) {
  let tree
  try { tree = parseDescription(sequence) } catch { return { sequence, emoji: [] } }
  /** @type {EmojiPart[]} */
  const emoji = []
  let slot = 0, leaf = 0
  // Each operator toggles the mirrors above it; a subtraction's second operand alternates the cut,
  // and an overlay marks what follows it.
  /**
   * `part` written back with its operators' flips folded into the Emoji below it, each Emoji a slot.
   * @param {import('./tree.js').Part} part @param {boolean} x @param {boolean} y @param {number} turn @param {boolean} cut
   * @param {boolean} overlay @param {boolean} restored
   * @returns {import('./tree.js').Part}
   */
  const convert = (part, x, y, turn, cut, overlay, restored) => {
    if (!isNode(part)) {
      const index = leaf++
      if (part === null) { slot++; return null }
      if (!isEmojiPart(part) || keep?.(part)) return part
      /** @type {EmojiPart} */
      const item = { text: part, slot: slot++, leaf: index }
      if (x || y) item.flip = [x, y]
      if (turn) item.turn = turn
      if (cut) item.cut = true
      else if (restored) item.restored = true
      if (overlay) item.overlay = true
      emoji.push(item)
      return null
    }
    const angle = part.op === '⿿' ? turnAngle(part.note) : 0, half = angle === 180
    const flipX = x !== (part.op === '⿾' || half)
    const flipY = y !== half
    // Inside a mirror a turn runs the other way.
    const turns = half ? turn : (turn + (x === y ? angle : 360 - angle)) % 360
    /** @type {import('./tree.js').Part[]} */
    const parts = part.parts.map((child, index) => convert(child, flipX, flipY, turns,
      cut !== (part.op === '㇯' && index === 1), overlay || part.op === '⿻', restored || (part.op === '㇯' && index === 1)))
    return { ...part, parts }
  }
  const drawn = convert(tree, false, false, 0, false, false, false)
  return { sequence: writeDescription(drawn), emoji }
}

/**
 * A drawing as the caller asked for it: its Emoji drawn back where the slots were, each a piece of
 * its own so a view can select it, and the slots that remain the ones the caller wrote.
 * @template {{ d: string, slots?: { index: number, box: number[], leaf?: number }[], parts?: { leaf?: number, origin: string, box: number[], d: string, cut?: boolean, operandOnly?: boolean, strokes?: [number, number[]][] }[] }} D
 * @param {D} drawn
 * @param {EmojiPart[]} emoji
 * @param {{ index: number, box: number[], empty: boolean }[] | null} sketch
 */
export function withEmoji(drawn, emoji, sketch) {
  if (!emoji.length) return { drawn, sketch }
  const slots = drawn.slots ?? []
  const leaves = sketch?.map(leaf => emoji.some(item => item.leaf === leaf.index) ? { ...leaf, empty: false } : leaf) ?? null
  /** Emoji are drawn as text in their slot's box. */
  const items = emoji.flatMap(item => {
    const slot = slots[item.slot]
    if (!slot) return []
    return [{ text: item.text, box: slot.box, leaf: item.leaf, part: -1, ...(item.flip ? { flip: item.flip } : {}), ...(item.turn ? { turn: item.turn } : {}),
      ...(item.cut ? { cut: true } : item.restored ? { restored: true } : {}) }]
  })
  const pieces = drawn.parts ?? []
  const oldLeaves = sketch?.map(leaf => ({ ...leaf, empty: emoji.some(item => item.leaf === leaf.index) || leaf.empty })) ?? null
  const groups = pieces.length ? groupParts(pieces, oldLeaves ?? []) : null
  if (pieces.length && !groups && !pieces.every(piece => Number.isInteger(piece.leaf)) && items.some((_, index) => emoji[index]?.overlay)) throw new Error('Cannot determine emoji stacking order for this overlay.')
  const parts = pieces.map(piece => ({ ...piece }))
  for (const group of groups ?? []) for (const index of group.parts) parts[index] = { ...parts[index], leaf: group.index }
  // An Emoji has a part even in a drawing with no other: a document reads its geometry from them.
  // Insert each Emoji part in reading order by leaf so overlays paint back-to-front.
  const entries = parts.map((part, order) => ({ part, order, item: /** @type {(typeof items)[number] | null} */ (null) }))
  for (const item of items) entries.push({ part: { leaf: item.leaf, origin: 'emoji', box: item.box, d: '' }, order: entries.length, item })
  if (entries.every(entry => Number.isInteger(entry.part.leaf))) {
    entries.sort((a, b) => /** @type {number} */ (a.part.leaf) - /** @type {number} */ (b.part.leaf) || a.order - b.order)
  }
  const ordered = entries.map((entry, index) => {
    if (entry.item) entry.item.part = index
    return entry.part
  })
  return { drawn: { ...drawn, parts: ordered, emoji: items,
    slots: slots.filter(slot => !emoji.some(item => item.slot === slot.index)).map((slot, index) => ({ ...slot, index })) }, sketch: leaves }
}
