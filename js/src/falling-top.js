// @ts-check
// The falling stroke at the head of a stack (⿳丿車一, ⿱丿木). A face draws it there short and nearly
// flat, as in 重 and 禾, where its glyph of 丿 is the long stroke that stands alone.

import { drawnBox, groupRings, mapped, targetFor, union } from './geometry.js'

/** The stroke of `stroke-donor-cuts.json` cut at the head of 采. */
export const FALLING_TOP = '㇒T'
const FALLS = new Set(['丿', '㇒'])
/** The falling strokes to the right, which 丿 meets in 氏 and 辰. */
const SWEEPS = new Set(['乀', '乁'])
/** The stroke's share of the width of what it covers and the most of the stack's height it takes, and
 *  the shares between which one cut from another character is too steep (Regular's from 瑶); how
 *  far up the stroke, in its own heights, the part under it starts: an upright runs into it, another
 *  narrow head stands in the lee of its tip, and a bar keeps clear of the tip. */
const FALL = { width: 0.74, height: 0.17, tall: [0.2, 0.36], upright: 0.5, head: 0.15, bar: -0.12 }
/** How far up a part, as shares of its height, its foot is read, and the widest its ink may be there
 *  for it to be one upright. */
const FOOT = { at: [0.02, 0.07], width: 0.2 }

/** @param {any} node @returns {boolean} */
const holdsChain = node => Array.isArray(node) ? node.some(holdsChain) : typeof node === 'string' && node.includes('#(')

/** The stack `node` with the stroke at its head named ㇒, as the faces' cuts of it are, or null where
 *  no falling stroke heads it. Strokes on their own (彡, 乂) keep their description, and so does a stack
 *  over a stroke chain: 烏 and 島 are recorded in full, their 丿 the short tick on a bird's head.
 *  @param {any} node @param {(node: any) => boolean} isStroke @returns {any[] | null} */
export function fallingTop(node, isStroke) {
  if (!Array.isArray(node) || /** @type {any} */ (node).note || !['⿱', '⿳'].includes(node[0]) || !FALLS.has(node[1])) return null
  const covered = node.slice(2)
  /** @param {any} child @returns {boolean} */
  const bare = child => Array.isArray(child) ? '⿱⿳'.includes(child[0]) && child.slice(1).every(bare) : SWEEPS.has(child) || isStroke(child)
  if (covered.every(bare) || covered.some(holdsChain)) return null
  return [node[0], '㇒', ...covered]
}

/** The least and greatest coordinate along the other axis of the ink of `parts` at `value` on `axis`.
 *  @param {any[]} parts @param {0 | 1} axis @param {number} value @returns {[number, number] | null} */
function span(parts, axis, value) {
  let lo = Infinity, hi = -Infinity
  for (const ring of groupRings(parts)) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      const a = ring[i + axis], b = ring[j + axis]
      if ((a <= value) === (b <= value)) continue
      const at = ring[i + 1 - axis] + (value - a) / (b - a) * (ring[j + 1 - axis] - ring[i + 1 - axis])
      lo = Math.min(lo, at)
      hi = Math.max(hi, at)
    }
  }
  return lo < hi ? [lo, hi] : null
}

/** Where the one narrow run of ink that ends `parts` at the head or the foot of `box` stands, whether it
 *  is vertical and whether it is in the middle, or null where the ink there is wide.
 *  @param {any[]} parts @param {number[]} box @param {boolean} head
 *  @returns {{ x: number, vertical: boolean, central: boolean } | null} */
function upright(parts, box, head) {
  const width = box[2] - box[0], height = box[3] - box[1]
  const spans = FOOT.at.map(share => span(parts, 1, head ? box[3] - share * height : box[1] + share * height))
  if (!spans.every(s => s && s[1] - s[0] < FOOT.width * width)) return null
  const [first, second] = spans.map(s => /** @type {[number, number]} */ (s)).map(s => (s[0] + s[1]) / 2)
  return { x: first, vertical: Math.abs(first - second) < 0.02 * width, central: Math.abs(first - (box[0] + box[2]) / 2) < 0.1 * width }
}

/** @param {any[]} parts */
const boxOf = parts => union(parts.map(drawnBox))
/** @param {any[]} parts @param {number[]} from @param {number[]} to */
const move = (parts, from, to) => {
  for (const part of parts) part.target = targetFor(part, mapped(drawnBox(part), from, to))
}

/** Seats the parts of a stack headed by ㇒ in place. A stroke that came from the standing glyph,
 *  or that stands nearly as steeply over a narrow head, is redrawn from `stroke`, the face's own cut of
 *  it at a head, and the rest takes the room that leaves.
 *  Over a closing 一 the part between stands on the bar where it ends in one upright, as 車 does in 重.
 *  @param {any[]} parts @param {any[]} node @param {any} stroke @param {number} ink */
export function seatFallingTop(parts, node, stroke, ink) {
  if (parts.length < node.length - 1) return
  const [fall, ...rest] = parts
  const whole = boxOf(parts), drawn = drawnBox(fall), under = boxOf(rest), head = upright(rest, under, true)
  const share = (drawn[3] - drawn[1]) / (whole[3] - whole[1])
  // Neighbours of three are also drawn as one character (禾 for 丿木), which is no stroke to replace.
  const steep = head && node.length === 3 && fall.part.contours.length === 1 && share > FALL.tall[0] && share < FALL.tall[1]
  if (stroke && (steep || [...FALLS].some(ch => fall.origin === `glyph ${ch}`))) {
    const w = FALL.width * (under[2] - under[0]), source = stroke.box
    const h = Math.min(w * (source[3] - source[1]) / (source[2] - source[0]), FALL.height * (whole[3] - whole[1]))
    const middle = (under[0] + under[2]) / 2, foot = whole[3] - h
    Object.assign(fall, { part: stroke, source, native: ink, origin: `host ${stroke.strokeSource}` })
    fall.target = targetFor(fall, [middle - w / 2, foot, middle + w / 2, whole[3]])
    const lap = !head ? FALL.bar : head.vertical && head.central ? FALL.upright : FALL.head
    move(rest, under, [under[0], under[1], under[2], foot + lap * h])
  }
  if (node[0] !== '⿳' || node[3] !== '一') return
  const between = rest.slice(0, -1), bar = rest.slice(-1), box = boxOf(between)
  const foot = upright(between, box, false), across = foot?.vertical && span(bar, 0, foot.x)
  if (!across) return
  const floor = (across[0] + across[1]) / 2
  if (box[1] > floor) move(between, box, [box[0], floor, box[2], box[3]])
}
