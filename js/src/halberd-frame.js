/** The frame 戊 makes round another part (⿵戊口). Standing alone, 戊 runs its long stroke and the sweep
 *  across it through the space such a part needs; round one, each face draws both nearer the edge. The
 *  frame is cut from a native character that holds a full part, and that part's box is the seat it gives.
 *
 *  Per face: the character, the digest of its outline, the contours of its frame, and the seat as
 *  shares of the frame's box, y up. */
export const HALBERD_FRAMES = {
  sans: { char: '𢧿', digest: '83a76bbc09205476bb24194d6d95fe63e8a1a5e55ad929b1e8f1fb43f37372fd', contours: [6, 7], seat: [0.215, 0.041, 0.632, 0.731] },
  serif: { char: '𢧿', digest: '6a4ef4a43cfbc1063a18f7339b5397ef55a844485eebbec1fd71b3fcca8f10b0', contours: [0, 1], seat: [0.175, 0.015, 0.610, 0.750] },
  woodblock: { char: '戚', digest: 'ea498f535000721b5f8c70df5d6be8e32ce5583b5596f0ad276fcfa240045808', contours: [3, 4], seat: [0.140, 0.043, 0.625, 0.720] },
  // 咸 holds the smallest part of these; 威, whose parts are joined, fills this much of the same frame.
  fangsong: { char: '咸', digest: 'd0c9485248ad30b0bccdabdae446d81b61952b606cce869fbc90abecf2249eeb', contours: [0, 4], seat: [0.200, 0.060, 0.610, 0.660] },
  regular: { char: '𢧯', digest: '364dfed349964e9efee26acbd769945f56728d6d21df8f9da78d183660db169d', contours: [0, 1], seat: [0.175, 0.019, 0.599, 0.691] },
  'pen-writing': { char: '戚', digest: '21f20e0539d41deaa962d07bdf827052a6d4bfc92af386669d74fa2f209fc33c', contours: [0, 1], seat: [0.190, 0.049, 0.625, 0.688] },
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
