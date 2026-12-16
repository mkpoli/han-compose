import { contourSections, derived, drawnContours, partOf, placed, pointsBox, union } from './geometry.js'
import { hexOf } from './sha256.js'

/** @typedef {import('./stroke-donors.js').OutlinePart} Part */

// Adobe-Japan1 CID+14005 takes the blade of 召, CID+14006 only its hook.
// Match both 負 and 召 before cutting their contours. The rim of 目 shares
// an outline with ⺈, sometimes enclosing a counter that goes away with ⺈.
const kureedo = {
  rim: [[0, 0, 7], [1, 3, 4], [0, 21, 29]], counter: 1,
  blade: 0, box: [134, 517, 764, 819],
  left: [[0, 13, 21], [1, 4, 5]], hook: [[0, 24, 26], [0, 1, 9]], hookBox: [430, 585, 675, 719],
}
const kaisho = { ...kureedo, weight: [-0.08, -0.45] }
// The earlier Kaisho export has different closing deltas. VS18 uses standalone 刀 there.
const earlyKaisho = '341e84348e3d9c859146f771835458e3c8d5e100da7854fcd863c25a01a00d8d'
const cuts = new Map([
  // Zhuque Fangsong
  ['e3c5132efa53e43b13db0e1b60fc4d793bfd23c3a8352be159089cb2a3ffe778', {
    rim: [[0, 0, 6], [0, 40, 59]], counter: -1,
    blade: 0, box: [100, 441, 815, 820], weight: [0.10, 0.32],
    left: [[0, 10, 30]], hook: [[0, 15, 42]], hookBox: [530, 532, 814, 695],
  }],
  // Kureedo Full's kaisho and pen-writing exports have opposite weight deltas.
  ['4c4a7b19ef2320f5b21f90f51c804e544cd9e6141650e88eb62b87e1587e760f', kaisho],
  ['2d30064a5cd4cec539c99811a2dcfc751eafb103bb280ac4f6a65b94f27cb7ca', { ...kureedo, weight: [0.08, 0.45] }],
  // TW-Kai
  ['d9923d3e196f39051543d4ebe60069ab27926fdd0651a6fb420cb94a7a81ad62', {
    rim: [[0, 56, 128]], counter: -1,
    blade: 0, box: [244, 483, 736, 793], weight: [0.12, 0.38],
    left: [[0, 6, 39]], hook: [[0, 18, 53]], hookBox: [506, 562, 700, 703],
  }],
  // Nôm Na Tống
  ['0181cacf9bc3b1966e9ace6ce2d256c74de83b5d6ea2457509535828c361fd9b', {
    rim: [[0, 0, 8], [5, 4, 4], [0, 22, 26]], counter: 5,
    blade: 2, box: [122, 528, 852, 876], weight: [0.08, 0.18],
    left: [[0, 16, 22], [5, 0, 1]], hook: [[2, 5, 18]], hookBox: [435, 595, 761, 753],
  }],
])

/** @param {import('./compose.js').Composer} composer @param {boolean} hooked */
export function fuVariant(composer, hooked = false) {
  const native = (/** @type {string} */ ch) => {
    const record = !composer.excluded(ch) && composer.glyphRecord(ch)
    return record?.v === 1 ? record : null
  }
  const base = native('負')
  if (!base) return null
  /** @type {Part} */
  const glyph = partOf(base)
  const host = native('召')
  const hash = host && hexOf(JSON.stringify([base.p, host.p]))
  const cut = hooked && hash === earlyKaisho ? kaisho : cuts.get(hash)
  let contours
  if (cut) {
    const body = glyph.contours.filter((_, i) => i !== cut.counter)
    body[0] = contourSections(glyph.contours, ...cut.rim)
    const cap = partOf(host)
    if (hooked) {
      // 負󠄂 (CID+14006) keeps 負's 丿. Join the two ends of its horizontal
      // to the turn from 召, leaving the inward hook clear of the rim.
      const turn = derived(cap, [contourSections(cap.contours, ...cut.hook)])
      // The shallower turn needs a full weight step on the vertical axis.
      const [hook] = fit(turn, cut.hookBox, [cut.weight[0], Math.sign(cut.weight[1])])
      const head = contourSections([...glyph.contours, hook], ...cut.left, [glyph.contours.length, 0, hook.ops.length - 1])
      contours = [...body, head]
    } else {
      const blade = derived(cap, [cap.contours[cut.blade]])
      contours = [...body, ...fit(blade, cut.box, cut.weight)]
    }
  } else {
    // For other fonts fit both complete glyphs within 負 before laying it out.
    const cap = native(hooked ? '勹' : '刀'), shell = native('貝')
    if (!cap || !shell) return null
    const [left, bottom, right, ceiling] = glyph.box
    const height = ceiling - bottom
    contours = [
      ...fit(partOf(shell), [left, bottom, right, ceiling - height * 0.32]),
      ...fit(partOf(cap), [left, ceiling - height * (hooked ? 0.29 : 0.31), right - (right - left) * 0.1, ceiling]),
    ]
  }
  const part = derived(glyph, contours, glyph.box)
  return { v: 1, b: part.box, p: part.contours, _part: part }
}

/** Compensate for the thinner horizontal after fitting 召's 刀 above 貝.
 * @param {Part} part @param {number[]} box @param {number[]} weight */
function fit(part, box, weight = [0, 0]) {
  const source = weight.some(Boolean)
    ? union(drawnContours(placed(part, part.box, part.box, 0, '刀', weight)).map(pointsBox))
    : part.box
  const position = placed(part, source, box, 0, '負', weight)
  const light = drawnContours(position)
  const heavy = drawnContours({ ...position, weight: weight.map(w => w + 1) })
  return part.contours.map((c, i) => ({ ...c, light: light[i], heavy: heavy[i] }))
}
