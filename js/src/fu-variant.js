import { contourSections, derived, drawnContours, partOf, placed, pointsBox, union } from './geometry.js'
import { hexOf, outlineDigest } from './sha256.js'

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
    [[660, 682], [636, 665]],
    [[650, 640, 639, 628], [631, 646, 623, 640]],
    [[633, 621, 622, 621], [619, 637, 610, 637]],
    [[602, 621, 550, 634], [586, 638, 545, 650]],
    [[536, 638, 536, 628], [520, 656, 520, 630]],
    [[536, 619, 568, 601], [520, 615, 559, 604]],
    [[607, 578, 627, 578], [604, 596, 627, 596]],
    [[648, 578, 661, 596], [654, 596, 671, 609]],
    [[680, 622, 697, 677], [694, 625, 716, 672]],
    [[701, 690, 705, 695], [720, 681, 724, 686]],
    [[707, 698, 707, 701], [727, 692, 727, 701]],
    [[707, 712, 681, 726, 668, 726], [727, 724, 689, 746, 668, 746]],
  ],
}
// The earlier Kaisho export has different closing deltas. VS18 uses standalone 刀 there. Its
// digest is of the whole record (`hexOf(JSON.stringify(record.p))`), deltas included.
// The later Kaisho export shares Pen-writing's outline and differs only in its opposite weight
// deltas, so it is also told apart by its whole record. han-compose now exports Kureedo only as
// Pen-writing, so these two Kaisho records are the only ones there will be.
const laterKaisho = 'db040f43832fff42da6738c38273ab26f2f89b3f4c54320983d08bd0811534ea'
const earlyKaisho = '9246827bb2836809fe5972971d689215e341a2585cb44da2fcda4768d6bff353'
const kaisho = {
  ...kureedo, weight: [-0.08, -0.45],
  host: 'd00466b4274d46e33da27d8a23be0801bf93795a1d1445c243f06b0eec642470',
}
const cuts = new Map([
  // Zhuque FangSong. Keep the rising bar and turn at a pointed shoulder as in 包.
  ['ffaba4daa3910cd7fef844372adb6b692f916f60951fd1c61582baa1015ee817', {
    rim: [[0, 0, 6], [0, 40, 59]], counter: -1,
    host: 'bb9f4d82c1a63aec302771877d75c3bc8a0032cc841ee36ff505d36c6ccba7d9',
    blade: 0, box: [100, 441, 815, 820], weight: [0.10, 0.32],
    left: [[0, 10, 27]],
    turn: [
      [[707, 684], [705, 704]],
      [[734, 688, 752, 708], [727, 707, 752, 734]],
      [[813, 658], [833, 656]],
      [[796, 648, 791, 632], [812, 637, 806, 621]],
      [[772, 572, 739, 543], [788, 578, 753, 563]],
      [[714, 521, 682, 521], [724, 543, 678, 543]],
      [[672, 521, 666, 531], [660, 543, 652, 550]],
      [[656, 548, 592, 567], [638, 561, 569, 564]],
      [[596, 587], [581, 602]],
      [[650, 578, 673, 578], [644, 593, 667, 593]],
      [[688, 578, 697, 587], [676, 593, 683, 600]],
      [[716, 606, 730, 649], [693, 610, 705, 630]],
    ],
  }],
  // Pen-writing. Kaisho draws the same outline with opposite weight deltas (`laterKaisho`).
  ['14e18d616b45727a72eae9feddcb6cb74fa08d5c2a07c529877217a2f039357a', {
    ...kureedo, weight: [0.08, 0.45],
    host: 'd00466b4274d46e33da27d8a23be0801bf93795a1d1445c243f06b0eec642470',
  }],
  // TW-Kai. Extend the rising bar of 負 into a rounded shoulder and lift as in 召.
  ['6d3e788af0be2092ee4d8f6154aad1039b53a32feb181305a9a476ba73317343', {
    rim: [[0, 56, 128]], counter: -1,
    host: '556092e900238854f233eb822cc684f7820e15b5f3cd6872cf9570acef83e839',
    blade: 0, box: [244, 483, 736, 793], weight: [0.12, 0.38],
    left: [[0, 6, 41]],
    turn: [
      [[629, 702, 658, 718], [625, 723, 652, 737]],
      [[665, 722, 672, 722], [662, 742, 674, 742]],
      [[684, 722, 711, 707], [691, 742, 723, 723]],
      [[731, 695, 731, 683], [751, 705, 751, 683]],
      [[731, 677, 723, 669], [751, 670, 738, 657]],
      [[714, 660, 710, 642], [732, 650, 728, 639]],
      [[697, 585, 676, 567], [714, 597, 683, 582]],
      [[659, 552, 639, 552], [661, 571, 631, 571]],
      [[630, 552, 624, 563], [617, 571, 609, 577]],
      [[615, 579, 577, 592], [596, 586, 565, 586]],
      [[567, 596, 567, 602], [552, 587, 552, 602]],
      [[567, 610, 578, 608], [552, 621, 572, 619]],
      [[604, 603, 618, 603], [597, 616, 612, 616]],
      [[632, 603, 641, 615], [620, 616, 626, 623]],
      [[653, 631, 657, 659], [632, 630, 636, 647]],
      [[659, 675, 643, 672], [637, 654, 623, 652]],
    ],
  }],
  // Nôm Na Tống. Level bar, knife-cut corner and a flared terminal as in 召.
  ['c5d297a44b35adb29e24c27c756d17301bdb6a7caf022f77dca681af04b9bf27', {
    rim: [[0, 0, 8], [5, 4, 4], [0, 22, 26]], counter: 5,
    host: '2c7c0460766ce9b90043ddf3bee4d3ba612cdeed5d93308af92d94489bb3bc7c',
    blade: 2, box: [122, 528, 852, 876], weight: [0.08, 0.18],
    left: [[0, 16, 22], [5, 0, 1]],
    turn: [
      [[707, 711], [681, 691]],
      [[697, 662, 679, 645], [673, 668, 661, 659]],
      [[665, 632, 637, 632], [649, 650, 625, 650]],
      [[612, 632, 559, 639], [592, 650, 546, 658]],
      [[557, 619], [538, 614]],
      [[625, 609, 625, 583], [600, 612, 600, 598]],
      [[682, 583, 713, 609], [672, 598, 717, 614]],
      [[742, 633, 762, 694], [751, 626, 778, 681]],
      [[795, 723], [818, 723]],
      [[728, 780], [725, 808]],
      [[688, 736], [679, 756]],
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
  // Kaisho exports differ from Pen-writing only in their heavy deltas, which the outline digest
  // leaves out, so they are told apart by the whole record.
  const whole = hexOf(JSON.stringify(base.p))
  const cut = whole === laterKaisho || (hooked && whole === earlyKaisho) ? kaisho : cuts.get(outlineDigest(base.p))
  const host = !hooked && native('召')
  let contours
  if (cut && (hooked || (host && outlineDigest(host.p) === cut.host))) {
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
