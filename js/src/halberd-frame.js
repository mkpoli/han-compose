/** The frame 戊 makes round another part (⿵戊口). Standing alone, 戊 runs its long stroke and the sweep
 *  across it through the space such a part needs; round one, each face draws both nearer the edge. The
 *  frame is cut from a native character that holds a full part, and that part's box is the seat it gives.
 *
 *  Per face: the character, the digest of its outline, the contours of its frame, and as shares of the
 *  frame's box, y up, the seat and the underside of the bar over its middle. */
export const HALBERD_FRAMES = {
  sans: { char: '𢧿', digest: '83a76bbc09205476bb24194d6d95fe63e8a1a5e55ad929b1e8f1fb43f37372fd', contours: [6, 7], seat: [0.215, 0.041, 0.632, 0.731], bar: 0.777 },
  serif: { char: '𢧿', digest: '6a4ef4a43cfbc1063a18f7339b5397ef55a844485eebbec1fd71b3fcca8f10b0', contours: [0, 1], seat: [0.175, 0.015, 0.610, 0.750], bar: 0.786 },
  woodblock: { char: '戚', digest: 'ea498f535000721b5f8c70df5d6be8e32ce5583b5596f0ad276fcfa240045808', contours: [3, 4], seat: [0.140, 0.043, 0.625, 0.720], bar: 0.773 },
  // 咸 holds the smallest part of these; 威, whose parts are joined, fills this much of the same frame.
  fangsong: { char: '咸', digest: 'd0c9485248ad30b0bccdabdae446d81b61952b606cce869fbc90abecf2249eeb', contours: [0, 4], seat: [0.200, 0.060, 0.610, 0.660], bar: 0.680 },
  regular: { char: '𢧯', digest: '364dfed349964e9efee26acbd769945f56728d6d21df8f9da78d183660db169d', contours: [0, 1], seat: [0.175, 0.019, 0.599, 0.691], bar: 0.705 },
  'pen-writing': { char: '戚', digest: '21f20e0539d41deaa962d07bdf827052a6d4bfc92af386669d74fa2f209fc33c', contours: [0, 1], seat: [0.190, 0.049, 0.625, 0.688], bar: 0.714 },
}
/** The parts 戊 holds as strokes of its own: 戌, 戍 and 成 seat them where no other part goes. */
const OWN_STROKES = new Set(['一', '㇐', '丶', '㇔', '𠃌', '㇆'])

/** Whether `node` is 戊 round a part. @param {any} node @returns {boolean} */
export const holdsInHalberd = node => Array.isArray(node) && node[0] === '⿵' && !(/** @type {any} */ (node).note) && node.length === 3
  && node[1] === '戊' && !OWN_STROKES.has(node[2])

/** From this many parts on, what 戊 holds is dense. */
const DENSE = 5
/** @param {any} node @returns {number} */
const parts = node => Array.isArray(node) ? node.slice(1).reduce((n, child) => n + parts(child), 0) : 1
/** Whether `node` is so full that 戊 opens wider round it. @param {any} node */
export const isDense = node => parts(node) >= DENSE

/** How much taller than natural a part may stand, and a box, whose upright sides show it soonest; the
 *  air between two stacked parts as a share of their width; and the least air over and under the part,
 *  as a share of the height from the foot of the frame to its bar. 𢦽 and 威 leave about this much. */
const TALLER = 1.4, BOX_TALLER = 1.15, STACK_AIR = 0.12, AIR = 0.09
/** The tallest shape a box takes in any face, and how far a box alone draws in on each side once it
 *  is fitted: its upright side runs along the sweep of 戊, where the least clearance reads as a touch. */
const BOX_TALLEST = 1.25, BOX_INSET = 0.05
const BOXES = new Set('口囗日曰田目回')
/** The most height `node` takes, as a share of its width.
 *  @param {any} node @param {(leaf: string) => number[] | undefined} boxOf @returns {number} */
const tallness = (node, boxOf) => {
  if (!Array.isArray(node)) {
    if (OWN_STROKES.has(node) && node !== '一') return 0.3
    const box = boxOf(node)
    const natural = box ? (box[3] - box[1]) / (box[2] - box[0]) : 1
    return BOXES.has(node) ? Math.min(BOX_TALLER * natural, BOX_TALLEST) : TALLER * natural
  }
  const kids = node.slice(1).map(kid => tallness(kid, boxOf))
  if (node[0] === '⿱' || node[0] === '⿳') return kids.reduce((a, b) => a + b, STACK_AIR * (kids.length - 1))
  // Parts side by side are drawn narrower, so that 如 is about as tall as it is wide.
  return TALLER
}
/** The room `node` takes: a dense part the whole seat, a simple one no more height than its own shape
 *  asks for, halfway up the `opening` between the foot of the frame and its bar.
 *  @param {any} node @param {number[]} room @param {number[]} opening @param {(leaf: string) => number[] | undefined} boxOf */
export const roomFor = (node, room, [foot, bar], boxOf) => {
  if (isDense(node)) return room
  const height = Math.min(tallness(node, boxOf) * (room[2] - room[0]), (1 - 2 * AIR) * (bar - foot))
  return [room[0], (foot + bar - height) / 2, room[2], (foot + bar + height) / 2]
}
/** Whether a part of this shape cannot be stretched to the height of the seat.
 *  @param {number[]} own @param {number[]} room */
export const isFlat = (own, room) =>
  TALLER * (own[3] - own[1]) / (own[2] - own[0]) < (room[3] - room[1]) / (room[2] - room[0])
/** The widths a lone part is tried at, and how much taller it must come out at a narrower one. */
export const NARROWER = [1, 0.9, 0.8], GAINED = 1.05
/** Whether `node` is a box, which keeps its own drawing. @param {any} node */
export const isBox = node => BOXES.has(node)

/** A box alone, drawn in evenly from where it was fitted. @param {any} node @param {number[]} box */
export const insetBox = (node, box) => {
  if (!BOXES.has(node)) return box
  const x = BOX_INSET * (box[2] - box[0]), y = BOX_INSET * (box[3] - box[1])
  return [box[0] + x, box[1] + y, box[2] - x, box[3] - y]
}

/** The box under another part, with its top lowered where the two nearly meet.
 *  @param {any} node @param {number[]} room @param {number[]} upper @param {number[]} lower */
export const airedBox = (node, room, upper, lower) => {
  if (!Array.isArray(node) || node[0] !== '⿱' || !BOXES.has(node[2])) return lower
  return [lower[0], lower[1], lower[2], Math.min(lower[3], upper[1] - STACK_AIR * (room[2] - room[0]))]
}

/** How far the edge of the seat moves out for a dense part, as a share of the frame's width. */
const OPENED = 0.10

/** The frame with its opening widened, as print draws it round a dense part: the long stroke leans
 *  less, and the head and the sweep right of it close up. The left sweep keeps its place.
 *  @param {number} edge the right edge of the seat
 *  @returns {(share: number) => number} where a share of the width goes */
export const openedAcross = edge => {
  const still = 0.18
  const ease = (/** @type {number} */ t) => t * t * (3 - 2 * t)
  return share => share <= still || share >= 1 ? share
    : share + OPENED * (share < edge ? ease((share - still) / (edge - still)) : ease((1 - share) / (1 - edge)))
}
