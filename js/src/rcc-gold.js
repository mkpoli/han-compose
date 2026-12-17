import { contourSections, cutContours, derived, groupRings, mapped, partInk, partOf, placed, pointsBox, union } from './geometry.js'
import { outlineDigest } from './sha256.js'

// 行均《龍龕手鑑》, Southern Song Zhejiang edition, National Palace Museum.
// https://rare.glyphatlas.org/zh-Hans/entry/2015
const crossed = '⿻[1:]丿口', lower = '⿸' + crossed + '乚', right = '⿳冖丷' + lower
const sequence = '⿰金' + right
const alternateLower = '⿻[1:]⿸丿乚口', alternateRight = '⿳冖丷' + alternateLower
const alternate = '⿰金' + alternateRight
const leaves = [...'金冖丷丿口乚']
const spellings = new Map([[sequence, [sequence, right, lower, crossed]],
  [alternate, [alternate, alternateRight, alternateLower, '⿸丿乚']]])

/** @typedef {{ x: number, y: number, sx?: number, sy?: number, s?: number, w?: number, anchor?: number | 'center' }} DotSpec */
/**
 * @typedef {{
 *   donors: string[], hashes: string[], mode: 'sans-twin',
 *   gold: number[], cover: number[], arch: { x0: number, x1: number, topY: number, legBot: number },
 *   mouth: number[], slash: number[], hook: number[],
 *   lowerBox: { mouthBot: number, mouthTop: number, mouthInsetX: number, shiftX: number, barT: number },
 *   slashTopX: number, dots: number[], dotSpecs: [DotSpec, DotSpec],
 * }} SansTwinFace
 */
/**
 * @typedef {{
 *   donors: string[], hashes: string[], mode: 'serif-twin',
 *   gold: number[], cover: number[], roofShift: [number, number],
 *   slash: number[], mouth: number[], hook: number[],
 *   bodyLift: number, slashTopX: number, mouthTopY: number,
 *   dots: number[], dotSpecs: [DotSpec, DotSpec],
 * }} SerifTwinFace
 */
/**
 * @typedef {{
 *   dropY: number, footY: number, topY: number, mcx: number, sx: number, shiftX: number,
 *   slashExtY: number, slashMinY: number, hookExtY: number, hookMinY: number,
 * }} WoodblockBody
 */
/**
 * @typedef {{
 *   donors: string[], hashes: string[], mode: 'woodblock-twin',
 *   gold: number[], cover: number[], roofScale: [number, number], roofShift: [number, number],
 *   lower: number[][][][], body: WoodblockBody, slashTopX: number,
 *   dots: number[], dotSpecs: [DotSpec, DotSpec],
 * }} WoodblockTwinFace
 */
/**
 * @typedef {{
 *   donors: string[], hashes: string[], mode: 'brush',
 *   gold: number[], cover: number[], dots: number[], tips: [number, number],
 *   join: [number, number, number], lower: (number | number[][])[][], frame: number[],
 * }} BrushFace
 */

// Sans, Serif, and Woodblock compose R+07DF directly in native em coordinates from
// right-column structural twins (䥂 + 鋔 + 冞 in Sans; 䥉 + 䤟 + 鮮 in Serif;
// 鋔 + 瞑 + 説 in Woodblock) so 金 stays compact, 冖 spans wide with deep legs
// enclosing 丷, and 口/丿/乚 hold native right-column proportions.
// Brush faces segment 鋭 + 兎 + 冞/壶 + 䤟/暝 into editable stroke groups.
/** @type {Record<string, SansTwinFace | SerifTwinFace | WoodblockTwinFace | BrushFace>} */
const faces = {
  'sans': {
    mode: 'sans-twin',
    donors: ['䥂', '鋔', '冞'],
    hashes: [
      '81b2a0d517531af20c724ccad281dc61e7935600dae2c20c9def97c82ce07b65',
      '77469e0e6d1a350b8f8f47f00c6a6a25cb82f200ba2c4b8243c90888565ab7f6',
      '601185cda40d2fa826820acb733206135cd83be116d1a53bee68cfa21c8d8d69',
    ],
    gold: [9, 10, 11, 12, 13, 14, 15, 16],
    cover: [0],
    arch: { x0: 426, x1: 964, topY: 796, legBot: 574 },
    mouth: [10, 11],
    slash: [8],
    hook: [13],
    lowerBox: { mouthBot: 214, mouthTop: 484, mouthInsetX: 12, shiftX: 2, barT: 60 },
    slashTopX: 694,
    dots: [6, 5],
    dotSpecs: [
      { x: -102, y: 22, sx: .76, sy: .84, w: -.05, anchor: 'center' },
      { x: 4, y: -20, sx: .80, sy: 1.06, w: -.05, anchor: .14 },
    ],
  },
  'serif': {
    mode: 'serif-twin',
    donors: ['䥉', '䤟', '鮮'],
    hashes: [
      '5f81d802bc3427c2c3812f7d8932667db983bcae2166438c048843349baf75fe',
      '25384b40648fe3f0f1264f7b0049d9335559fac0ba1c5edf423c3858ef52a943',
      'ac833e20106af991c973fe73f6974cca0c4a91e090143de3036cfcc18a2b3b50',
    ],
    gold: [13, 14, 15, 16, 17, 18, 19, 20],
    cover: [8, 9, 10],
    roofShift: [6, 20],
    slash: [4],
    mouth: [6, 7, 8],
    hook: [9],
    bodyLift: 56,
    slashTopX: 685,
    mouthTopY: 445,
    dots: [17, 18],
    dotSpecs: [
      { x: -92, y: 32, s: .80, w: .08, anchor: 'center' },
      { x: 6, y: -16, s: .90, w: 0, anchor: .16 },
    ],
  },
  // Woodblock (Nôm Na Tống 5.20, MIT) merges 免 into one outer ring plus window holes in 鋔;
  // segment the lower body into editable 丿, 口, 乚 and pair with 瞑's carved 冖 and 説's 丷.
  'woodblock': {
    mode: 'woodblock-twin',
    donors: ['鋔', '瞑', '説'],
    hashes: [
      'd78ce2c95b823a12a99e2b0e6867ee130419a87803f6d401a729e00e1442c8d2',
      'b5c87a00b5f9e14d65cc83033fe62cf200daeb33f817d6241c4006a3e0fced62',
      'f0c5dcd26fc4d9e8a5c8c80b317d71164ee6de6316923aa14a8f90ce0e02c9bf',
    ],
    gold: [3, 4],
    cover: [8],
    roofScale: [.925, 1.18],
    roofShift: [42, -36],
    lower: [
      [[[5, 39, 42], [1, 3, 3], [0, 1, 2]]],
      [[[5, 14, 22], [5, 35, 39]], [[0, 3, 4], [0, 0, 0], [1, 0, 1]]],
      [[[5, 0, 14]]],
    ],
    body: {
      dropY: -56, footY: -118, topY: 549, mcx: 670, sx: .98, shiftX: 24,
      // Thresholds isolate the two top rail vertices of 丿 (> 520) and 乚 (> 280) to weld into 口.
      slashExtY: 24, slashMinY: 520, hookExtY: 12, hookMinY: 280,
    },
    slashTopX: 656,
    dots: [7, 8],
    dotSpecs: [
      { x: -80, y: 30, s: .84, anchor: 'center' },
      { x: -4, y: -32, s: 1.04, anchor: .18 },
    ],
  },
  // Each group belongs to one editable IDS operand. In brush faces 兎 joins the walls,
  // falling stroke and hook. The triples follow the Bézier commands between their junctions.
  // The two inner edges of the native windows supply the sides of the crossing stroke.
  'fangsong': {
    mode: 'brush',
    donors: ['鋭', '兎', '壶', '暝'],
    hashes: [
      '6ac678e12b8ae27a31f2bc8ede6716bb597fcda68b43ba5e9a7aa4977e1597ab',
      'e5221cec3c666dd985744f25b111b206cc651162d4d9b2e7a533fbe480f8afcc',
      '06bc5ee7e3e5c16ea2eb3056cc9eecd3302467fc296fcf254ac88ef3028da869',
      '784753018fbd53f5507942cc94e3ac071feb2e6e795c96f0f15ee6698f8a819b',
    ],
    gold: [1, 2], cover: [7], dots: [1, 3],
    tips: [332, 619],
    join: [496, 498, 8],
    lower: [
      [[[0, 0, 4], [1, 3, 4], [0, 17, 17], [0, 42, 42], [3, 3, 4], [0, 91, 96]]],
      [[[0, 4, 17], [0, 42, 58], [0, 90, 91]], [[1, 0, 3], [3, 0, 3]]],
      [[[0, 58, 90]]],
    ],
    frame: [36.5, -119.6, 955.7, 798.5],
  },
  'regular': {
    mode: 'brush',
    donors: ['鋭', '兎', '冞', '䤟'],
    hashes: [
      '53dc02ab7223ac0b4e1952e17aef696187d06d5760ec65584b98c86d3cb33d88',
      'b94e067321af4d99bd7f8abd5287b83d482fd0bf5c61b8b99c887ed7e664ea71',
      'd047b026b2f5c1b987fa8d141454e1d088aeb7ea02e3d39525dbd0a697714eba',
      '9701e7bc749072e6ca0f82f6f5a3c42cfc17da9f7ec2a43c7d9953970189c172',
    ],
    gold: [0, 1, 2], cover: [0], dots: [2, 3],
    tips: [371, 584],
    join: [444, 539, 16],
    lower: [
      [[[1, 6, 18], [2, 0, 1], [1, 33, 33], [1, 58, 58], [3, 8, 9], [3, 0, 1]]],
      [[[1, 18, 33], [1, 58, 72], [1, 5, 6]], [[2, 1, 6], [3, 1, 8]]],
      [[[1, 72, 95], [1, 0, 5]]],
    ],
    frame: [57.9, -86.2, 952.5, 770.8],
  },
  'pen-writing': {
    mode: 'brush',
    donors: ['鋭', '兎', '冞', '䤟'],
    hashes: [
      '1a015241d3fe3c08e1b73c3b9fb743d498d7eec1f2011b789ede74c00cea9a27',
      '86c4991febb1e56325b2a49eb9bf88e410af298664dc60f53fd0dbd15611a8a2',
      'b6278ff86773905b9ce90d038eddf7ffdf848741bbc0298adee8534bc08c7855',
      'efc86f52714a3f64f68d382c7e02601270f6958da437e94997158d26b3fcaa21',
    ],
    gold: [0, 4, 5], cover: [0], dots: [2, 3],
    tips: [385, 570],
    join: [497, 529, 8],
    lower: [
      [[[0, 43, 48], [1, 2, 3], [0, 16, 16], [0, 29, 29], [2, 1, 2]]],
      [[[0, 8, 16], [0, 29, 43], [0, 48, 49]], [[1, 0, 2], [2, 2, 3], [2, 0, 1], [1, 3, 3]]],
      [[[0, 49, 54], [0, 0, 8]]],
    ],
    frame: [46.4, -99.1, 961.7, 784.1],
  },
}

/** @param {string} key @param {string} style */
export function goldDonors(key, style) {
  const face = faces[style]
  if (!spellings.has(key) || !face) return []
  return [...face.donors]
}

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function goldParts(composer, key, region) {
  const spelling = spellings.get(key)
  const face = faces[composer.fontStyle]
  if (!spelling || !face) return null
  if ([...spelling, ...leaves, ...face.donors].some(ch => composer.excluded(ch))) return null
  const records = face.donors.map(ch => composer.glyphRecord(ch))
  if (records.some((r, i) => r?.v !== 1 || outlineDigest(r.p) !== face.hashes[i])) return null
  const partsIn = records.map(r => partOf(r))
  // The two recorded groupings visit 口 and 乚 in opposite orders.
  const order = key === alternate ? [0, 1, 2, 3, 5, 4] : [0, 1, 2, 3, 4, 5]

  if (face.mode === 'sans-twin') {
    const [bei, mian, mi] = partsIn
    const metal = cutContours(bei, face.gold)
    const cap = reshapeSansArch(cutContours(bei, face.cover), face.arch)
    const { mouth, slash, hook } = buildSansLower(mian, face)
    const dabs = placeDots(mi, face.dots, face.dotSpecs, face.slashTopX, face.lowerBox.mouthTop)
    return placeTwinParts([metal, cap, dabs, slash, mouth, hook], order, composer, region)
  }

  if (face.mode === 'serif-twin') {
    const [yuan, rong, xian] = partsIn
    const metal = cutContours(yuan, face.gold)
    const cap = shift(cutContours(rong, face.cover), face.roofShift[0], face.roofShift[1])
    let slash = cutContours(yuan, face.slash)
    let mouth = cutContours(yuan, face.mouth)
    let hook = cutContours(yuan, face.hook)
    const footY = Math.min(slash.box[1], hook.box[1]), topY = mouth.box[3]
    const sy = (topY + face.bodyLift - footY) / (topY - footY)
    /** @param {any} g */
    const lift = g => bend(g, (a, b) => [a, footY + (b - footY) * sy])
    slash = lift(slash); mouth = lift(mouth); hook = lift(hook)
    const dabs = placeDots(xian, face.dots, face.dotSpecs, face.slashTopX, face.mouthTopY + face.bodyLift)
    return placeTwinParts([metal, cap, dabs, slash, mouth, hook], order, composer, region)
  }

  if (face.mode === 'woodblock-twin') {
    const [mian, ming, shuo] = partsIn
    const metal = cutContours(mian, face.gold)
    const [rawSlash, rawMouth, rawHook] = face.lower.map(group =>
      derived(mian, group.map(sections => contourSections(mian.contours, ...sections))),
    )
    const { dropY, footY, topY, mcx, sx, shiftX, slashExtY, slashMinY, hookExtY, hookMinY } = face.body
    const sy = (topY + dropY - footY) / (topY - footY)
    /** @param {any} g */
    const fit = g => bend(g, (a, b) => [mcx + (a - mcx) * sx + shiftX, footY + (b - footY) * sy])
    const slash = fit(bend(rawSlash, (a, b) => [a, b > slashMinY ? b + slashExtY : b]))
    const mouth = fit(rawMouth)
    const hook = fit(bend(rawHook, (a, b) => [a, b > hookMinY ? b + hookExtY : b]))
    const rawCap = cutContours(ming, face.cover)
    const [rx0, , rx1, ry1] = rawCap.box, rcx = (rx0 + rx1) / 2
    const cap = bend(rawCap, (a, b) => [
      rcx + (a - rcx) * face.roofScale[0] + face.roofShift[0],
      ry1 + (b - ry1) * face.roofScale[1] + face.roofShift[1],
    ])
    const jx = mcx + (face.slashTopX - mcx) * sx + shiftX
    const dabs = placeDots(shuo, face.dots, face.dotSpecs, jx, topY + dropY)
    return placeTwinParts([metal, cap, dabs, slash, mouth, hook], order, composer, region)
  }

  const [sharp, rabbit, nativeDots, nativeRoof] = partsIn
  const metal = cutContours(sharp, face.gold), cap = cutContours(nativeRoof, face.cover)
  const base = face.lower.map(group => derived(rabbit, group.map(c =>
    typeof c === 'number' ? rabbit.contours[c] : contourSections(rabbit.contours, ...c),
  )))
  // Coordinates of the crossing junction in native 兎, followed by the left
  // inset of the roof relative to the box below.
  const [x, y, leftInset] = face.join
  const box = union(base.map(g => g.box)), baseRoom = [465, 0, 1000, 687]
  const [jx, jy] = mapped([x, y, x, y], box, baseRoom)
  const rooms = base.map(g => mapped(g.box, box, baseRoom))
  rooms[2][3] += 9 // Extend the start of the hook into the bottom rail.
  const left = rooms[1][0] + leftInset
  // 冞 supplies the top dots of 米, and FangSong 壶 supplies the side dots of
  // 业. The inner tips converge above 口 and the right dab meets the diagonal.
  const dots = cutContours(nativeDots, face.dots)
  const [leftTip, rightTip] = face.tips
  const [leftDot, rightDot] = face.dots.map(i => cutContours(nativeDots, [i]))
  const height = 990 - jy, split = (leftDot.box[2] + rightDot.box[0]) / 2
  const leftDabTip = jx - 63
  const leftDabScale = Math.min(.62, (leftDabTip - left - 65) / (leftTip - leftDot.box[0]))
  const dabs = bend(dots, (a, b) => {
    const onRight = a > split
    const g = onRight ? rightDot : leftDot
    const fraction = (b - g.box[1]) / (g.box[3] - g.box[1])
    const dx = onRight ? jx + (a - rightTip) * .66 : leftDabTip + (a - leftTip) * leftDabScale
    const dy = onRight ? jy - 9 + height * .68 * fraction : jy + height * (.13 + .37 * fraction)
    return [dx, dy]
  })
  // 䤟 (釒 + 冗) and FangSong 暝 (日 + 冥) contain a roof drawn for the right
  // column. Scale its ridge and both terminals together above the editable dabs.
  const [capLeft, capBottom, capRight, capTop] = cap.box
  const roofLeft = left - 13, roofRight = 966, roofTop = 977
  const roofHeight = (capTop - capBottom) * (roofRight - roofLeft) / (capRight - capLeft)
  const roofRoom = [roofLeft, roofTop - roofHeight, roofRight, roofTop]
  const allRooms = [mapped(metal.box, sharp.box, [0, 0, 1000, 1000]), roofRoom, dabs.box, ...rooms]
  const parts = [metal, cap, dabs, ...base].map((g, i) => ({
    ...placed(g, g.box, allRooms[i], partInk(g), 'R+07DF ' + leaves[i]), rccLeaf: order[i], fixed: true,
  }))
  const ink = union(groupRings(parts, 24).map(pointsBox)), frame = mapped(face.frame, composer.C.face, region)
  for (const part of parts) part.target = mapped(part.target, ink, frame)
  return parts
}

/** @param {any[]} glyphs @param {number[]} order @param {import('./compose.js').Composer} composer @param {number[]} region */
function placeTwinParts(glyphs, order, composer, region) {
  return glyphs.map((g, i) => ({
    ...placed(g, g.box, mapped(g.box, composer.C.face, region), partInk(g), 'R+07DF ' + leaves[i]),
    rccLeaf: order[i], fixed: true,
  }))
}

/** Adjust a rectilinear 8-point Sans 冖 arch to target span and leg depth without thickening bars or legs.
 *  @param {any} arch @param {{ x0: number, x1: number, topY: number, legBot: number }} target */
function reshapeSansArch(arch, { x0, x1, topY, legBot }) {
  const [ax0, , ax1] = arch.box, cx = (ax0 + ax1) / 2
  const ys = new Set()
  const c = arch.contours[0]
  for (let i = 1; i < c.light.length; i += 2) ys.add(Math.round(c.light[i]))
  const [barTop, barBot] = [...ys].sort((a, b) => b - a)
  const leftShift = x0 - ax0, rightShift = x1 - ax1, dyTop = topY - barTop
  return bend(arch, (a, b) => [
    a < cx ? a + leftShift : a + rightShift,
    b < barBot - 20 ? legBot : b + dyTop,
  ])
}

/** Lower 鋔's open 口/丿/乚 to make room for 冖 + 丷, holding both horizontal rails to lowerBox.barT.
 *  @param {any} host @param {SansTwinFace} face */
function buildSansLower(host, face) {
  const { mouthBot, mouthTop, mouthInsetX, shiftX, barT } = face.lowerBox
  const [innerIdx, outerIdx] = face.mouth
  const [oX0, oY0, oX1, oY1] = cutContours(host, [outerIdx]).box
  const [, iY0, , iY1] = cutContours(host, [innerIdx]).box
  const mcx = (oX0 + oX1) / 2, botThick = iY0 - oY0, topThick = oY1 - iY1
  const mouth = bend(cutContours(host, face.mouth), (a, b) => [
    a + (a < mcx ? mouthInsetX : -mouthInsetX) + shiftX,
    b <= iY0 + 5
      ? mouthBot + ((b - oY0) / botThick) * barT
      : (mouthTop - barT) + ((b - iY1) / topThick) * barT,
  ])
  const rawSlash = cutContours(host, face.slash)
  const sFoot = rawSlash.box[1], sTop = rawSlash.box[3], sNewTop = mouthTop - 12
  const slash = bend(rawSlash, (a, b) => [
    a + shiftX,
    sFoot + ((b - sFoot) / (sTop - sFoot)) * (sNewTop - sFoot),
  ])
  const rawHook = cutContours(host, face.hook)
  const hFoot = rawHook.box[1], hTop = rawHook.box[3], hNewTop = mouthBot + 34
  const hook = bend(rawHook, (a, b) => [
    a < mcx + 40 ? a + shiftX : a + shiftX - mouthInsetX * .4,
    hFoot + ((b - hFoot) / (hTop - hFoot)) * (hNewTop - hFoot),
  ])
  return { mouth, slash, hook }
}

/** @param {any} donor @param {number[]} indices @param {[DotSpec, DotSpec]} specs @param {number} jx @param {number} jy */
function placeDots(donor, indices, specs, jx, jy) {
  return derived(donor, indices.map((idx, i) => {
    const spec = specs[i]
    const g = derived(donor, [weighted(donor.contours[idx], spec.w ?? 0)])
    const [gx0, gy0, gx1] = g.box
    const fx = spec.sx ?? spec.s ?? 1, fy = spec.sy ?? spec.s ?? 1
    const axSrc = typeof spec.anchor === 'number' ? gx0 + (gx1 - gx0) * spec.anchor : (gx0 + gx1) / 2
    return bend(g, (a, b) => [jx + spec.x + (a - axSrc) * fx, jy + spec.y + (b - gy0) * fy]).contours[0]
  }))
}

/** @param {any} glyph @param {(x:number,y:number)=>number[]} move */
function bend(glyph, move) {
  /** @param {Float64Array} points */
  const remap = points => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) out.set(move(points[i], points[i + 1]), i)
    return out
  }
  return derived(glyph, glyph.contours.map((/** @type {any} */ c) => ({ ...c, light: remap(c.light), heavy: remap(c.heavy) })))
}

/** @param {any} glyph @param {number} dx @param {number} dy */
function shift(glyph, dx, dy) {
  return bend(glyph, (a, b) => [a + dx, b + dy])
}

/** @param {any} contour @param {number} wx @param {number} [wy] */
function weighted(contour, wx, wy = wx) {
  if (!wx && !wy) return contour
  const out = new Float64Array(contour.light.length)
  for (let i = 0; i < out.length; i += 2) {
    out[i] = contour.light[i] + (contour.heavy[i] - contour.light[i]) * wx
    out[i + 1] = contour.light[i + 1] + (contour.heavy[i + 1] - contour.light[i + 1]) * wy
  }
  return { ...contour, light: out, heavy: out }
}
