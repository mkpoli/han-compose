// @ts-nocheck
import { growthDirection } from './component-fixes.js'
import { componentParts } from './component-forms.js'
import { reconnectStroke } from './stroke-donors.js'
import { contourDigest, hexOf, outlineDigest } from './sha256.js'
import { derived, partOf, joinedDrawing, mapped, partInk, placed, union } from './geometry.js'

// Measured ink boxes in a 1000-unit em. Each row belongs to one leaf of the written IDS.
const specimens = {
  // 壥
  '⿰土㕓': {
    styles: ['fangsong'],
    cells: [
      [['土', [0, 40, 329, 828], { host: '地', fallbackBox: [0, 40, 302, 828], digest: 'da926aa1a4b7b1b1537440a58b96f66fc50926f85e63e4908068dc285a3f9f9d', indices: [1] }]],
      [['厂', [230, -120, 998, 880], { host: '厘', digest: '8a1fd95c4043adc0be8ecca6cb5eb1d877a375444d22ac0e721d02204ff7a84a', indices: [0] }], ['墨', [439, -106, 1000, 690]]],
    ],
  },
  // 𤬑
  '⿱㼌瓜': {
    styles: ['fangsong'],
    cells: [
      [['瓜', [35, 395, 485, 845], null, [0.55, 0.35]], ['瓜', [515, 395, 965, 845], null, [0.55, 0.35]]],
      [['瓜', [105, -90, 895, 375], null, [0.15, 0.40]]],
    ],
  },
  // 𫜵
  '⿴𰀪⺀': {
    styles: ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'],
    cells: [
      [['㇒', [75, 465, 765, 860]], ['㇒', [80, -85, 950, 585]]],
      [['丶', [420, 355, 665, 535]], ['丶', [200, 180, 455, 365]]],
    ],
  },
  // 𱁬
  '⿱䨺龘': {
    styles: ['serif', 'sans', 'fangsong', 'regular', 'pen-writing'],
    cells: [
      [['雲', [321, 557, 679, 844]], ['雲', [47, 342, 445, 559]], ['雲', [559, 342, 955, 559]]],
      [['龍', [330, 117, 677, 324]], ['龍', [53, -93, 476, 120]], ['龍', [528, -93, 953, 120]]],
    ],
  },
  // 𰻞
  '⿺辶⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心': {
    styles: ['fangsong', 'regular', 'pen-writing'],
    cells: [
      [['辶', [38, -68, 964, 724]]],
      [['穴', [345, 663, 931, 833]]],
      [['月', [325, 292, 439, 644]]],
      [['幺', [453, 492, 571, 655]]],
      [['長', [452, 273, 575, 481]]],
      [['言', [567, 490, 694, 708]]],
      [['馬', [576, 277, 702, 486]]],
      [['幺', [711, 492, 827, 656]]],
      [['長', [709, 273, 826, 481]]],
      [['刂', [840, 273, 928, 646]]],
      [['心', [352, 151, 928, 263]]],
    ],
  },
  // JYN00001 (與 variant: 與/与 upper hook ⿺㇉一 enclosing lower-left 卄)
  '⿹⿺㇉一卄': {
    styles: ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'],
    cells: [
      [['与', [250, -80, 920, 820]], ['㇉', [310, -75, 920, 800]]],
      [['一', [405, 595, 795, 690]]],
      [['卄', [55, -10, 620, 410]], ['艹', [55, 25, 620, 395]]],
    ],
  },
}
const roots = new Set(Object.keys(specimens).map(key => [...key][0]))
export const containsSpecimen = (key, style) => Object.entries(specimens).some(([seq, plan]) => plan.styles.includes(style) && key.includes(seq))

export function specimenFor(node, style, keyOf) {
  if (!Array.isArray(node) || !roots.has(node[0])) return null
  const spec = specimens[keyOf(node)]
  return spec?.styles.includes(style) ? spec.cells : null
}

// Per-face layout for JYN00001 (⿹⿺㇉一卄): use native 与's upper hook+bar (dropping its lower 一)
// paired with native 艹 (shortening the two vertical 丨 tips where tall so 艹 stays compact under ⿺㇉一).
const JYU_HOOK_SPECS = {
  sans: {
    hookContours: [0, 3, 4], barContours: [1],
    digest: '58516c5b38bff5e441d52849f22c529c6661f8647e26435ccbf4f68f231f4f33',
    yuBox: [220, -80, 910, 835],
    grass: '艹', grassBox: [55, 48, 625, 338], grassWeight: [0.22, -0.05], stemScale: 0.78,
  },
  serif: {
    hookContours: [0, 2, 4], barContours: [3],
    digest: '3bf23eb4d898bb543db24be3a9c056018fbc48bee7cd915458c42976433ec3a6',
    yuBox: [220, -80, 920, 835],
    grass: '艹', grassBox: [50, 48, 635, 344], grassWeight: [0.28, 0.24], stemScale: 0.78,
  },
  woodblock: {
    hookContours: [1],
    barRun: [13, 19], digest: 'c3c6a974aa29ae48c8bba798423651e25caf6659d05aa6214896db8e766dad9e',
    yuBox: [225, -105, 920, 840], lowerBox: [55, 58, 625, 324],
    grass: '艹', grassBox: [55, 58, 625, 345], grassWeight: [0, 0], stemScale: 0.68,
  },
  fangsong: {
    hookContours: [0],
    barRun: [26, 40], digest: 'd9ad8ad9ec66748dd9b2e417e31f518a6cadbc7be8b1fb40d5257ee73c769c99',
    yuBox: [235, -95, 915, 830],
    grass: '艹', grassBox: [50, 62, 625, 342], grassWeight: [0.32, 0.32], stemScale: 0.64,
  },
  regular: {
    hookContours: [0],
    barRun: [0, 20], digest: '65579632c8b7ad5716aa50be2c7bf024f090d26e39136c4bea00949765ce6c4b',
    // A square operand reaches the rising tip that sits between the stems of 卄.
    yuBox: [245, -75, 910, 815], lowerBox: [55, 82, 505, 338],
    grass: '卄', grassBox: [55, 52, 635, 346], grassWeight: [0.24, 0.24], stemScale: 0.44,
  },
  'pen-writing': {
    useStrokes: true,
    lowerBox: [55, 90, 625, 342],
    hookBox: [275, -80, 915, 805],
    barBox: [358, 592, 785, 690],
    grass: '艹', grassBox: [55, 58, 625, 342], grassWeight: [-0.30, -0.32], stemScale: 0.70,
  },
}

/** Shorten the vertical 丨 extensions of 艹 outside its crossbar band without thinning the bar. */
function shortenGrassStems(part, scale) {
  if (!scale || scale >= 0.999) return part
  const [l, b, r, t] = part.box
  const w = r - l
  // Find y range occupied by the wide horizontal crossbar (> 60% of glyph width).
  const bins = new Map()
  for (const c of part.contours) {
    const pts = c.light
    for (let i = 0; i < pts.length; i += 2) {
      const yb = Math.round(pts[i + 1] / 12) * 12
      const cur = bins.get(yb) ?? [Infinity, -Infinity]
      if (pts[i] < cur[0]) cur[0] = pts[i]
      if (pts[i] > cur[1]) cur[1] = pts[i]
      bins.set(yb, cur)
    }
  }
  const wide = [...bins.entries()].filter(([, [lo, hi]]) => (hi - lo) > w * 0.6).map(([y]) => y).sort((a, z) => a - z)
  if (!wide.length) return part
  const barBot = wide[0] - 12, barTop = wide[wide.length - 1] + 12
  const squeeze = pts => {
    const out = Float64Array.from(pts)
    for (let i = 1; i < out.length; i += 2) {
      if (out[i] > barTop) out[i] = barTop + (out[i] - barTop) * scale
      else if (out[i] < barBot) out[i] = barBot - (barBot - out[i]) * scale
    }
    return out
  }
  return derived(part, part.contours.map(c => ({ ...c, light: squeeze(c.light), heavy: squeeze(c.heavy ?? c.light) })))
}

function jyuGrass(composer, spec, room) {
  const preferred = !composer.disabledRules?.has('yu-specimen') && !composer.excluded(spec.grass) && composer.glyph(spec.grass)
  const rawGrass = preferred || (!composer.excluded('卄') && composer.glyph('卄'))
  if (!rawGrass) return null
  const grass = shortenGrassStems(rawGrass, spec.stemScale)
  return {
    ...placed(grass, grass.box, room, partInk(grass), `glyph ${preferred ? spec.grass : '卄'}`, spec.grassWeight),
    fixed: true,
  }
}

// The two corners can be written in either order. Only the shared frame
// comes from 与. The lower-left operand still owns its entire subtree.
export function jyuCorners(composer, run, region, lower) {
  const spec = JYU_HOOK_SPECS[composer.fontStyle]
  if (!spec || composer.excluded('一') || composer.forced('一')) return null
  const parts = jyuFrame(composer, region, true)
  if (parts?.length !== 2) return null
  const [frame, bar] = parts
  const grass = lower.child === '卄' && !composer.excluded('卄') && !composer.forced('卄')
  lower.room = mapped(grass ? spec.grassBox : spec.lowerBox ?? spec.grassBox, [0, -120, 1000, 880], region)
  if (grass) {
    lower.part = jyuGrass(composer, spec, lower.room)
  }
  const upper = run.slots.find(s => s.op === '⿺')
  upper.room = bar.target
  upper.part = bar
  frame.sharedFrame = bar.sharedFrame = 'yu-stroke-frame'
  if (lower.part) lower.part.sharedFrame = frame.sharedFrame
  return { ...run, frame }
}

function jyuHookParts(composer, region) {
  const spec = JYU_HOOK_SPECS[composer.fontStyle]
  if (!spec) return null
  const grass = jyuGrass(composer, spec, mapped(spec.grassBox, [0, -120, 1000, 880], region))
  const frame = jyuFrame(composer, region, composer.separate)
  return grass && frame ? [...frame, grass] : null
}

function jyuFrame(composer, region, split) {
  const spec = JYU_HOOK_SPECS[composer.fontStyle]
  if (!spec) return null
  const toRegion = box => mapped(box, [0, -120, 1000, 880], region)
  if (spec.useStrokes) {
    const hook = composer.glyph('㇉'), bar = composer.glyph('一')
    if (!hook || !bar) return null
    return [
      { ...placed(hook, hook.box, toRegion(spec.hookBox), partInk(hook), 'glyph ㇉', [0, 0]), fixed: true },
      { ...placed(bar, bar.box, toRegion(spec.barBox), partInk(bar), 'glyph 一', [0, 0]), fixed: true },
    ]
  }
  if (composer.excluded('与')) return null
  const yu = composer.glyph('与')
  if (!yu || yu.contours.length <= Math.max(...spec.hookContours, ...(spec.barContours ?? [0]))) return null
  const frameContours = [...spec.hookContours, ...(spec.barContours ?? [])].map(i => yu.contours[i])
  const framePart = derived(yu, frameContours)
  const frameTarget = toRegion(spec.yuBox)
  let hook, bar
  if (spec.barContours) {
    const contours = composer.glyphRecord('与')?.p
    if (!contours || outlineDigest(contours) !== spec.digest) return null
    hook = derived(yu, spec.hookContours.map(i => yu.contours[i]))
    bar = derived(yu, spec.barContours.map(i => yu.contours[i]))
  } else if (split && spec.barRun) {
    const [index] = spec.hookContours
    const record = composer.glyphRecord('与')
    if (!record?.p?.[index] || contourDigest(record.p[index]) !== spec.digest) return null
    const [start, end] = spec.barRun
    // The upper 一 joins the upright at both ends of this contour run. Keep the
    // original closing edge when the rest of the hook crosses the start point.
    bar = derived(yu, [reconnectStroke(yu.contours, [[index, start, end]])])
    hook = derived(yu, [reconnectStroke(yu.contours, [[index, end, Infinity], [index, 0, start]])])
  }
  if (bar) {
    return [
      { ...placed(hook, hook.box, mapped(hook.box, framePart.box, frameTarget), partInk(hook), '㇉ from 与', [0, 0]), fixed: true },
      { ...placed(bar, bar.box, mapped(bar.box, framePart.box, frameTarget), partInk(bar), '一 from 与', [0, 0]), fixed: true },
    ]
  }
  return [
    { ...placed(framePart, framePart.box, frameTarget, partInk(framePart), '⿺㇉一 from 与', [0, 0]), fixed: true },
  ]
}

const BIANG_IDS = '⿺辶⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心'
export const BIANG_INTERIOR_IDS = new Set([
  '⿳穴⿲月⿱𮘎⿰長𮪉刂心',
  '⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心',
  '⿳穴⿲月⿱⿲幺言幺⿲長馬長刂心',
])
const PEN_BIANG_DIGEST = '10b10d410edde49684b16396b8233c5b95779be82602ad8a10f49bb17c069f78'
const PEN_BIANG_CUTS = [[28, 30], [27, 29], [24, 25, 26], [16], [18], [3, 4, 5, 6, 7, 15],
  [2, 8, 9, 10, 11, 12, 13, 14], [17], [0], [1, 23], [19, 20, 21, 22]]

// Full-em face-space cells and growth-direction-aware stroke weights for brush faces that lack
// a native 𰻞 glyph (Zhuque FangSong and TW-Kai, plus fallback when Pen's 𰻞 is excluded).
const BIANG_BRUSH_SPECS = {
  fangsong: {
    cells: [
      ['辶', [26, -80, 974, 745]],
      ['穴', [318, 668, 960, 855]],
      ['月', [314, 244, 434, 650]],
      ['幺', [444, 464, 570, 658]],
      ['長', [442, 232, 572, 454]],
      ['言', [576, 464, 706, 708]],
      ['馬', [580, 234, 710, 456]],
      ['幺', [720, 464, 842, 658]],
      ['長', [718, 232, 844, 454]],
      ['刂', [854, 230, 956, 652]],
      ['心', [334, 96, 952, 218]],
    ],
    weights: [
      [-0.22, -0.22],
      [0.45, 1.10],
      [1.30, 0.55],
      [1.25, 1.00],
      [1.25, 0.95],
      [1.30, 0.95],
      [1.25, 0.95],
      [1.25, 1.00],
      [1.25, 0.95],
      [1.20, 0.50],
      [0.55, 1.15],
    ],
  },
  regular: {
    cells: [
      ['辶', [32, -78, 968, 755]],
      ['穴', [286, 666, 958, 855]],
      ['月', [268, 246, 398, 650]],
      ['幺', [410, 466, 544, 658]],
      ['長', [408, 236, 546, 456]],
      ['言', [550, 466, 690, 708]],
      ['馬', [554, 238, 694, 458]],
      ['幺', [706, 466, 836, 658]],
      ['長', [704, 236, 838, 456]],
      ['刂', [848, 234, 956, 652]],
      ['心', [320, 114, 952, 226]],
    ],
    weights: [
      [-0.22, -0.22],
      [0.50, 1.15],
      [1.35, 0.65],
      [1.25, 1.00],
      [1.25, 1.00],
      [1.30, 1.00],
      [1.25, 1.00],
      [1.25, 1.00],
      [1.25, 1.00],
      [1.30, 0.55],
      [0.60, 1.20],
    ],
  },
}

function biangBrushParts(composer, region) {
  const spec = BIANG_BRUSH_SPECS[composer.fontStyle] ?? BIANG_BRUSH_SPECS.regular
  const face = composer.face
  let frame = region
  if (face) {
    const fw = face[2] - face[0], fh = face[3] - face[1]
    const rw = region[2] - region[0], rh = region[3] - region[1]
    const leftInset = region[0] > face[0] + 0.02 * fw ? 0.05 * rw : 0
    const topInset = region[3] < face[3] - 0.02 * fh ? 0.04 * rh : 0
    if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
  }
  const parts = []
  for (let i = 0; i < spec.cells.length; i++) {
    const [ch, box] = spec.cells[i]
    if (composer.excluded(ch)) return null
    const glyph = composer.glyph(ch)
    if (!glyph) return null
    const base = placed(glyph, glyph.box, mapped(box, composer.C.face, frame), partInk(glyph), `glyph ${ch}`)
    const dir = growthDirection(base)
    const [wx, wy] = spec.weights[i]
    parts.push({ ...base, weight: [dir * wx, dir * wy], fixed: true })
  }
  return parts
}

const NOM_SLASHES_IDS = '⿴𰀪⺀'

// Verified 4-contour native 𫜵 splits ([slashes, dots]) so separate: true matches native 𫜵.
const NOM_NATIVE_CUTS = {
  sans: { digest: 'e6f8ee7b2b8c00ba6fa96c1e1b195aa569019f95dffdf928d8fd35a25578ce4d', cuts: [[0, 1], [2, 3]] },
  serif: { digest: '6b90ceddeec6974417a19f212948eaba3a156ca2799203e542ff3dfc0cd51555', cuts: [[3, 0], [1, 2]] },
  woodblock: { digest: '91c88a6a075dbffb44a56a7f8d4ceac5ba8fd6993d29a40c75f2e8ff361edfac', cuts: [[3, 2], [1, 0]] },
  'pen-writing': { digest: '41b43b1354837e4651660716ca0afc765f88ba26a469dd24d46b0be6f46657e4', cuts: [[3, 2], [0, 1]] },
}

// Per-face 𫜵 layout for FangSong and Regular: natural-aspect 彡 slashes framing ⺀ parallel dots.
const NOM_SLASHES_SPECS = {
  fangsong: {
    sanDigest: 'c7a877801a49e4366e576bfa213413bd93bcd85de0bb44fe8d31b6e9dbfbb33f',
    dotsDigest: null,
    slashes: [
      { source: '彡', contour: 1, box: [75, 465, 765, 860], weight: [-0.22, -0.22] },
      { source: '彡', contour: 0, box: [80, -85, 950, 585], weight: [-0.28, -0.28] },
    ],
    dots: [
      { contour: 1, box: [425, 360, 665, 540], weight: [0.30, 0.30] },
      { contour: 0, box: [205, 185, 460, 370], weight: [0.30, 0.30] },
    ],
  },
  regular: {
    sanDigest: '70c4ce24513a01606667bfa0a4a47821af49d1cf609840de1ef9202852cbc16a',
    dotsDigest: null,
    slashes: [
      { source: '彡', contour: 2, box: [55, 475, 765, 880], weight: [-0.38, -0.38] },
      { source: '彡', contour: 2, box: [60, -95, 965, 585], weight: [-0.42, -0.42] },
    ],
    dots: [
      { contour: 1, box: [425, 355, 675, 535], weight: [0.25, 0.25] },
      { contour: 0, box: [205, 185, 465, 370], weight: [0.25, 0.25] },
    ],
  },
}

function nomSlashesParts(composer, region) {
  const nativeSpec = NOM_NATIVE_CUTS[composer.fontStyle]
  if (nativeSpec) {
    if (composer.excluded('𫜵')) return null
    const rec = composer.glyphRecord('𫜵')
    if (!rec || hexOf(JSON.stringify(rec.p)) !== nativeSpec.digest) return null
    const glyph = partOf(rec)
    return nativeSpec.cuts.map(indices => {
      const cut = derived(glyph, indices.map(i => glyph.contours[i]))
      return { ...placed(cut, cut.box, mapped(cut.box, composer.C.face, region), partInk(cut), 'host 𫜵'), fixed: true }
    })
  }
  const spec = NOM_SLASHES_SPECS[composer.fontStyle]
  if (!spec) return null
  const dotsRec = !composer.excluded('⺀') && composer.glyphRecord('⺀')
  const dotsDonor = dotsRec && dotsRec.p?.length === 2 ? partOf(dotsRec) : null
  const fallbackDot = !composer.excluded('丶') ? composer.glyph('丶') : null
  if (!dotsDonor && !fallbackDot) return null
  const sanRec = !composer.excluded('彡') && composer.glyphRecord('彡')
  const sanDonor = sanRec && hexOf(JSON.stringify(sanRec.p)) === spec.sanDigest ? partOf(sanRec) : null
  const emBox = [0, -120, 1000, 880]
  const placeWeighted = (glyph, box, origin, [wx, wy]) => {
    const base = placed(glyph, glyph.box, mapped(box, emBox, region), partInk(glyph), origin)
    const dir = (wx || wy) ? growthDirection(base) : 1
    return { ...base, weight: [dir * wx, dir * wy], fixed: true }
  }
  const slashPieces = []
  for (const item of spec.slashes) {
    let glyph = null, origin = `glyph ${item.source}`
    if (item.source === '彡' && sanDonor && sanDonor.contours[item.contour]) {
      glyph = derived(sanDonor, [sanDonor.contours[item.contour]])
      origin = 'host 彡'
    } else if (!composer.excluded('㇒')) {
      glyph = composer.glyph('㇒')
      origin = 'glyph ㇒'
    } else if (!composer.excluded('丿')) {
      glyph = composer.glyph('丿')
      origin = 'glyph 丿'
    }
    if (!glyph) return null
    slashPieces.push(placeWeighted(glyph, item.box, origin, item.weight))
  }
  const dotPieces = spec.dots.map(item => {
    const glyph = dotsDonor ? derived(dotsDonor, [dotsDonor.contours[item.contour]]) : fallbackDot
    return placeWeighted(glyph, item.box, dotsDonor ? 'glyph ⺀' : 'glyph 丶', item.weight)
  })
  const slashOrigin = slashPieces.every(p => p.origin === 'host 彡') ? 'host 彡' : 'components ㇒㇒'
  return [
    joinedDrawing(slashPieces, slashOrigin),
    joinedDrawing(dotPieces, dotsDonor ? 'glyph ⺀' : 'components 丶丶'),
  ]
}

const BIANG_INTERIOR_COMPACT = '⿳穴⿲月⿱𮘎⿰長𮪉刂心'
const BIANG_INTERIOR_ROWS = '⿳穴⿲月⿱⿲幺言幺⿲長馬長刂心'

export function biangInteriorParts(composer, region, spelling = '') {
  if (composer.excluded('𰻞')) return null
  const style = composer.fontStyle
  let ten = null
  if (style === 'sans' || style === 'serif') {
    const parts = componentParts(BIANG_IDS, undefined, style, false, composer.exclude)
    if (!parts || parts.length < 2) return null
    const interior = parts.slice(1)
    const srcBox = union(interior.map(p => p.target))
    ten = interior.map(p => ({ ...p, target: mapped(p.target, srcBox, region), fixed: true }))
  } else if (style === 'pen-writing') {
    const native = composer.glyphRecord('𰻞')
    if (native && outlineDigest(native.p) === PEN_BIANG_DIGEST) {
      const glyph = partOf(native)
      const cuts = PEN_BIANG_CUTS.slice(1).map(indices => derived(glyph, indices.map(i => glyph.contours[i])))
      const srcBox = union(cuts.map(c => c.box))
      ten = cuts.map(cut => ({ ...placed(cut, cut.box, mapped(cut.box, srcBox, region), partInk(cut), 'host 𰻞'), fixed: true }))
    }
  }
  if (!ten && (style === 'fangsong' || style === 'regular' || style === 'pen-writing')) {
    const spec = BIANG_BRUSH_SPECS[style] ?? BIANG_BRUSH_SPECS.regular
    const interiorCells = spec.cells.slice(1)
    const srcBox = union(interiorCells.map(([, box]) => box))
    const parts = []
    for (let i = 0; i < interiorCells.length; i++) {
      const [ch, box] = interiorCells[i]
      if (composer.excluded(ch)) return null
      const glyph = composer.glyph(ch)
      if (!glyph) return null
      const base = placed(glyph, glyph.box, mapped(box, srcBox, region), partInk(glyph), `glyph ${ch}`)
      const dir = growthDirection(base)
      const [wx, wy] = spec.weights[i + 1]
      parts.push({ ...base, weight: [dir * wx, dir * wy], fixed: true })
    }
    ten = parts
  }
  if (!ten) return null
  if (spelling === BIANG_INTERIOR_ROWS) {
    // Rows-first 10-leaf order: 穴, 月, 幺, 言, 幺, 長, 馬, 長, 刂, 心.
    return [ten[0], ten[1], ten[2], ten[4], ten[6], ten[3], ten[5], ten[7], ten[8], ten[9]]
  }
  if (spelling !== BIANG_INTERIOR_COMPACT) return ten
  // Compact 7-leaf order: 穴, 月, 𮘎 (幺+言+幺), 長, 𮪉 (馬+長), 刂, 心.
  return [
    ten[0],
    ten[1],
    joinedDrawing([ten[2], ten[4], ten[6]], 'components 幺言幺'),
    ten[3],
    joinedDrawing([ten[5], ten[7]], 'components 馬長'),
    ten[8],
    ten[9],
  ]
}

export function specimenParts(composer, node, region, keyOf) {
  if (Array.isArray(node) && BIANG_INTERIOR_IDS.has(keyOf(node))) {
    return biangInteriorParts(composer, region, keyOf(node))
  }
  const cells = specimenFor(node, composer.fontStyle, keyOf)
  if (!cells) return null
  for (const ch of node.flat(Infinity)) if (composer.excluded(ch)) return null
  if (keyOf(node) === NOM_SLASHES_IDS) return nomSlashesParts(composer, region)
  if (keyOf(node) === BIANG_IDS) {
    if (composer.fontStyle === 'pen-writing' && !composer.excluded('𰻞')) {
      // Eleven disjoint sets cover all 31 contours of the font's own 𰻞, including the counters.
      const native = composer.glyphRecord('𰻞')
      if (native && outlineDigest(native.p) === PEN_BIANG_DIGEST) {
        const glyph = partOf(native)
        return PEN_BIANG_CUTS.map(indices => {
          const cut = derived(glyph, indices.map(i => glyph.contours[i]))
          return { ...placed(cut, cut.box, mapped(cut.box, composer.C.face, region),
            partInk(cut), 'host 𰻞'), fixed: true }
        })
      }
    }
    return biangBrushParts(composer, region)
  }
  if (keyOf(node) === '⿹⿺㇉一卄') return composer.ruleOn('yu-specimen') ? jyuHookParts(composer, region) : null
  const out = []
  for (const cell of cells) {
    const pieces = []
    for (const [ch, box, donor, cellWeight] of cell) {
      if (composer.excluded(ch)) return null
      const record = donor && !composer.excluded(donor.host) ? composer.glyphRecord(donor.host) : null
      const useCut = record?.v === 1 && outlineDigest(record.p) === donor.digest
      const parent = useCut ? partOf(record) : null
      const glyph = parent ? derived(parent, donor.indices.map(i => parent.contours[i])) : composer.glyph(ch)
      if (!glyph) return null
      const weight = cellWeight ?? [0, 0]
      pieces.push({ ...placed(glyph, glyph.box, mapped(parent ? box : donor?.fallbackBox ?? box, [0, -120, 1000, 880], region),
        partInk(glyph), parent ? `${ch} from ${donor.host}` : `glyph ${ch}`, weight), fixed: true })
    }
    const origin = cell.some(([, , donor]) => donor)
      ? pieces.map(p => p.origin).join(' + ')
      : `components ${cell.map(([ch]) => ch).join('')}`
    out.push(pieces.length === 1 ? pieces[0] : joinedDrawing(pieces, origin))
  }
  return out
}
