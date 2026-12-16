import { contourSections, derived, drawnContours, partOf, placed, pointsBox, union } from './geometry.js'
import { hexOf } from './sha256.js'

/** @typedef {import('./stroke-donors.js').OutlinePart} Part */

// The head of 負 shares a contour with the rim of 貝. Match the outline
// before separating them. CID+14005 also needs the matching blade of 召.
// For CID+14006, follow 負 around 丿 and finish its bar with a short turn.
// Each pair gives the same line or quadratic in the light and bold outlines.
const kureedo = {
  rim: [[0, 0, 7], [1, 3, 4], [0, 21, 29]], counter: 1,
  blade: 0, box: [134, 517, 764, 819],
  left: [[0, 13, 21], [1, 4, 5]],
  // Kureedo Full's round corner and fine, upturned pen lift as in 勹.
  turn: [
    [[595, 675], [572, 655]],
    [[581, 621, 560, 621], [563, 635, 554, 635]],
    [[539, 621, 466, 635], [538, 635, 469, 648]],
    [[452, 638, 452, 630], [435, 651, 435, 630]],
    [[452, 622, 495, 605], [435, 614, 489, 593]],
    [[540, 587, 565, 587], [537, 577, 565, 577]],
    [[611, 587, 643, 670], [626, 577, 661, 663]],
    [[647, 681, 647, 686], [667, 678, 667, 686]],
    [[647, 696, 620, 716, 607, 716], [667, 708, 628, 736, 607, 736]],
  ],
}
// The earlier Kaisho export has different closing deltas. VS18 uses standalone 刀 there.
const earlyKaisho = '9246827bb2836809fe5972971d689215e341a2585cb44da2fcda4768d6bff353'
const kaisho = {
  ...kureedo, weight: [-0.08, -0.45],
  host: 'f0120352ba3fe6892def2af305610eaa3cba611b28325b10a9ad5e227530370a',
}
const cuts = new Map([
  // Zhuque FangSong. Keep the rising bar and turn at a pointed shoulder as in 包.
  ['cd9e2971c9a77f7b43db6e94bacc8a193fb85fd8ecc4c92a22865250fd084965', {
    rim: [[0, 0, 6], [0, 40, 59]], counter: -1,
    host: '998b56129bb03f48197aab19d3c87d74e1387411a30eaa63a40b317bd07b1dd2',
    blade: 0, box: [100, 441, 815, 820], weight: [0.10, 0.32],
    left: [[0, 10, 27]],
    turn: [
      [[641, 669], [639, 689]],
      [[670, 672, 692, 692], [661, 691, 692, 718]],
      [[758, 644], [788, 643]],
      [[752, 636, 740, 629], [771, 624, 752, 613]],
      [[727, 621, 714, 604], [741, 607, 730, 592]],
      [[685, 564, 638, 535], [700, 549, 642, 510]],
      [[599, 561, 550, 580], [591, 547, 527, 572]],
      [[554, 591], [546, 606]],
      [[607, 580, 626, 580], [608, 594, 620, 594]],
      [[636, 580, 645, 590], [625, 594, 632, 600]],
      [[661, 608, 676, 634], [641, 608, 645, 610]],
    ],
  }],
  // Kaisho and Pen-writing use opposite weight deltas.
  ['db040f43832fff42da6738c38273ab26f2f89b3f4c54320983d08bd0811534ea', kaisho],
  ['262dc45ca7a387b466ea5e153991c0eca64fef5e1641f66b53fd7fb08fa19ca9', {
    ...kureedo, weight: [0.08, 0.45],
    host: '3e0c203eb38ea78710560ffd3cd7b0b9f1bf6e40a71f63d31c9901826dcf9ec3',
  }],
  // TW-Kai. Follow 負 through the rounded shoulder, then lift as in 召.
  ['e5c5832f199bc81ec4cdf0382673e2c51a23ae67674fa4e6805514d6f3d8e848', {
    rim: [[0, 56, 128]], counter: -1,
    host: '2cda67c756ec5a7ef5aae6fcafcac702d7b662f2655f5b4ee5e8fbedd8c7b6d3',
    blade: 0, box: [244, 483, 736, 793], weight: [0.12, 0.38],
    left: [[0, 6, 43]],
    turn: [
      [[624, 713, 631, 713], [616, 733, 631, 733]],
      [[641, 713, 668, 697], [646, 733, 678, 714]],
      [[691, 683, 691, 673], [711, 695, 711, 673]],
      [[691, 667, 681, 660], [711, 656, 693, 644]],
      [[670, 652, 659, 630], [683, 638, 677, 621]],
      [[635, 582, 604, 569], [651, 568, 612, 551]],
      [[593, 564, 586, 564], [597, 544, 584, 544]],
      [[579, 564, 572, 572], [569, 544, 557, 559]],
      [[555, 591, 524, 602], [540, 578, 518, 587]],
      [[516, 605, 516, 609], [504, 593, 504, 609]],
      [[516, 613, 525, 612], [504, 628, 527, 626]],
      [[566, 606, 578, 610], [563, 620, 570, 623]],
      [[597, 616, 610, 651], [580, 626, 588, 638]],
      [[615, 665, 599, 662], [591, 644, 585, 643]],
    ],
  }],
  // Nôm Na Tống. Level bar, knife-cut corner and a flared terminal as in 召.
  ['56789e292d037fc18496cf85f9097f8cf62e29603c74e803e6cf9cc555e93327', {
    rim: [[0, 0, 8], [5, 4, 4], [0, 22, 26]], counter: 5,
    host: 'b976d9fcb084a1a2439f58b0e9e86f7d15071ace5354bd7144524ce67a9da2bb',
    blade: 2, box: [122, 528, 852, 876], weight: [0.08, 0.18],
    left: [[0, 16, 22], [5, 0, 1]],
    turn: [
      [[638, 711], [612, 691]],
      [[618, 638, 548, 638], [598, 655, 548, 655]],
      [[513, 638, 449, 647], [514, 657, 434, 670]],
      [[447, 637], [423, 623]],
      [[514, 625, 515, 596], [494, 611, 495, 583]],
      [[650, 598, 688, 694], [663, 584, 705, 682]],
      [[730, 727], [763, 727]],
      [[664, 779], [662, 808]],
      [[625, 736], [616, 756]],
    ],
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
  const hash = hexOf(JSON.stringify(base.p))
  const cut = hooked && hash === earlyKaisho ? kaisho : cuts.get(hash)
  const host = !hooked && native('召')
  let contours
  if (cut && (hooked || (host && hexOf(JSON.stringify(host.p)) === cut.host))) {
    const body = glyph.contours.filter((_, i) => i !== cut.counter)
    body[0] = contourSections(glyph.contours, ...cut.rim)
    if (hooked) {
      const head = contourSections(glyph.contours, ...cut.left)
      const sign = cut === kaisho ? -1 : 1
      const light = [...head.light], heavy = [...head.heavy]
      for (const [points, bold] of cut.turn) {
        head.ops.push([points.length === 2 ? 'L' : 'Q', points.length / 2, false])
        light.push(...points)
        heavy.push(...points.map((v, i) => v + sign * (bold[i] - v)))
      }
      contours = [...body, { ...head, light: Float64Array.from(light), heavy: Float64Array.from(heavy) }]
    } else {
      const cap = partOf(host)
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
