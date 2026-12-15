// @ts-nocheck: the corrections move placed parts, whose contours are the geometry module’s arrays.
// Corrections for a component the font draws as a cut, where a stroke of one operand runs into
// another, a bar is longer than the pair it belongs to, or a dot is taken from a 捺. Each names the
// description it corrects, the SHA-256 outlines of the glyphs it was read against, and the parts it
// changes; an export drawing other outlines keeps the font's cut. The parts are plain placed pieces,
// so the corrections work wherever the description is drawn, at any depth.
import { contourSections, cutContours, derived, drawnBox, fill, fitted, groupRings, joinedDrawing, makePart, mapped, partOf, placed, pointsBox, targetFor, union } from './geometry.js'
import { hexOf } from './sha256.js'
import { nativeStroke } from './stroke-donors.js'
import { penGrassKu } from './grass-ku.js'

// Interpolation factors for the hosted 口 outlines when fitted beside 乎.
const mouthWeights = {
  sans: ['412b5a81c5efb7a5f824853645e81e3aea284eb92b129004596757cdba72cc17', 1.5],
  serif: ['dde421f19453a0eee88caff584e339a24fd70d66f40710f20349f3294afab006', 1.3],
  fangsong: ['e6685a3625d9c79a9f80323a1a4aa9fe41a9abbefce6d69ecc42ce06b27d045d', 1.65],
  'pen-writing': ['068b4bb60a0c0088ab291df86718480e499001dddeb79758e9e1054ddf3104af', -1.4],
}

/** The scale a placed part is drawn at, along x and y. */
const scaleOf = part => [(part.target[2] - part.target[0]) / Math.max(part.source[2] - part.source[0], 1),
  (part.target[3] - part.target[1]) / Math.max(part.source[3] - part.source[1], 1)]

/** A contour's box where the part is drawn: target units, y up. */
function boxIn(part, contour) {
  const [sx, sy] = scaleOf(part), b = pointsBox(contour.light), t = part.target, s = part.source
  return [t[0] + (b[0] - s[0]) * sx, t[1] + (b[1] - s[1]) * sy, t[0] + (b[2] - s[0]) * sx, t[1] + (b[3] - s[1]) * sy]
}
const boxOf = part => {
  const boxes = part.part.contours.map(contour => boxIn(part, contour))
  return [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])),
    Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]
}
/** Fit a replacement to the visible edges of the final placed outline, before parent flips. */
function fitInk(revised, original) {
  if (original.fixed || original.cut) return {}
  const ink = p => union(groupRings([{ ...p, flips: undefined }], 24).map(pointsBox))
  return { ...revised, target: mapped(revised.target, ink(revised), ink(original)) }
}

const widthOf = box => box[2] - box[0]
const heightOf = box => box[3] - box[1]
const centreX = box => (box[0] + box[2]) / 2
const centreY = box => (box[1] + box[3]) / 2

/** Close the gap after 忄 without stretching its dots or the neighbouring glyph. */
function heartColumnSpacing(parts, composer) {
  if (parts.length !== 2 || !['fangsong', 'regular', 'pen-writing', 'woodblock'].includes(composer.fontStyle)) return parts
  const [heart, body] = parts, frame = union([heart.target, body.target])
  const move = Math.max(0, (body.target[0] - heart.target[2] - .022 * widthOf(frame)) / 2)
  return parts.map((part, i) => ({ ...part, target: part.target.map((v, axis) => axis % 2 ? v : v + (i ? -move : move)) }))
}

/** The part drawn from `origin`, where a description drew it so. */
const partFrom = (parts, origin) => parts.find(part => part.origin === origin)

/** The contours of a part as wide horizontals, by the box each is drawn in: bars of a glyph. */
function barsOf(part) {
  const width = widthOf(boxOf(part))
  return part.part.contours.map((contour, index) => ({ index, box: boxIn(part, contour) }))
    .filter(({ box }) => widthOf(box) > 0.5 * width && heightOf(box) < 0.2 * widthOf(box))
    .sort((a, b) => a.box[1] - b.box[1])
}

/** The median and minimum vertical gap between an upper and a lower group's rings inside `box`. */
function verticalGap(upper, lower, box, size = 200) {
  const a = fill(upper, size, box), b = fill(lower, size, box), gaps = []
  for (let col = 0; col < size; col++) {
    let lastA = -1, firstB = -1
    for (let row = 0; row < size; row++) {
      const i = row * size + col
      if (a[i]) lastA = row
      if (b[i] && firstB < 0) firstB = row
    }
    if (lastA >= 0 && firstB >= 0) gaps.push(firstB - lastA)
  }
  if (!gaps.length) return null
  gaps.sort((x, y) => x - y)
  const n = gaps.length, mid = n >> 1, scale = (box[3] - box[1]) / size
  const median = n % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2
  return { median: median * scale, min: gaps[0] * scale }
}

/** Fit 工 into a shallow row by shortening its stem between the two brush strokes. */
function shortenGong(placedGong, gong, mouthWidth) {
  const { target } = placedGong
  const box = gong.box, fullHeight = heightOf(box)
  const sx = widthOf(target) / widthOf(box)
  const sy = Math.min(sx, mouthWidth / gong.contours[0].width[1])
  const height = Math.min(fullHeight, heightOf(target) / sy)
  if (!(height > 0 && height < fullHeight)) return { ...placedGong, part: gong, source: box, target }
  // Each crossbar, including its brush tip, occupies the outer 18% of the native outline.
  const end = Math.min(fullHeight * 0.18, height * 0.45)
  // The lower bar rises about 1 in 20. Scale its thickness about that incline.
  const shear = 0.05 * (sx / sy - 1)
  const cx = centreX(box)
  const contours = gong.contours.map(contour => {
    const light = contour.light.slice(), heavy = contour.heavy.slice()
    for (let i = 1; i < light.length; i += 2) {
      const alongStem = (light[i] - box[1] - end) / (fullHeight - 2 * end)
      const shift = (fullHeight - height) * Math.max(0, Math.min(1, alongStem))
      light[i] += shear * (light[i - 1] - cx) - shift
      heavy[i] += shear * (heavy[i - 1] - cx) - shift
    }
    return { ...contour, light, heavy }
  })
  const source = [box[0], box[1], box[2], box[1] + height]
  return { ...placedGong, part: { ...gong, contours, box: source }, source, target }
}

/** The lowest edge of a part's wide ink: its lowest bar, under any thin stroke that runs past it. */
function wideBottom(part) {
  const width = widthOf(boxOf(part))
  const boxes = part.part.contours.map(contour => boxIn(part, contour)).filter(box => widthOf(box) > 0.5 * width)
  return boxes.length ? Math.min(...boxes.map(box => box[1])) : boxOf(part)[1]
}

/** Where a vertical line at `x` crosses a part's outlines, in its own units: the highest crossing
 *  below `limit`, or null. */
function topEdgeBelow(part, x, limit) {
  let high = null
  for (const contour of part.part.contours) {
    const light = contour.light, n = light.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = light[i * 2], y1 = light[i * 2 + 1], x2 = light[j * 2], y2 = light[j * 2 + 1]
      if (x1 === x2 || (x1 - x) * (x2 - x) > 0) continue
      const y = y1 + (y2 - y1) * (x - x1) / (x2 - x1)
      if (y < limit && (high === null || y > high)) high = y
    }
  }
  return high
}

/** Where a horizontal line at `y` runs through a part's ink, in its own units: [left, right] spans
 *  of the light master, or of the `heavy` one. */
function inkAcross(part, y, heavy = false) {
  const xs = []
  for (const contour of part.part.contours) {
    const points = heavy ? contour.heavy ?? contour.light : contour.light, n = points.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = points[i * 2], y1 = points[i * 2 + 1], x2 = points[j * 2], y2 = points[j * 2 + 1]
      if (y1 === y2 || (y1 - y) * (y2 - y) > 0) continue
      xs.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1))
    }
  }
  xs.sort((a, b) => a - b)
  return Array.from({ length: Math.floor(xs.length / 2) }, (_, i) => [xs[i * 2], xs[i * 2 + 1]])
}

/** The one stroke a horizontal line crosses `up` of the way up a part, in its own units: its left
 *  edge, width and middle, or null where the line crosses no ink or several strokes. */
function strokeAt(part, up, heavy = false) {
  const spans = inkAcross(part, part.source[1] + up * heightOf(part.source), heavy)
  if (spans.length !== 1) return null
  const [left, right] = spans[0]
  return { left, width: right - left, middle: (left + right) / 2 }
}

/** `part` narrowed to `width` of its own units by drawing in the ink left of `from`: what stands
 *  right of `from` keeps its shape, and the scale falls away evenly leftwards from there, so a
 *  sweeping stroke turns tighter without a corner. The ink left of `from` keeps at least 30% of its
 *  extent. The part's source becomes the narrowed outline's box. */
function drawnIn(part, from, width) {
  const [x0, y0, x1, y1] = part.source, room = from - x0
  const mean = Math.max(0.3, (width - (x1 - from)) / room)
  if (!(room > 0) || mean >= 1) return part
  const end = Math.max(2 * mean - 1, mean / 2), start = 2 * mean - end
  const across = (/** @type {number} */ x) => {
    const t = from - x
    return t <= 0 ? x : from - (t <= room ? start * t + (end - start) * t * t / (2 * room) : mean * room + end * (t - room))
  }
  const contours = part.part.contours.map(contour => {
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
    for (let i = 0; i < light.length; i += 2) { light[i] = across(light[i]); heavy[i] = across(heavy[i]) }
    return { ...contour, light, heavy }
  })
  const source = [from - mean * room, y0, x1, y1]
  return { ...revised(part, contours, source.slice()), source }
}

/** 止's strokes in its own units, read from the points of its outline however the face splits it
 *  into contours: the stem's edges (the ink nearest its head, just below the head), the base's top
 *  between the left stroke and the stem, the right bar's span and the left stroke's top. Null for
 *  an outline without them. */
function stopLayout(part) {
  const points = part.part.contours.flatMap(({ light }) => Array.from({ length: light.length / 2 }, (_, i) => [light[i * 2], light[i * 2 + 1]]))
  const [x0, y0, x1, y1] = pointsBox(points.flat()), width = x1 - x0, height = y1 - y0
  const head = points.filter(([, y]) => y > y0 + 0.85 * height)
  if (!head.length) return null
  const headX = head.reduce((sum, [x]) => sum + x, 0) / head.length, away = ([l, r]) => Math.max(l - headX, headX - r, 0)
  const span = inkAcross(part, y0 + 0.8 * height).sort((a, b) => away(a) - away(b))[0]
  if (!span) return null
  const stem = (span[0] + span[1]) / 2
  const right = points.filter(([x, y]) => x > stem + 0.1 * width && y > y0 + 0.2 * height && y < y0 + 0.8 * height)
  const left = points.filter(([x, y]) => x < stem - 0.1 * width && y > y0 + 0.3 * height)
  if (!right.length || !left.length) return null
  const between = (Math.max(...left.map(([x]) => x)) + span[0]) / 2
  const baseTop = topEdgeBelow(part, between, y0 + 0.2 * height)
  if (baseTop === null) return null
  return { stem, width, baseTop, bar: [Math.min(...right.map(([, y]) => y)), Math.max(...right.map(([, y]) => y))], leftTop: Math.max(...left.map(([, y]) => y)) }
}

/** `part` with every point moved along y by `move(x, y, box)`, in the part's own units; `box` is
 *  the box of the point's contour. */
function shifted(part, move) {
  const contours = part.part.contours.map(contour => {
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light), box = pointsBox(contour.light)
    for (let i = 0; i < light.length; i += 2) {
      const dy = move(light[i], light[i + 1], box)
      light[i + 1] += dy
      heavy[i + 1] += dy
    }
    return { ...contour, light, heavy }
  })
  return revised(part, contours)
}

/** A part with some contours replaced; the part's flags stay, and its box unless `box` is given. */
function revised(part, contours, box = part.part.box.slice()) {
  const out = derived(part.part, contours, box)
  if (part.fixed) out.fixed = true
  if (part.strokes) out.strokes = part.strokes
  return { ...part, part: out }
}

/** `part` with the named contours' top (y above `yTarget`) cut off at that height. */
export function clippedAbove(part, indices, yTarget) {
  const [, sy] = scaleOf(part)
  const y = part.source[1] + (yTarget - part.target[1]) / sy
  const contours = part.part.contours.slice()
  for (const index of indices) {
    const contour = contours[index]
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
    for (let i = 1; i < light.length; i += 2) {
      if (light[i] > y) light[i] = y
      if (heavy[i] > y) heavy[i] = y
    }
    contours[index] = { ...contour, light, heavy }
  }
  return revised(part, contours)
}

/** `part` with the named contours lowered by `drop` in the target, along y, keeping their columns;
 *  a negative `drop` raises them. */
export function lowered(part, indices, drop) {
  const [, sy] = scaleOf(part)
  if (!drop || !(sy > 0)) return part
  const contours = part.part.contours.slice()
  for (const index of indices) {
    const contour = contours[index]
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
    for (let i = 1; i < light.length; i += 2) {
      light[i] = light[i] - drop / sy
      heavy[i] = heavy[i] - drop / sy
    }
    contours[index] = { ...contour, light, heavy }
  }
  return revised(part, contours)
}

/** `part` with the named contours' height changed about their centre, along y. */
export function heightened(part, indices, factor) {
  const contours = part.part.contours.slice()
  for (const index of indices) {
    const contour = contours[index], box = pointsBox(contour.light), middle = (box[1] + box[3]) / 2
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
    for (let i = 1; i < light.length; i += 2) {
      light[i] = middle + (light[i] - middle) * factor
      heavy[i] = middle + (heavy[i] - middle) * factor
    }
    contours[index] = { ...contour, light, heavy }
  }
  return revised(part, contours)
}

/** `part` with the named contour moved to span `from`–`to` in the target, along x, keeping its rows. */
export function respanned(part, index, from, to) {
  const [sx] = scaleOf(part), contour = part.part.contours[index]
  const box = pointsBox(contour.light)
  const at = part.source[0] + (from - part.target[0]) / sx
  const scale = ((to - from) / sx) / Math.max(box[2] - box[0], 1)
  const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
  for (let i = 0; i < light.length; i += 2) {
    light[i] = at + (light[i] - box[0]) * scale
    heavy[i] = at + (heavy[i] - box[0]) * scale
  }
  const contours = part.part.contours.slice()
  contours[index] = { ...contour, light, heavy }
  return revised(part, contours)
}

/** `part` without the named contours. */
export function withoutContours(part, indices) {
  const drop = new Set(indices)
  return revised(part, part.part.contours.filter((_, index) => !drop.has(index)))
}

/** The 丶 glyph in `band`: at its own em size where that fits, as large as the band allows
 *  otherwise, standing on the band's bottom as a dot does. A cut of a 丶 that the font drew as a
 *  捺 (遝's lower dot) keeps the slash's shape; the glyph has the dot's. */
export function dotIn(composer, band) {
  const glyph = composer.glyph('丶')
  if (!glyph) return null
  const width = glyph.box[2] - glyph.box[0], height = glyph.box[3] - glyph.box[1]
  const face = composer.face
  const fit = Math.min((band[2] - band[0]) / width, (band[3] - band[1]) / height)
  const em = Math.min(face[2] - face[0], face[3] - face[1]) / 1000
  const scale = Math.min(fit, em), middle = (band[0] + band[2]) / 2
  const target = [middle - width * scale / 2, band[1], middle + width * scale / 2, band[1] + height * scale]
  return placed(glyph, glyph.box, target, composer.ink('丶'), 'dot 丶')
}

const GE_DONORS = {
  fangsong: {
    冂: '1540bc73b468535943737d402161078936ba09458e915935d0d5980e8f647576',
    丨: '5ee12cda66677f02028da080932fc19f68bd23c83e5d30d11cf5509060aca6ae',
    一: 'fd758feb7055a5bd8c8ff3a068c16e099fc23012b156b3c6004c45355f387531',
    儿: '7e1c56ed3c64c221cc3d624c48eb4488aeff55dc75bf884ddacdfe29a2e99098',
    丅: 'c855dc3aa69a0b863c3062a014e876708b73d2b3b213773f679529340d4dcbdf',
    十: 'ebfb2d357226098f7d3a9b935c7bebbadc5d33eff8def385a7af697e5b356e5c',
  },
  'pen-writing': {
    裔: '3618847597c0f20438df7a89dd8ffb72617473b2db94c7bf02abac85e8121f84',
    十: '9e08077059bd53942eeea0cac5093aa57af5219e9230e9b1125ba376d5a93b06',
  },
  regular: {
    丨: '8754b19618028b58ace33f249f09cebf8bda4fe3539ca2ee51ab00f936bd4632',
    儿: '7c510e94f82009f09bb08ab4e2132f37a7b2f2ccaf82e8f3091b21dc024267b4',
  },
}

/** Native outlines used by the full-height 𦉪 forms, including a standalone leaf. */
export function geFrameDonors(key, style) {
  if (style === 'fangsong' && key === '𦉪') return ['丨', '一', '儿']
  if (style === 'fangsong' && (key === '⿵𦉪丅' || key === '⿵𦉪十')) {
    return ['冂', '儿', key.endsWith('丅') ? '丅' : '十']
  }
  if (style === 'regular' && key === '𦉪') return ['丨', '儿']
  return style === 'pen-writing' && key === '⿵𦉪十' ? ['裔', '十'] : []
}

/** The native frame fills its local face; inner strokes keep their weight after compression. */
export function geFrameParts(composer, key, region) {
  const style = composer.fontStyle, donors = geFrameDonors(key, style)
  if (!donors.length || ['𦉪', ...donors].some(ch => composer.excluded(ch))) return null
  if (!matches({ glyphs: Object.fromEntries(donors.map(ch => [ch, GE_DONORS[style][ch]])) }, composer)) return null
  if (composer.ruleOn && !composer.ruleOn('component-fixes', `component-fixes:${key}`)) return null
  const glyphs = donors.map(ch => composer.glyph(ch))
  if (glyphs.some(glyph => !glyph)) return null
  const put = (glyph, ch, slot, weight = [0, 0]) => {
    const base = placed(glyph, glyph.box, mapped(slot, [0, 0, 1, 1], region), composer.ink(ch), `glyph ${ch}`)
    const dir = weight.some(Boolean) ? growthDirection(base) : 1
    const weighted = { ...base, weight: weight.map(w => w * dir) }
    return { ...weighted, ...fitInk(weighted, base), fixed: true }
  }
  let outer, inner
  if (key === '𦉪' && style === 'fangsong') {
    // Compose standalone FangSong 𦉪 from upright native 丨, 一, 丨, and 儿 strokes.
    const [shu, bar, legs] = glyphs
    const left = put(shu, '丨', [0.05, 0.04, 0.17, 0.94])
    const top = put(bar, '一', [0.06, 0.82, 0.96, 0.96])
    const right = put(shu, '丨', [0.83, 0.04, 0.95, 0.92])
    top.sameLeaf = true
    right.sameLeaf = true
    outer = [left, top, right]
    const legBoxes = legs.contours.map(c => pointsBox(c.light))
    const leftIdx = legBoxes[0][0] <= legBoxes[1][0] ? 0 : 1
    const rightIdx = 1 - leftIdx
    const pie = put(derived(legs, [legs.contours[leftIdx]]), '儿', [0.18, 0.22, 0.44, 0.885], [0.45, 0.35])
    const wan = put(derived(legs, [legs.contours[rightIdx]]), '儿', [0.54, 0.24, 0.80, 0.90], [0.45, 0.35])
    pie.sameLeaf = true
    wan.sameLeaf = true
    outer.push(pie, wan)
    return outer
  }
  if (key === '𦉪' && style === 'regular') {
    // Compose standalone Regular 𦉪 from native unhooked 丨, ㇕, and balanced 儿 strokes.
    const zhe = nativeStroke('𠃍', style, ch => composer.glyphRecord(ch))
    if (!zhe) return null
    const [shu, legs] = glyphs
    const left = put(shu, '丨', [0.03, 0.06, 0.17, 0.925])
    const turn = put(zhe, '𠃍', [0.05, 0.05, 0.99, 0.98])
    turn.sameLeaf = true
    outer = [left, turn]
    const legBoxes = legs.contours.map(c => pointsBox(c.light))
    const leftIdx = legBoxes[0][0] <= legBoxes[1][0] ? 0 : 1
    const rightIdx = 1 - leftIdx
    const pie = put(derived(legs, [legs.contours[leftIdx]]), '儿', [0.15, 0.26, 0.43, 0.895], [0.25, 0.25])
    const wan = put(derived(legs, [legs.contours[rightIdx]]), '儿', [0.51, 0.27, 0.84, 0.90], [0.25, 0.25])
    pie.sameLeaf = true
    wan.sameLeaf = true
    outer.push(pie, wan)
    return outer
  }
  if (style === 'fangsong') {
    const [frame, legs, inside] = glyphs
    const legSlot = [0.14, 0.51, 0.82, 0.93]
    outer = [put(frame, '冂', [0, 0, 1, 1])]
    // Keep a channel between 十's head and 乚's upright. Both 儿 strokes join the lintel.
    for (const [i, contour] of legs.contours.entries()) {
      const slot = mapped(pointsBox(contour.light), legs.box, legSlot)
      if (i === 0) slot[0] += 0.04
      const leg = put(derived(legs, [contour]), '儿', slot, [0.65, 1.3])
      leg.sameLeaf = true
      outer.push(leg)
    }
    if (inside) {
      const cross = key.endsWith('十')
      inner = put(inside, cross ? '十' : '丅', cross ? [0.22, 0.13, 0.78, 0.62] : [0.22, 0.08, 0.78, 0.44], cross ? [0.8, 0.75] : [0.8, 1.65])
    }
  } else {
    const [yi, cross] = glyphs
    const frame = derived(yi, [yi.contours[1]])
    const sx = (region[2] - region[0]) / Math.max(frame.box[2] - frame.box[0], 1)
    const sy = (region[3] - region[1]) / Math.max(frame.box[3] - frame.box[1], 1)
    outer = [put(frame, '裔', [0, 0, 1, 1], [-Math.min(0.15, Math.max(0, sx - 1) * 0.22), -Math.min(0.22, Math.max(0, sy - 1) * 0.22)])]
    outer[0].origin = 'host 裔'
    inner = put(cross, '十', [0.22, 0.03, 0.78, 0.62], [1.25, 1.65])
  }
  if (!inner) return outer
  for (const p of outer) p.branch = [0]
  inner.branch = [1]
  if (composer.separate) {
    const group = { key }
    for (const p of [...outer, inner]) { p.rccGroup = group; p.rccLeaf = p === inner ? 1 : 0 }
  }
  return [...outer, inner]
}

// Per-face 廤 proportions and emboldening for ⿸庫𠮟 (广 + 車 over 口匕) in Woodblock (missing 𠮟)
// and FangSong (whose 𠮟 draws 口七); Sans, Serif, Regular, and Pen already compose 口匕 natively.
const KU_LAYOUTS = {
  woodblock: {
    cover: { box: [0.02, 0.01, 0.97, 0.99], weight: [0, 0] },
    car: { box: [0.25, 0.365, 0.94, 0.795], weight: [0.40, 0.95] },
    mouth: { box: [0.245, 0.035, 0.565, 0.31], weight: [1.05, 1.10] },
    dagger: { box: [0.60, 0.015, 0.945, 0.325], weight: [1.00, 1.00] },
  },
  fangsong: {
    cover: { box: [0.00, 0.00, 0.985, 0.99], weight: [0, 0] },
    car: { box: [0.305, 0.358, 0.945, 0.738], weight: [0.35, 0.95] },
    mouth: { box: [0.295, 0.02, 0.575, 0.295], weight: [1.00, 1.05] },
    dagger: { box: [0.605, 0.005, 0.945, 0.315], weight: [0.95, 0.85] },
  },
}

export const KU_ENCLOSURE_IDS = '⿸庫𠮟'
export const kuEnclosureDonors = (key, style) => key === KU_ENCLOSURE_IDS && Object.hasOwn(KU_LAYOUTS, style)
  ? ['广', '車', '口', '匕'] : []

// In 廤 the 广 and 車 are one written operand, with 𠮟 (口匕) on the lower row.
export function kuRows(region, style = 'fangsong') {
  const spec = KU_LAYOUTS[style] ?? KU_LAYOUTS.fangsong
  const target = box => mapped(box, [0, 0, 1, 1], region)
  return [target(spec.cover.box), target(spec.car.box), union([target(spec.mouth.box), target(spec.dagger.box)])]
}

export function kuEnclosureParts(composer, key, region) {
  const spec = key === KU_ENCLOSURE_IDS ? KU_LAYOUTS[composer.fontStyle] : null
  if (!spec || ['庫', '广', '車', '𠮟', '口', '匕'].some(ch => composer.excluded(ch))) return null
  const coverGlyph = composer.glyph('广'), carGlyph = composer.glyph('車')
  const mouthGlyph = composer.glyph('口'), daggerGlyph = composer.glyph('匕')
  if (!coverGlyph || !carGlyph || !mouthGlyph || !daggerGlyph) return null
  const target = box => mapped(box, [0, 0, 1, 1], region)
  const put = (glyph, ch, item) => {
    const piece = placed(glyph, glyph.box, target(item.box), composer.ink(ch), `glyph ${ch}`)
    const [wx, wy] = item.weight
    if (wx || wy) {
      const dir = growthDirection(piece)
      piece.weight = [wx * dir, wy * dir]
    }
    return piece
  }
  const cover = put(coverGlyph, '广', spec.cover)
  const car = put(carGlyph, '車', spec.car)
  const mouth = put(mouthGlyph, '口', spec.mouth)
  const dagger = put(daggerGlyph, '匕', spec.dagger)
  return [
    joinedDrawing([cover, car], '庫 广車'),
    joinedDrawing([mouth, dagger], '𠮟 口匕'),
  ]
}

const recordMatches = (composer, char, digest) => {
  const record = composer.glyphRecord(char)
  return Boolean(record && hexOf(JSON.stringify(record.p)) === digest)
}

// Nom Na Tong 5.20: the frame has a flat lintel at y=769..796 and its uprights
// enclose x=224..783. The projecting top-right serif is outside that opening.
const WOODBLOCK_GE = {
  '冂': '12f4eb06be4410ce914a879e1cb8c49bbc081d36a01c0eb6d87d652b80798820',
  '儿': '38f324d48a5bcc8dc6e6c26c45406911147692908197ab06aa5ee5ac6592fc28',
  '丅': '4ba00f77b061ad483d9ed2a48fbcd96f95f06183e83bbd54d1a754952e75211a',
  '十': 'e8f2d50a9a3343fcb2f451ef636f1a6dbc05bfe466fa1986424b356914bbfac0',
  '羔': 'af9ac70fc0d176db35187fe70cc88998650c4233f8f99887613d11a5ce9c013a',
  '口': '36f5303d3a183a5555edafba7e7edfc2af71596d6521319000f3fb065fd18f89',
}
const WOODBLOCK_GE_STACK = '⿱羔⿱口⿵𦉪十'
export function woodblockGeSources(key, style) {
  if (style !== 'woodblock') return []
  if (key === WOODBLOCK_GE_STACK || key === '⿳羔口⿵𦉪十') return ['羔', '口', '冂', '儿', '十']
  if (key === '𦉪') return ['冂', '儿']
  return key === '⿵𦉪丅' || key === '⿵𦉪十' ? ['冂', '儿', key.at(-1)] : []
}

/** Native Woodblock strokes, fitted together before enclosure layout or weight balancing. */
export function woodblockGeParts(composer, key, region) {
  const donors = woodblockGeSources(key, composer.fontStyle)
  if (!donors.length || [key, '𦉪', ...donors].some(ch => composer.excluded(ch))) return null
  if (composer.glyphRecord('𦉪')?.v === 1) return null
  // Read every record even during a partial load, so the loader discovers every missing donor.
  if (!donors.map(ch => recordMatches(composer, ch, WOODBLOCK_GE[ch])).every(Boolean)) return null
  const glyphs = Object.fromEntries(donors.map(ch => [ch, composer.glyph(ch)]))
  if (Object.values(glyphs).some(g => !g)) return null
  const unit = [0, 0, 1, 1]
  const put = (ch, target, weight = [0, 0]) => ({
    ...placed(glyphs[ch], glyphs[ch].box, target, composer.ink(ch), `glyph ${ch}`), fixed: true, weight,
  })
  const frameParts = (target, inside) => {
    const w = widthOf(target), h = heightOf(target)
    const axis = target[0] + (503.5 - 164) / 728 * w
    const frame = put('冂', target, [-0.20, 0])
    const legs = put('儿', [axis - (458 - 51) / 904 * 0.62 * w,
      target[1] + (inside ? 0.53 : 0.16) * h,
      axis + (955 - 458) / 904 * 0.62 * w, target[1] + 0.941 * h], [0.80, 0])
    legs.sameLeaf = true
    if (!inside) return [frame, legs]
    frame.branch = [0]; legs.branch = [0]
    const glyph = glyphs[inside], stem = inside === '十' ? 483 : 500
    const x0 = axis - (stem - glyph.box[0]) / widthOf(glyph.box) * 0.58 * w
    const cross = put(inside, [x0, target[1] + 0.04 * h, x0 + 0.58 * w,
      target[1] + (inside === '十' ? 0.66 : 0.505) * h], [0.60, 0])
    // Both flat bars stand at the same height below 儿. Map the stem independently
    // so 十 rises between the legs without lowering its bar or lengthening its foot.
    const knots = inside === '十' ? [-117, 477, 500, 885] : [-121, 759, 787, 838]
    const heights = [0.04, 0.45, 0.47, inside === '十' ? 0.66 : 0.505]
    const warp = points => points.map((v, i) => {
      if (!(i % 2)) return v
      const k = v <= knots[1] ? 0 : v <= knots[2] ? 1 : 2
      const y = heights[k] + (v - knots[k]) / (knots[k + 1] - knots[k]) * (heights[k + 1] - heights[k])
      return glyph.box[1] + (y - heights[0]) / (heights[3] - heights[0]) * heightOf(glyph.box)
    })
    cross.part = derived(glyph, glyph.contours.map(c => ({ ...c, light: warp(c.light), heavy: warp(c.heavy) })), glyph.box)
    cross.branch = [1]
    return [frame, legs, cross]
  }
  if (donors.includes('羔')) {
    const top = put('羔', mapped([0.10, 0.53, 0.90, 0.99], unit, region), [0, 0.45])
    const mouth = put('口', mapped([0.34, 0.39, 0.66, 0.52], unit, region), [0.35, 0.90])
    const mouthShift = (531 - 507.5) / 610 * widthOf(mouth.target)
    mouth.target = mouth.target.map((v, i) => i % 2 ? v : v + mouthShift)
    const footBox = mapped([0.10, 0, 0.90, 0.37], unit, region)
    // Center the opening, rather than its projecting serif, under the other bands.
    const dx = centreX(region) - (footBox[0] + (503.5 - 164) / 728 * widthOf(footBox))
    const foot = frameParts(footBox.map((v, i) => i % 2 ? v : v + dx), '十')
    for (const p of foot) p.weight[1] = 0.45
    const ternary = key.startsWith('⿳')
    top.branch = [0]; mouth.branch = ternary ? [1] : [1, 0]
    for (const p of foot) p.branch = [...(ternary ? [2] : [1, 1]), ...p.branch]
    return [top, mouth, ...foot]
  }
  const w = 0.93 * widthOf(region), h = heightOf(region)
  const x0 = centreX(region) - (503.5 - 164) / 728 * w
  return frameParts([x0, region[1] + 0.08 * h, x0 + w, region[3] - 0.08 * h], key === '𦉪' ? null : key.at(-1))
}

// Native whole glyphs stay together through weighting, then split into editable operands.
// Each tuple names the encoded character, exact outline digest and final 乙 contours.
const EUL_NATIVE = {
  'sans': {
    '⿱可乙': ['㐓', '1b5a5819ddec081bd1053a89edf522ac237c8c0f4079a75644e3af942730e439', [4, 5]],
    '⿱豆乙': ['㐙', 'ea904c973a2e1ad5ef1c266f4d5169afe113dd9ba7dc68fded4daec90c35bd41', [6, 7]],
    '⿱召乙': ['㐒', '5aecf973e8e72427b6cb0f738dd3fcf1c08a15ff632c103dcad6dbf1932e5f14', [5, 6]],
    '⿱覀乙': ['𰀽', 'ad246b9fd80b8dbc8844f5e1e3aed26636f76187e1342545a9da19ad9e590ec3', [1]],
  },
  'serif': {
    '⿱可乙': ['㐓', '57d71439effc77dacc6bad5459b681bf21ac167bfaf8d8cc9fbd171b47ac4488', [0, 1]],
    '⿱豆乙': ['㐙', 'de0b8067f351a18a4052d787987026645b5ba113be4153bad9821da194cabcbd', [7, 8]],
    '⿱召乙': ['㐒', 'f0613c932ac660cf1adb114b8ebe32118e91e229a21e705f7953aa78214c67b6', [0, 1]],
    '⿱覀乙': ['𰀽', '657b00bb9dfead9e20ae6714c4654f8dd22664adac0f999be27880ba732bffdf', [0]],
  },
  'regular': {
    '⿱可乙': ['㐓', 'af8fdadb55388e02a01845c6ab4e0a164aa9509df355f78a2bb8775eb4315c9b', [3]],
    '⿱豆乙': ['㐙', '925f8d0a6fd915cf8fb0918c9960296f5b2109e0c209c4fdd55a5f55cfb7d246', [4]],
    '⿱召乙': ['㐒', '2c4871dbd93dd7004a1233ffe00808613501dc6771867c83b42e8e6deb6af48c', [2]],
  },
  'pen-writing': {
    '⿱可乙': ['㐓', 'dbef4e9acb37f4f130b36823d1f8e5b8133e40bd99b1cb498bc3f985a0843c8c', [0]],
    '⿱豆乙': ['㐙', 'a47445a2b534c8f60562688b23e3a890367058734881c724a5f638cc15a60514', [1]],
    '⿱召乙': ['㐒', 'cefb81464cf80c0f222793e2bacc5276c2026c42dfe3100a5f1023d4f6f8d237', [1]],
  },
}

/** Preserve the native final-乙 drawing when its two operands are edited separately. */
export function nativeEulParts(composer, key, region) {
  const spec = EUL_NATIVE[composer.fontStyle]?.[key]
  if (!spec) return null
  const [char, hash, lower] = spec
  if ([char, ...Array.from(key).slice(1)].some(ch => composer.excluded(ch)) || !recordMatches(composer, char, hash)) return null
  const glyph = composer.glyph(char)
  if (!glyph) return null
  const host = composer.place(glyph, region, composer.ink(char), `glyph ${char}`)
  if (!composer.separate) return [host]
  const leafParts = final => [
    [derived(final, final.contours.filter((_, i) => !lower.includes(i))), `${Array.from(key)[1]} from ${char}`],
    [derived(final, lower.map(i => final.contours[i])), `乙 from ${char}`],
  ]
  return [{ ...host, rccGroup: { key }, rccLeaf: 0, rccLeafCount: 2, leafParts }]
}

// FangSong's 艺 supplies a wide final with intact shoulder and diagonal. The static master
// grows outward here: positive y weight restores the upper component's compressed horizontals.
// Operand boxes are fractions of the ink frame, y up; source contours remain unwarped.
const EUL_DONORS = {
  'fangsong': {
    可: '1b236dbe1708e746b40fb9b00b00ab909a55e920ca2edd36613f5ccb7bbfd265',
    豆: 'ee425c6f679c87e7c719d56534404a810d3133f40c5399ffecda6d15005230ce',
    召: '998b56129bb03f48197aab19d3c87d74e1387411a30eaa63a40b317bd07b1dd2',
    票: 'dcf0f309529651aa5b71483bcfffee074620f3cdc99843abf1e1d54ee91bcde6',
    艺: '3d40ab2c26c551aa98085602162abff3c77a4b7215ad73082b9adddf36fe1d43',
  },
  'regular': {
    票: '390afc4c29f5f0f707108c3340b9d4eec48a4d53c1f81a75c40b93ef5c8d2600',
    㐓: 'af8fdadb55388e02a01845c6ab4e0a164aa9509df355f78a2bb8775eb4315c9b',
  },
  'pen-writing': {
    票: '6e910b2a567c6a6d7dc2916f5ed12b65d072213f9308869f921bf76200f724e3',
    㐓: 'dbef4e9acb37f4f130b36823d1f8e5b8133e40bd99b1cb498bc3f985a0843c8c',
  },
}

const EUL_LAYOUTS = {
  fangsong: {
    face: [53, -110, 949.5, 800],
    可: { frame: [48, -89.2, 938.8, 760], upper: '可', top: [0.00, 0.47, 1.00, 1.00], bottom: [0.08, 0.00, 0.97, 0.45], weight: [0, 0.32] },
    豆: { frame: [29.2, -78.7, 959.2, 771.6], upper: '豆', top: [0.00, 0.46, 1.00, 1.00], bottom: [0.08, 0.00, 0.97, 0.43], weight: [0, 0.28] },
    召: { frame: [62.1, -79.3, 888.5, 778], upper: '召', top: [0.00, 0.46, 0.96, 1.00], bottom: [0.08, 0.00, 1.00, 0.43], weight: [0, 0.30] },
    覀: { frame: [113.5, -77.5, 866.1, 766.6], upper: '票', contours: [0, 5, 6, 7, 8], top: [0.00, 0.47, 0.98, 1.00], bottom: [0.04, 0.00, 1.00, 0.44], weight: [0, 0] },
    lower: '艺', contour: 0,
  },
  regular: {
    face: [89.36, -56.05, 914.55, 799.9],
    覀: { frame: [122.4, -56.0, 881.5, 799.9], upper: '票', contours: [2, 3, 4, 5, 6], top: [0.04, 0.49, 0.94, 1.00], bottom: [0.12, 0.00, 0.96, 0.47], weight: [0, 0] },
    lower: '㐓', contour: 3,
  },
  'pen-writing': {
    face: [64.5, -88, 949, 799],
    覀: { frame: [99.9, -88.0, 913.6, 799.0], upper: '票', contours: [0, 1, 2, 3, 4], top: [0.04, 0.49, 0.94, 1.00], bottom: [0.06, 0.00, 0.96, 0.46], weight: [0, 0] },
    lower: '㐓', contour: 0,
  },
}

/** Exact glyph donors needed before either the whole or separated drawing is evaluated. */
export function eulSources(key, style) {
  const native = EUL_NATIVE[style]?.[key]
  if (native) return [native[0]]
  if (!/^⿱[可豆召覀]乙$/u.test(key)) return []
  const face = EUL_LAYOUTS[style], spec = face?.[Array.from(key)[1]]
  return spec ? [spec.upper, face.lower] : []
}

function eulFix(top) {
  return {
    glyphs: {},
    matches(composer) {
      const style = composer.fontStyle, face = EUL_LAYOUTS[style], spec = face?.[top]
      return Boolean(spec && [spec.upper, face.lower].every(ch => recordMatches(composer, ch, EUL_DONORS[style][ch])))
    },
    apply(parts, composer, region) {
      const face = EUL_LAYOUTS[composer.fontStyle], spec = face?.[top]
      if (!spec || parts.length !== 2 || [top, '乙', spec.upper, face.lower].some(ch => composer.excluded(ch))) return parts
      const host = composer.glyph(spec.upper), donor = composer.glyph(face.lower)
      if (!host || !donor) return parts
      const upper = spec.contours ? derived(host, spec.contours.map(i => host.contours[i])) : host
      const lower = derived(donor, [donor.contours[face.contour]])
      const put = (glyph, char, box, weight, origin) => ({
        ...placed(glyph, glyph.box, mapped(box, [0, 0, 1, 1], region), composer.ink(char), origin, weight), fixed: true,
      })
      const frame = mapped(spec.frame, face.face, region)
      const group = [
        put(upper, spec.upper, spec.top, spec.weight, spec.contours ? `${top} from ${spec.upper}` : `glyph ${top}`),
        put(lower, face.lower, spec.bottom, [0, 0], `乙 from ${face.lower}`),
      ]
      // FangSong keeps its ink extent; Regular and Pen use the native Korean family’s span.
      const ink = union(groupRings(group, 48).map(pointsBox))
      return group.map(p => ({ ...p, target: mapped(p.target, ink, frame) }))
    },
  }
}

export const WEALTH_IDS = '⿺辶⿱宀⿱⿰王尔⿲隹貝招'
// Normalized face coordinates and stroke weight adjustments across all five faces,
// in reading order of the seven leaves of ⿺辶⿱宀⿱⿰王尔⿲隹貝招: 辶, 宀, 王, 尔, 隹, 貝, 招.
// 王 and 尔 tuck up inside 宀's cavity (between its left drop and right hook, directly beneath its
// horizontal beam), while 隹, 貝, and 招 stand taller below, close above 辶's sweeping foot.
// Positive embolden values add ink; negative values thin strokes (sign is flipped automatically
// per part for exports whose contours wind inward, such as Pen/WenKai).
const wealthLayout = {
  sans: {
    frame: [0.00, 0.00, 1.00, 1.00],
    boxes: [
      [0.00, 0.00, 1.00, 0.96],
      [0.285, 0.725, 1.00, 1.00],
      [0.355, 0.545, 0.625, 0.803],
      [0.65, 0.545, 0.92, 0.803],
      [0.295, 0.145, 0.515, 0.51],
      [0.54, 0.14, 0.745, 0.51],
      [0.765, 0.14, 0.995, 0.51],
    ],
    embolden: [
      [-0.08, -0.08],
      [-0.28, -0.40],
      [0.50, 0.65],
      [0.50, 0.65],
      [0.50, 0.70],
      [0.65, 0.72],
      [0.70, 0.75],
    ],
  },
  serif: {
    frame: [0.00, 0.00, 1.00, 1.00],
    boxes: [
      [0.00, 0.00, 1.00, 0.96],
      [0.265, 0.68, 1.00, 1.00],
      [0.37, 0.54, 0.618, 0.792],
      [0.64, 0.54, 0.87, 0.792],
      [0.29, 0.145, 0.515, 0.508],
      [0.535, 0.14, 0.745, 0.508],
      [0.765, 0.14, 0.995, 0.508],
    ],
    embolden: [
      [-0.04, -0.02],
      [0.12, 0.18],
      [0.20, 0.70],
      [0.50, 0.70],
      [0.50, 0.75],
      [0.80, 0.85],
      [0.85, 0.85],
    ],
  },
  fangsong: {
    frame: [-0.01, -0.01, 1.02, 0.99],
    boxes: [
      [0.00, 0.00, 1.00, 0.94],
      [0.275, 0.665, 1.015, 1.00],
      [0.37, 0.525, 0.615, 0.768],
      [0.635, 0.525, 0.875, 0.782],
      [0.325, 0.19, 0.535, 0.492],
      [0.555, 0.155, 0.755, 0.492],
      [0.775, 0.148, 0.995, 0.492],
    ],
    embolden: [
      [-0.22, -0.28],
      [0.00, 0.05],
      [0.48, 0.48],
      [0.92, 0.85],
      [0.60, 0.48],
      [0.90, 0.76],
      [0.95, 0.82],
    ],
  },
  regular: {
    frame: [-0.04, -0.03, 1.04, 1.02],
    boxes: [
      [0.00, 0.00, 1.00, 0.94],
      [0.255, 0.67, 1.015, 1.00],
      [0.365, 0.53, 0.615, 0.765],
      [0.64, 0.53, 0.875, 0.78],
      [0.335, 0.205, 0.535, 0.495],
      [0.555, 0.175, 0.755, 0.495],
      [0.775, 0.165, 0.995, 0.495],
    ],
    embolden: [
      [-0.24, -0.34],
      [-0.08, -0.02],
      [0.32, 0.36],
      [0.92, 0.85],
      [0.64, 0.52],
      [0.80, 0.70],
      [0.94, 0.84],
    ],
  },
  'pen-writing': {
    frame: [-0.02, -0.01, 1.02, 1.00],
    boxes: [
      [0.00, 0.00, 1.00, 0.94],
      [0.28, 0.68, 1.01, 1.00],
      [0.37, 0.535, 0.618, 0.782],
      [0.64, 0.535, 0.87, 0.782],
      [0.305, 0.155, 0.52, 0.498],
      [0.545, 0.14, 0.755, 0.498],
      [0.775, 0.135, 0.995, 0.498],
    ],
    embolden: [
      [-0.20, -0.24],
      [0.00, 0.02],
      [0.48, 0.48],
      [0.80, 0.75],
      [0.52, 0.42],
      [0.78, 0.68],
      [0.88, 0.78],
    ],
  },
  woodblock: {
    frame: [0.00, 0.00, 1.00, 1.00],
    boxes: [
      [0.00, 0.00, 1.00, 0.96],
      [0.265, 0.68, 1.00, 1.00],
      [0.37, 0.54, 0.618, 0.792],
      [0.64, 0.54, 0.87, 0.792],
      [0.29, 0.145, 0.515, 0.508],
      [0.535, 0.14, 0.745, 0.508],
      [0.765, 0.14, 0.995, 0.508],
    ],
    embolden: [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  },
}

/** Whether a positive weight widens (+1) or thins (-1) `part`'s contours. */
export function growthDirection(part) {
  if (!part.part?.contours?.some(c => Array.isArray(c.ops?.[0]))) return 1
  const ink = w => {
    const candidate = { ...part, weight: [w, w] }
    const box = drawnBox(candidate)
    const mask = fill(groupRings([candidate], 12), 48, box)
    let count = 0
    for (let k = 0; k < mask.length; k++) if (mask[k]) count++
    return count
  }
  return ink(0.5) >= ink(0) ? 1 : -1
}

/**
 * The seven leaf boxes of `⿺辶⿱宀⿱⿰王尔⿲隹貝招` across all five faces, with
 * clearance on interior edges when nested inside a larger `face`.
 * @param {string} key
 * @param {string} style
 * @param {number[]} region
 * @param {number[] | null} [face]
 * @returns {number[][] | null}
 */
export function wealthBoxes(key, style, region, face = null) {
  const spec = key === WEALTH_IDS ? wealthLayout[style] : null
  if (!spec) return null
  const atRoot = !face || region.every((v, i) => Math.abs(v - face[i]) < 1)
  let frame = region
  if (!atRoot && face) {
    const fw = face[2] - face[0], fh = face[3] - face[1]
    const rw = region[2] - region[0], rh = region[3] - region[1]
    const leftInset = region[0] > face[0] + 0.02 * fw ? 0.05 * rw : 0
    const topInset = region[3] < face[3] - 0.02 * fh ? 0.05 * rh : 0
    if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
  }
  const inkFrame = atRoot ? mapped(spec.frame, [0, 0, 1, 1], frame) : frame
  return spec.boxes.map(box => mapped(box, [0, 0, 1, 1], inkFrame))
}

// The second inscription in UHK 港生活's photograph of four red fai chun (日進斗金, 2015-02-12,
// https://hk.ulifestyle.com.hk/topic/detail/200474/). Bounds are in reading order of the five
// leaves of ⿱⿰日斗⿺辶⿰隹金: 日, 斗, 辶, 隹, 金.
export const INCOME_IDS = '⿱⿰日斗⿺辶⿰隹金'
const incomeFaceBounds = {
  sans: [
    [0.31, 0.62, 0.58, 0.96],
    [0.62, 0.59, 0.94, 0.99],
    [0.01, 0.01, 0.99, 0.57],
    [0.31, 0.14, 0.59, 0.55],
    [0.63, 0.14, 0.96, 0.55],
  ],
  serif: [
    [0.30, 0.62, 0.57, 0.96],
    [0.62, 0.59, 0.94, 0.99],
    [0.01, 0.01, 0.99, 0.57],
    [0.31, 0.15, 0.59, 0.55],
    [0.63, 0.15, 0.96, 0.55],
  ],
  fangsong: [
    [0.32, 0.62, 0.58, 0.95],
    [0.61, 0.58, 0.94, 0.99],
    [0.01, 0.01, 0.99, 0.55],
    [0.345, 0.175, 0.605, 0.545],
    [0.63, 0.16, 0.96, 0.545],
  ],
  regular: [
    [0.28, 0.63, 0.55, 0.94],
    [0.58, 0.60, 0.91, 0.99],
    [0.01, 0.01, 0.99, 0.58],
    [0.28, 0.20, 0.57, 0.56],
    [0.60, 0.19, 0.96, 0.56],
  ],
  'pen-writing': [
    [0.30, 0.62, 0.57, 0.95],
    [0.61, 0.59, 0.93, 0.99],
    [0.01, 0.01, 0.99, 0.57],
    [0.31, 0.15, 0.59, 0.55],
    [0.62, 0.15, 0.95, 0.55],
  ],
  woodblock: [
    [0.30, 0.62, 0.57, 0.96],
    [0.62, 0.59, 0.94, 0.99],
    [0.01, 0.01, 0.99, 0.57],
    [0.31, 0.15, 0.59, 0.55],
    [0.63, 0.15, 0.96, 0.55],
  ],
}
const inIncome = (box, region) => mapped(box, [0, 0, 1, 1], region)

/**
 * The five leaf boxes of `⿱⿰日斗⿺辶⿰隹金` mapped into `region` for `style`, with clearance on
 * any edge that sits strictly inside `face` (when nested beside or below another component).
 * @param {string} key
 * @param {string} style
 * @param {number[]} region
 * @param {number[] | null} [face]
 * @returns {number[][] | null}
 */
export function incomeBoxes(key, style, region, face = null) {
  if (key !== INCOME_IDS) return null
  const table = incomeFaceBounds[style] ?? incomeFaceBounds['pen-writing']
  let frame = region
  if (face) {
    const fw = face[2] - face[0], fh = face[3] - face[1]
    const rw = region[2] - region[0], rh = region[3] - region[1]
    const leftInset = region[0] > face[0] + 0.02 * fw ? 0.04 * rw : 0
    const topInset = region[3] < face[3] - 0.02 * fh ? 0.05 * rh : 0
    if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
  }
  return table.map(box => inIncome(box, frame))
}

/**
 * The two leaf boxes of `⿻Mo` (ムーブメント, Geba-ji) centered inside `region`, with clearance on
 * interior edges when nested inside a larger `face`.
 * @param {string} key
 * @param {number[]} region
 * @param {number[] | null} [face]
 * @returns {number[][] | null}
 */
export function moOverlayBoxes(key, region, face = null) {
  if (key !== '⿻Mo') return null
  let frame = region
  if (face) {
    const fw = face[2] - face[0], fh = face[3] - face[1]
    const rw = region[2] - region[0], rh = region[3] - region[1]
    const leftInset = region[0] > face[0] + 0.02 * fw ? 0.04 * rw : 0
    const topInset = region[3] < face[3] - 0.02 * fh ? 0.05 * rh : 0
    if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
  }
  return [
    mapped([0.05, 0.06, 0.95, 0.94], [0, 0, 1, 1], frame),
    mapped([0.28, 0.24, 0.72, 0.66], [0, 0, 1, 1], frame),
  ]
}

export function enclosedZeroTarget(zero, opening) {
  return targetFor(zero, mapped([0.16, 0.14, 0.84, 0.86], [0, 0, 1, 1], opening))
}

// The standalone 门 in the Pen export has a central vertical in place of the dot.
// 闭 supplies a dotted three-sided door around the entire height of its inner glyph.
function penDoor(char) {
  return {
    glyphs: { 闭: '6ece69c3cf7b4e294ee0d127ef5624c40142b755ae9d54cbdf681bb3ab5bb776' },
    apply(parts, composer, region) {
      if (composer.fontStyle !== 'pen-writing' || ['门', '闭', char].some(ch => composer.excluded(ch))) return parts
      const host = composer.glyph('闭'), inner = composer.glyph(char)
      if (!host || !inner) return parts
      const frame = derived(host, [0, 2, 3].map(i => host.contours[i]))
      const outer = mapped(frame.box, composer.C.face, region)
      const room = mapped(char === '斗' ? [229, 36, 773, 597] : [272, 53, 724, 568], composer.C.face, region)
      return [{ ...placed(frame, frame.box, outer, composer.ink('闭'), '闭 门'), fixed: true },
        { ...placed(inner, inner.box, fitted(inner.box, room, 1.10), composer.ink(char), `glyph ${char}`), fixed: true }]
    },
  }
}

const danCliff = {
  glyphs: {},
  apply(parts, composer) {
    if (!['fangsong', 'pen-writing'].includes(composer.fontStyle) || parts.length !== 4) return parts
    const [cliff, legs, gong, mouth] = parts
    const frame = cliff.target
    const inCliff = box => mapped(box, [0, 0, 1, 1], frame)
    const pen = composer.fontStyle === 'pen-writing'
    // Seat 儿 directly under 厃's horizontal bar, followed by 工 and 口 of 𢀛.
    // In Pen, leave weights unlocked for winding-aware balance; in FangSong, embolden the
    // reduced inner glyphs to match 扌 and 厃's native stroke thickness.
    const fsWeight = w => pen ? {} : { weight: w, fixed: true }
    return [
      cliff,
      { ...legs, target: inCliff(pen ? [0.35, 0.44, 0.95, 0.64] : [0.34, 0.45, 0.96, 0.66]), ...fsWeight([0.46, 0.46]) },
      { ...gong, target: inCliff(pen ? [0.39, 0.23, 0.91, 0.40] : [0.38, 0.24, 0.92, 0.41]), ...fsWeight([0.44, 0.44]) },
      { ...mouth, target: inCliff(pen ? [0.43, 0.01, 0.87, 0.20] : [0.43, 0.02, 0.87, 0.21]), ...fsWeight([0.30, 0.30]) },
    ]
  },
}

/** Shear a part's contours vertically about its horizontal midpoint by `slope` (dy / dx). */
function sheared(part, slope) {
  if (!slope) return part
  const cx = centreX(part.source)
  const contours = part.part.contours.map(c => {
    const move = pts => {
      const out = Float64Array.from(pts)
      for (let i = 0; i < out.length; i += 2) out[i + 1] += slope * (out[i] - cx)
      return out
    }
    return { ...c, light: move(c.light), heavy: move(c.heavy ?? c.light) }
  })
  const box = union(contours.map(c => pointsBox(c.light)))
  return { ...revised(part, contours, box), source: box }
}

const REGULAR_GONG_KOU_HASH = '9743c349b221ae181ba8d8f1d34800ed70f2863d8f84dcf602a3505b1f4c9af4'

/** Match the horizontal bar slant of 工 and 口 in FangSong and Regular 𢀛 / ⿱工口. */
const gongKouFix = {
  glyphs: {},
  apply(parts, composer, region) {
    if (composer.fontStyle === 'regular' && parts.length === 1 && parts[0].origin === 'glyph 𢀛' &&
        parts[0].part.contours.length === 3) {
      const rec = composer.glyphRecord('𢀛')
      if (!rec || hexOf(JSON.stringify(rec.p)) !== REGULAR_GONG_KOU_HASH) return parts
      const base = parts[0]
      const gBox = pointsBox(base.part.contours[0].light)
      const kBox = union([pointsBox(base.part.contours[1].light), pointsBox(base.part.contours[2].light)])
      const gcx = centreX(gBox), kcx = centreX(kBox)
      // Align TW-Kai's steeper 口 top bar with 工's bottom bar so both share a gentle rise.
      const contours = base.part.contours.map((c, idx) => {
        const slope = idx === 0 ? -0.03 : -0.06, cx = idx === 0 ? gcx : kcx
        const move = pts => {
          const out = Float64Array.from(pts)
          for (let i = 0; i < out.length; i += 2) out[i + 1] += slope * (out[i] - cx)
          return out
        }
        return { ...c, light: move(c.light), heavy: move(c.heavy ?? c.light) }
      })
      const box = union(contours.map(c => pointsBox(c.light)))
      return [{ ...revised(base, contours, box), source: box, target: region ?? base.target }]
    }
    if (parts.length !== 2 || !['fangsong', 'regular'].includes(composer.fontStyle)) return parts
    const frame = region ?? union(parts.map(p => p.target))
    const [gong, mouth] = parts
    if (composer.fontStyle === 'fangsong') {
      const nativeMouth = !composer.excluded?.('口') && composer.glyph?.('口')
      const lower = nativeMouth
        ? { ...placed(nativeMouth, nativeMouth.box, mouth.target, composer.ink('口'), 'glyph 口'), ...(mouth.leaf !== undefined ? { leaf: mouth.leaf } : {}) }
        : mouth
      return [
        { ...gong, target: mapped([0.02, 0.50, 0.98, 0.93], [0, 0, 1, 1], frame) },
        sheared({ ...lower, target: mapped([0.21, 0.02, 0.79, 0.44], [0, 0, 1, 1], frame) }, nativeMouth ? -0.04 : -0.055),
      ]
    }
    return [
      sheared({ ...gong, target: mapped([0.02, 0.50, 0.98, 0.93], [0, 0, 1, 1], frame) }, -0.02),
      sheared({ ...mouth, target: mapped([0.20, 0.02, 0.80, 0.43], [0, 0, 1, 1], frame) }, -0.05),
    ]
  },
}

/** Tuck 火 up to meet 大's splayed legs on both sides in FangSong, Pen, and Woodblock 𤍾. */
const linDaHuoFix = {
  glyphs: {},
  apply(parts, composer, region) {
    if (parts.length !== 3 || !['fangsong', 'pen-writing', 'woodblock'].includes(composer.fontStyle)) return parts
    const frame = region ?? union(parts.map(p => p.target))
    const boxes = composer.fontStyle === 'pen-writing'
      ? [[0.02, 0.59, 0.98, 1.00], [0.00, 0.26, 1.00, 0.60], [0.04, 0.00, 0.96, 0.42]]
      : [[0.02, 0.60, 0.98, 1.00], [0.00, 0.25, 1.00, 0.62], [0.04, 0.00, 0.96, 0.39]]
    return parts.map((part, i) => ({ ...part, target: mapped(boxes[i], [0, 0, 1, 1], frame) }))
  },
}
// Regular's host cut of 隹 from 䳡 (⿰隹鳥) carries contour 4 ([476, 52, 547, 210]),
// the leftmost 灬 dot of 鳥. Drop it when drawing 䳡's 隹 in 招財進寶.
const REGULAR_BIRD_HOST_HASH = '0465b12c59d76ca4e931e099bca1a37dbd292a2205c10af8d020f74439a9ed58'

function cleanRegularBird(part, composer, target) {
  if (composer.fontStyle !== 'regular' || !/^(?:host|learned) 䳡$/.test(part.origin) || part.part.contours.length !== 5) {
    return { ...part, target }
  }
  const record = composer.glyphRecord?.('䳡')
  if (!record || hexOf(JSON.stringify(record.p)) !== REGULAR_BIRD_HOST_HASH) return { ...part, target }
  const clean = derived(part.part, part.part.contours.slice(0, 4))
  return placed(clean, clean.box, target, part.native, part.origin)
}

// TW-Kai's standalone 虍 draws a compact radical 七 high under the hood, leaving the lower half empty.
// Pair 虍's outer hood with a full-body 七 (its bar gently tucked inside the sweep) and 劇's 刂.
const REGULAR_HU_KNIFE_GLYPHS = {
  虍: '326bc25a5f31bc4f817fd3c199b8f65e944048975fcb8133403901f8a8241fc1',
  七: 'e4208fc15e393a9ef4e781f05267f31c41ea5cd62c7392774f19e1f18b7d6cf1',
  劇: 'd186c04b225953fc06125546977b0af5ee1deeab23c8844ff4ba89b0963a00a0',
}

function regularHuPart(hu, qi) {
  const hood = hu.contours[0], inner = qi.contours[0]
  const tuck = arr => {
    const out = Float64Array.from(arr)
    for (let i = 0; i < out.length; i += 2) {
      const x = out[i], y = out[i + 1]
      const t = Math.max(0, Math.min(1, (y - 230) / 80))
      if (t > 0) {
        if (x < 395) out[i] = 395 - (395 - x) * (1 - t * 0.32)
        else if (x > 460) out[i] = 460 + (x - 460) * (1 - t * 0.21)
      }
    }
    return out
  }
  const innerTucked = { ...inner, light: tuck(inner.light), heavy: tuck(inner.heavy ?? inner.light) }
  const leftFrame = [0, 0.005, 0.678, 1.005], qiFrame = [0.212, 0.035, 0.651, 0.638]
  const placeIn = (contour, src, dst, [wx, wy]) => {
    const sx = (dst[2] - dst[0]) / Math.max(src[2] - src[0], 1)
    const sy = (dst[3] - dst[1]) / Math.max(src[3] - src[1], 1)
    const srcLight = contour.light, srcHeavy = contour.heavy ?? srcLight
    const light = new Float64Array(srcLight.length), heavy = new Float64Array(srcLight.length)
    for (let i = 0; i < srcLight.length; i += 2) {
      const dx = srcHeavy[i] - srcLight[i], dy = srcHeavy[i + 1] - srcLight[i + 1]
      light[i] = (dst[0] + (srcLight[i] + wx * dx - src[0]) * sx) * 1000
      light[i + 1] = (dst[1] + (srcLight[i + 1] + wy * dy - src[1]) * sy) * 1000
      heavy[i] = light[i] + dx * sx * 1000
      heavy[i + 1] = light[i + 1] + dy * sy * 1000
    }
    return { ...contour, light, heavy }
  }
  const hoodBox = pointsBox(hood.light), qiBox = pointsBox(innerTucked.light)
  const contours = [
    placeIn(hood, hoodBox, leftFrame, [0.24, 0]),
    placeIn(innerTucked, qiBox, qiFrame, [0.44, -0.04]),
  ]
  const box = leftFrame.map(v => v * 1000)
  return derived(hu, contours, box)
}

/**
 * The corrections, by description. `glyphs` ties each to the outlines it was read against.
 * A correction that cannot find the parts it names leaves the drawing as it is.
 */
// 沀 (Regular/Pen) and 沝 (Woodblock) supply a full 水 drawn for a narrow left column.
export const WATER_XING_DONORS = {
  regular: { char: '沀', hash: '6dafb97f1950523ebb5d09952864e54470734e98ae59b68aa0907c91e7fe7814', contours: [0, 2] },
  'pen-writing': { char: '沀', hash: '14aa4b584364ccfb7a67fb5b595cc00009783a6e2911547cc3e4d3fff1cbd4cb', contours: [1, 2] },
  woodblock: { char: '沝', hash: '040f9e0ee382df2b7167176c30704b99b59e54c54e44a74e9495db92481c2197', contours: [0, 1] },
}

// Wide lower 日 from 昌, standalone glyph 丿, short top ㇒, and lower 十 per face for the
// ⿻日丿 family (⿻日丿, ⿱㇒⿻日丿, ⿱⿻日丿十, ⿱⿱㇒⿻日丿十).
// `counter` names the upper inner counter contour inside `contours` (or `inner: [cx, topY]` in
// 昌's source coordinates where the face builds 日 from positive strokes rather than hole counters).
const RI_PIE_FACES = {
  sans: {
    chang: '9f1e38d2b584b1939dc8f1286135912a850443f83cb03b5109b7cb836979380f',
    pie: 'be6e7c77ed22a138be59cae82446668db20e3f4a9ecd6cf3beaa3e60b9777751',
    contours: [3, 4, 5], inner: [501.5, 327.5],
    topPie: { char: '卑', hash: '57944f6ff8d18e1ac9ac91772e081fcc0d83245de3cb08e60ed42f799ffa49b2', contour: 3, x0: 0.37, x1: 0.56, hAbove: 0.115, riTop: 0.875 },
    shi: { char: '卑', hash: '57944f6ff8d18e1ac9ac91772e081fcc0d83245de3cb08e60ed42f799ffa49b2', contours: [6, 7], barFrac: 0.55 },
  },
  serif: {
    chang: '16a07bf7631e026b23094d53b7f9ed21118f1bb9138c5b9efae1d49c07c95106',
    pie: '12e1853850e8835f94404d0791cbab5c3699809e4343e8e04a636126138fa7d9',
    contours: [4, 5, 6, 7], inner: [498, 330],
    topPie: { char: '卑', hash: '9b351b72b99a6e103bf37a8873ab5eeddd3cccee5062b82f127193583f3379f2', contour: 7, x0: 0.40, x1: 0.61, hAbove: 0.13, riTop: 0.86 },
    shi: { char: '卑', hash: '9b351b72b99a6e103bf37a8873ab5eeddd3cccee5062b82f127193583f3379f2', contours: [1, 2], barFrac: 0.51 },
  },
  fangsong: {
    chang: 'cd0ad2c0c5f845e064e6440980c6a17628f36d9164dbb207f8c9b8d98625eb8f',
    pie: '28ae5a6b2a054b8427219468f99f957470444028396162ba75dfa52335a4016e',
    contours: [0, 1], counter: 1,
    topPie: { char: '光', hash: 'ab5c83eda89f627cd9374f1bdc55f297590ea0904d332f618ca12920ab8f01fa', contour: 3, x0: 0.30, x1: 0.55, hAbove: 0.185, riTop: 0.81 },
    shi: { char: '粹', hash: 'fdcb89274ddca43a518db94fa8dac9e6786e7e0d195bcf90acfbd3646eb4933e', contours: [1], barFrac: 0.62, shiftX: 0.025 },
  },
  regular: {
    chang: 'e71e857af5fde1c50f680fee4f5cfb65b3c172039861281ce39b753ac9b16bcb',
    pie: '2c3ed20c614721563f10e4e3ae4267510c13589322618e0fee0a46fce44ea50e',
    contours: [0, 1, 2], counter: 1,
    topPie: { char: '妥', hash: '87ca122a7dac3000add98d1b3f675496729539c1107705633e1810710d6374d2', contour: 3, x0: 0.26, x1: 0.54, hAbove: 0.165, riTop: 0.83 },
    shi: { char: '萃', hash: 'a8be2a94460222872952e6b059941cfbb60ddd4573252c956d87f59501d1d288', contours: [2], barFrac: 0.64, shiftX: 0.03 },
  },
  'pen-writing': {
    chang: '581a19d1fbf673e6717e0f54934bd057f8abd704b8c370a938ef36b397644422',
    pie: 'ea4cd61f8ca90215144de4b8b1f0e4387c61097afd0b5820c7bb204d5c75d46e',
    contours: [3, 4, 5], counter: 1,
    topPie: { char: '光', hash: 'd8b834d97a1754c49a6582b3b4a0dcc688ed157239e9d05cbd36894c2d580432', contour: 1, x0: 0.26, x1: 0.51, hAbove: 0.155, riTop: 0.84 },
    shi: { char: '俾', hash: 'dd0ed24469fc2daabc134d0c250b4ad30686d99c862b131dcc5242cca10aae1b', contours: [6], barFrac: 0.60 },
  },
  woodblock: {
    chang: '64d2d0ea93f4cc5b54acbd81f4caad476efea8bf1aac8fc5b79c2be0e0e7aaad',
    pie: 'd20bd22aa7c5a4ef6c56a7cae519ff1fc9f3ee710d3d11e03c71bb581bac6563',
    contours: [0, 2, 3], counter: 2,
    topPie: { char: '采', hash: 'a749114efe0b0d1a67404ac15b04f9fc66332d614ce81d509ffa84ec0a3d7372', contour: 4, x0: 0.28, x1: 0.52, hAbove: 0.145, riTop: 0.855 },
    shi: {
      char: '陴', hash: '81feff4ab784fc28e0617ccae7bee3c8ac894e1ae652d3a8a9309f72f61250b6', contours: [5], barFrac: 0.56,
      wide: { char: '早', hash: 'f6ab67f758633a735710321d2b4f2d34bb6ce02a9d8d40b343032109f17e0b43', contours: [2], barFrac: 0.59, shiftX: 0.03 },
    },
  },
}

/** Donor characters preloaded for the ⿻日丿 family in `style`. */
export function riPieSources(key, style) {
  const spec = RI_PIE_FACES[style]
  if (!spec) return []
  if (key === '⿻日丿') return ['昌']
  if (key === '⿱㇒⿻日丿') return ['昌', '丿', spec.topPie.char]
  if (key === '⿱⿻日丿十') return ['昌', '丿', spec.shi.char, ...(spec.shi.wide ? [spec.shi.wide.char] : [])]
  if (key === '⿱⿱㇒⿻日丿十') return ['昌', '丿', spec.topPie.char, spec.shi.char, ...(spec.shi.wide ? [spec.shi.wide.char] : [])]
  return []
}

/** Shared six-face builder for ⿻日丿, ⿱㇒⿻日丿, ⿱⿻日丿十, and ⿱⿱㇒⿻日丿十. */
function buildRiPieFamily(parts, composer, region, { hasTopPie = false, hasShi = false }) {
  const spec = RI_PIE_FACES[composer?.fontStyle]
  if (!spec) return null
  const box = region ?? union(parts.map(boxOf))
  const w = widthOf(box), h = heightOf(box)
  const faceW = composer.face ? widthOf(composer.face) : 900
  const shiSpec = hasShi ? (spec.shi.wide && w > 0.72 * faceW ? spec.shi.wide : spec.shi) : null

  const neededChars = ['日', '丿', '昌']
  const glyphs = { '昌': spec.chang, '丿': spec.pie }
  if (hasTopPie) { neededChars.push('㇒', spec.topPie.char); glyphs[spec.topPie.char] = spec.topPie.hash }
  if (hasShi) { neededChars.push('十', shiSpec.char); glyphs[shiSpec.char] = shiSpec.hash }
  if (neededChars.some(ch => composer.excluded?.(ch)) || !matches({ glyphs }, composer)) return null

  const host = composer.glyph('昌'), pie = composer.glyph('丿')
  if (!host || !pie || Math.max(...spec.contours) >= host.contours.length || !pie.contours.length) return null

  // Resolve leaf indices from incoming parts (handling both normal/bundled/instance and separate:true layouts).
  let topLeaf, riLeaf, pieLeaf, shiLeaf
  if (!hasTopPie && !hasShi) {
    if (parts.length !== 2) return null
    ;[riLeaf, pieLeaf] = parts.map(p => p.leaf)
  } else if (hasTopPie && !hasShi) {
    if (parts.length === 3) [topLeaf, riLeaf, pieLeaf] = parts.map(p => p.leaf)
    else if (parts.length === 1) topLeaf = riLeaf = pieLeaf = parts[0].leaf
    else return null
  } else if (!hasTopPie && hasShi) {
    if (parts.length === 3) [riLeaf, pieLeaf, shiLeaf] = parts.map(p => p.leaf)
    else if (parts.length === 2) { riLeaf = pieLeaf = parts[0].leaf; shiLeaf = parts[1].leaf }
    else if (parts.length === 1) riLeaf = pieLeaf = shiLeaf = parts[0].leaf
    else return null
  } else {
    if (parts.length === 4) [topLeaf, riLeaf, pieLeaf, shiLeaf] = parts.map(p => p.leaf)
    else if (parts.length === 2) { topLeaf = riLeaf = pieLeaf = parts[0].leaf; shiLeaf = parts[1].leaf }
    else if (parts.length === 1) topLeaf = riLeaf = pieLeaf = shiLeaf = parts[0].leaf
    else return null
  }

  const fixed = composer.staticFace ? { fixed: true } : {}
  const leafOf = leaf => (leaf !== undefined ? { leaf } : {})
  const wideRi = derived(host, spec.contours.map(i => host.contours[i]))
  const rt = spec.topPie.riTop
  const riFrac = !hasTopPie && !hasShi ? [0.04, 0.30, 0.96, 0.96]
    : hasTopPie && !hasShi ? [0.05, 0.24, 0.95, rt]
    : !hasTopPie && hasShi ? [0.09, 0.45, 0.91, 0.96]
    : [0.10, 0.43, 0.90, rt]
  const riTarget = mapped(riFrac, [0, 0, 1, 1], box)
  const riPlaced = {
    ...placed(wideRi, wideRi.box, riTarget, composer.ink('昌'), '日 from 昌'),
    ...leafOf(riLeaf),
    ...fixed,
  }
  const inner = spec.counter !== undefined
    ? boxIn(riPlaced, wideRi.contours[spec.counter])
    : mapped([spec.inner[0], spec.inner[1], spec.inner[0], spec.inner[1]], wideRi.box, riTarget)
  const cx = centreX(inner), topY = inner[3]
  const barY = spec.counter !== undefined ? topY + 0.008 * h : topY

  const out = []
  if (hasTopPie) {
    const tpHost = composer.glyph(spec.topPie.char)
    if (!tpHost || spec.topPie.contour >= tpHost.contours.length) return null
    const tp = derived(tpHost, [tpHost.contours[spec.topPie.contour]])
    const riW = widthOf(riTarget)
    const tpBot = barY, tpTop = Math.min(box[3], riTarget[3] + spec.topPie.hAbove * h)
    if (!(tpTop > tpBot)) return null
    // Place and size top ㇒ directly from each face’s measured native 卑/俾 position relative to 日,
    // keeping fixed: true so variable-face balancing never shrinks or detaches it from 日’s top bar.
    const tpX0 = riTarget[0] + spec.topPie.x0 * riW
    const tpX1 = riTarget[0] + spec.topPie.x1 * riW
    out.push({
      ...placed(tp, tp.box, [tpX0, tpBot, tpX1, tpTop], composer.ink(spec.topPie.char), `㇒ from ${spec.topPie.char}`),
      ...leafOf(topLeaf),
      fixed: true,
    })
  }

  out.push(riPlaced)

  let shiPlaced = null, shiBarY = null
  if (hasShi) {
    const shHost = composer.glyph(shiSpec.char)
    if (!shHost || Math.max(...shiSpec.contours) >= shHost.contours.length) return null
    const sh = derived(shHost, shiSpec.contours.map(i => shHost.contours[i]))
    const shiTop = riTarget[1] - (composer.staticFace ? 0.015 * h : 0.005 * h)
    const shiBot = box[1]
    if (!(shiTop > shiBot)) return null
    const shiftX = (shiSpec.shiftX ?? 0) * w
    const shiTarget = [box[0] + 0.01 * w + shiftX, shiBot, Math.min(box[2] + 0.01 * w, box[2] - 0.01 * w + shiftX), shiTop]
    shiBarY = shiBot + shiSpec.barFrac * (shiTop - shiBot)
    shiPlaced = {
      ...placed(sh, sh.box, shiTarget, composer.ink(shiSpec.char), `十 from ${shiSpec.char}`),
      ...leafOf(shiLeaf),
      ...fixed,
    }
  }

  const pts = pie.contours[0].light, py0 = pie.box[1], py1 = pie.box[3]
  const topXs = []
  for (let i = 0; i < pts.length; i += 2) if (pts[i + 1] > py1 - 0.25 * (py1 - py0)) topXs.push(pts[i])
  if (!topXs.length) return null
  const stemXFrac = ((Math.min(...topXs) + Math.max(...topXs)) / 2 - pie.box[0]) / widthOf(pie.box)
  const pyBot = hasShi ? shiBarY + 0.005 * h : box[1]
  const pyTop = hasTopPie ? riTarget[3] + 0.08 * h : box[1] + 0.98 * h
  if (!(pyTop > pyBot)) return null
  const natW = (pyTop - pyBot) * (widthOf(pie.box) / heightOf(pie.box)) * (hasShi ? 1.05 : 0.85)
  const maxLeft = hasShi ? box[0] + 0.08 * w : riTarget[0]
  const maxW = stemXFrac > 0 ? (cx - maxLeft) / stemXFrac : natW
  const pieW = Math.min(natW, maxW)
  const px0 = cx - stemXFrac * pieW
  // Static faces cut right into the top bar underside; variable faces cut at the horizontal
  // bar midline so weight balancing neither detaches nor protrudes 丿.
  out.push(clippedAbove({
    ...placed(pie, pie.box, [px0, pyBot, px0 + pieW, pyTop], composer.ink('丿'), 'glyph 丿'),
    ...leafOf(pieLeaf),
    ...fixed,
  }, [0], barY))

  if (shiPlaced) out.push(shiPlaced)
  return out
}

// Native 丷, 冖, and tucked-bar 兀 cuts for ⿳丷冖兀 across all six faces so normal and separate
// modes emit the same three leaves with native brushwork instead of synthetic 一 + 儿 splits.
const BA_MI_WU_FACES = {
  sans: {
    ba: 'a7d83adb63d8abef18d447c89346e2aa7ecac9f32fad9bca7762bf0d128625d4',
    mi: '626e1c688d553a5cd8972230756effa50aba14a731958b70f23ee1fe8501187a',
    wu: { char: '兀', hash: 'fc785893a778272e59f9d201f34911cc20896b37f470412488bd4fbc8042d394', bar: [0.19, 0.81] },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.04, 0.50, 0.96, 0.72],
    wuBox: [0.06, 0.00, 0.94, 0.54],
  },
  serif: {
    ba: '4b8f8db412c7c7633bd3febdb33475d5f650904bcc30199a57c095b7bbc855bf',
    mi: '718c71dc91481884a49536f209abfb4c6d7718853b78180d611d482383333fee',
    wu: { char: '兀', hash: 'ddb71fcf8badbd98c1445491bb98f5b7b82b0830cddee0b925f8c4fa2f0f2988', bar: [0.18, 0.82] },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.04, 0.50, 0.96, 0.72],
    wuBox: [0.04, 0.00, 0.96, 0.54],
  },
  fangsong: {
    ba: '75df10fc214d3f0f4cd8eab1b0e71b0bb8a20d6ab03819d21001cb447ca46edf',
    mi: '46bca6d27b489c993b1528fe0de384f140361ab0772023b5e2c6a3a4ff43ad49',
    wu: { char: '完', hash: '913a28910fcb6eeb57f9d1a3346351528707a0178230f861c0a05893414465f1', contour: 0 },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.03, 0.50, 0.97, 0.72],
    wuBox: [0.06, 0.00, 0.94, 0.53],
  },
  regular: {
    ba: 'b398ed58a802b105a17d2bcf1155590efb51d229bd96a3c5884e3fe10367416c',
    mi: 'a2d28965752c20a4fbbebf4de1a14868b7516f654ac0ff888382275cbba39281',
    wu: { char: '完', hash: '23e2464a9903cf1ec49f72ff385987195b9a4ee85e51bae02e0998042aaece2f', contour: 0 },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.05, 0.50, 0.95, 0.72],
    wuBox: [0.07, 0.00, 0.93, 0.53],
  },
  'pen-writing': {
    ba: 'caea2ab4b3e622710cc41a0b8de065dc0e775dea595f5736ac335b4c20a93ec9',
    mi: 'dd26ee32d7d39672fb794a827bc79bc449f0295bf92541613aaf38f69532bddf',
    wu: { char: '浣', hash: '016d596493f164e974817fd6d0105771e1065d8be7d20bce605a27d5e4cc4942', contour: 4 },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.03, 0.50, 0.97, 0.72],
    wuBox: [0.06, 0.00, 0.94, 0.53],
  },
  woodblock: {
    ba: '2e637792398bb43834b2cfa07b60ff3690bbf85ffcc7f797e6087955f23a2901',
    mi: '4c9aa9a65c4972306450063875dcff568dd0020a42e8ae781a0dc639fbeb66a6',
    wu: { char: '尧', hash: 'ae80bbd371cca0f877d1ed30586a91b312904536525b88d16402d9678fc23fdb', contour: 0 },
    dotsBox: [0.18, 0.72, 0.82, 0.98],
    miBox: [0.03, 0.50, 0.97, 0.72],
    wuBox: [0.06, 0.00, 0.94, 0.53],
  },
}

/** Donor glyphs preloaded for `⿳丷冖兀` on `style`. */
export function baMiWuSources(key, style) {
  if (key !== '⿳丷冖兀') return []
  const spec = BA_MI_WU_FACES[style]
  return spec ? [...new Set(['丷', '冖', '兀', spec.wu.char])] : ['丷', '冖', '兀']
}

export const COMPONENT_FIXES = {
  '⿳丷冖兀': {
    glyphs: {},
    apply(parts, composer, region) {
      if (parts.length !== 2 && parts.length !== 3) return parts
      const spec = BA_MI_WU_FACES[composer.fontStyle]
      if (!spec) return parts
      const needed = [...new Set(['丷', '冖', '兀', spec.wu.char])]
      if (needed.some(ch => composer.excluded?.(ch))) return parts
      if (!matches({ glyphs: { '丷': spec.ba, '冖': spec.mi, [spec.wu.char]: spec.wu.hash } }, composer)) return parts
      const ba = composer.glyph('丷'), mi = composer.glyph('冖'), donor = composer.glyph(spec.wu.char)
      if (!ba || !mi || !donor) return parts
      const cell = box => mapped(box, [0, 0, 1, 1], region)
      const baPlaced = placed(ba, ba.box, fitted(ba.box, cell(spec.dotsBox), 1.35), composer.ink('丷'), 'glyph 丷')
      const miPlaced = placed(mi, mi.box, cell(spec.miBox), composer.ink('冖'), 'glyph 冖')
      let wuPlaced
      if (spec.wu.bar) {
        if (donor.contours.length !== 3) return parts
        const raw = placed(donor, donor.box, cell(spec.wuBox), composer.ink('兀'), 'glyph 兀')
        const [x0, x1] = spec.wu.bar
        const span = cell([x0, 0, x1, 0])
        wuPlaced = respanned(raw, 2, span[0], span[2])
      } else {
        const contour = donor.contours[spec.wu.contour]
        if (!contour) return parts
        const cut = derived(donor, [contour])
        wuPlaced = placed(cut, cut.box, cell(spec.wuBox), composer.ink(spec.wu.char), `兀 from ${spec.wu.char}`)
      }
      const fixed = !['sans', 'serif'].includes(composer.fontStyle)
      return [baPlaced, miPlaced, wuPlaced].map(p => (fixed ? { ...p, fixed: true } : p))
    },
  },
  '⿱加𠃍': {
    glyphs: {},
    apply(parts, composer, region) {
      if (composer.fontStyle !== 'fangsong' || parts.length !== 2) return parts
      const [upper, hook] = parts
      // The hook in 㔖 sits under the middle of 加.
      return [upper, { ...hook, target: mapped([.23, .01, .75, .44], [0, 0, 1, 1], region) }]
    },
  },
  '⿸厃⿱儿𢀛': danCliff,
  '⿸厃⿱儿⿱工口': danCliff,
  '⿻Mo': {
    glyphs: {},
    apply(parts, composer, region) {
      const boxes = moOverlayBoxes('⿻Mo', region, composer.face)
      if (!boxes || parts.length !== 2) return parts
      return parts.map((part, i) => ({ ...part, target: boxes[i] }))
    },
  },
  '⿱可乙': eulFix('可'),
  '⿱豆乙': eulFix('豆'),
  '⿱召乙': eulFix('召'),
  '⿱覀乙': eulFix('覀'),
  '⿱⿰虎⿿虎貝': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 3) return parts
      const [left, turned, shell] = parts
      if (['fangsong', 'woodblock'].includes(composer.fontStyle) && turned.flips?.length) {
        // Keep the two tigers clear of each other and above 貝, centering the
        // flipped tiger’s pivot on its box so it stays aligned with the left one.
        const frame = union(parts.map(part => part.target))
        const leftBox = mapped([0, 0.515, 0.48, 1], [0, 0, 1, 1], frame)
        const rightBox = mapped([0.52, 0.515, 1, 1], [0, 0, 1, 1], frame)
        const shellBox = mapped(composer.fontStyle === 'woodblock' ? [0.06, 0, 0.94, 0.49] : [0.12, 0, 0.88, 0.495], [0, 0, 1, 1], frame)
        const pivot = [centreX(rightBox), centreY(rightBox)]
        const right = {
          ...turned,
          target: rightBox,
          flips: turned.flips.map(flip => ({ ...flip, about: pivot })),
        }
        return [{ ...left, target: leftBox }, right, { ...shell, target: shellBox }]
      }
      if (composer.fontStyle !== 'pen-writing' || !turned.flips?.length) return parts
      const frame = union(parts.map(part => part.target))
      const nested = Boolean(composer.face && (frame[2] - frame[0]) < 0.80 * (composer.face[2] - composer.face[0]))
      const leftPad = nested ? 0.05 : 0.02
      const leftBox = mapped([leftPad, 0.505, 0.49, 1], [0, 0, 1, 1], frame)
      const rightBox = mapped([0.52, 0.505, 0.985, 1], [0, 0, 1, 1], frame)
      const shellBox = mapped([leftPad + 0.05, 0, 0.93, 0.485], [0, 0, 1, 1], frame)
      const pivot = [centreX(rightBox), centreY(rightBox)]
      const hu = !composer.excluded?.('虎') ? composer.glyph?.('虎') : null
      if (hu && turned.origin === 'glyph 虎' && ['glyph 虎', 'host 虤', 'learned 虤', 'host 䖘', 'learned 䖘'].includes(left.origin)) {
        // Use clean native glyph 虎 for both tigers (standalone and nested) and scale
        // growthDirection-guided emboldening so both tigers match 貝 and adjacent radicals.
        const base = placed(hu, hu.box, leftBox, composer.ink('虎'), 'glyph 虎')
        const dirT = growthDirection(base), dirS = growthDirection(shell)
        const tEmb = nested ? 0.95 : 0.70
        const tigerWeight = [dirT * tEmb, dirT * tEmb]
        return [
          { ...base, ...(left.leaf !== undefined ? { leaf: left.leaf } : {}), weight: tigerWeight, fixed: true },
          { ...turned, part: base.part, source: base.source, native: base.native, origin: base.origin,
            target: rightBox, flips: turned.flips.map(flip => ({ ...flip, about: pivot })),
            weight: tigerWeight, fixed: true },
          { ...shell, target: shellBox, weight: [dirS * 0.05, dirS * 0.05], fixed: true },
        ]
      }
      if (left.origin === 'glyph 虎' && turned.origin === 'glyph 虎') {
        const dirT = growthDirection(left), dirS = growthDirection(shell)
        const tEmb = nested ? 0.95 : 0.70
        const tigerWeight = [dirT * tEmb, dirT * tEmb]
        return [
          { ...left, target: leftBox, weight: tigerWeight, fixed: true },
          { ...turned, target: rightBox, flips: turned.flips.map(flip => ({ ...flip, about: pivot })),
            weight: tigerWeight, fixed: true },
          { ...shell, target: shellBox, weight: [dirS * 0.05, dirS * 0.05], fixed: true },
        ]
      }
      if (!['host 虤', 'learned 虤', 'learned 䖘', 'host 䖘'].includes(left.origin) || turned.origin !== 'glyph 虎') return parts
      // Both tigers occupy the same band. Rotate the same left-hand cut to preserve its stroke weight.
      const tigers = [
        { ...left, target: leftBox },
        { ...turned, part: left.part, source: left.source, native: left.native, origin: left.origin,
          weight: left.weight, target: rightBox, flips: turned.flips.map(flip => ({ ...flip, about: pivot })) },
      ]
      if (!composer.partial && composer.staticFace) {
        // Match the two cuts at their existing weight before reducing the lower component.
        composer.staticBalance([...tigers, { ...shell }])
        for (const tiger of tigers) tiger.fixed = true
      }
      // In Pen (WenKai/Kureedo), negative weight emboldens inward-winding strokes to match
      // the tigers above once 貝 is reduced into the lower band.
      return [...tigers, { ...shell,
        target: mapped([.06, 0, .94, .86], [0, 0, 1, 1], shell.target),
        weight: [-.30, -.30], fixed: true }]
    },
  },
  '⿲子子子': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 3) return parts
      const [left, middle, right] = parts
      if (composer.fontStyle === 'woodblock') {
        if (['子', '𪦸'].some(ch => composer.excluded?.(ch))) return parts
        if (!matches({ glyphs: { '𪦸': '27fb55b3ec51bbc4c620779065c1e409f0dc1fbe9006aa12315b616555880a52' } }, composer)) return parts
        const host = composer.glyph?.('𪦸')
        if (!host || !host.contours[0]) return parts
        // Use 𪦸's native rising-stroke (提) left 子 on both left and middle columns, matching Sans, Serif, FangSong, Regular, and Pen.
        const ti = derived(host, [host.contours[0]])
        const ink = composer.ink('𪦸')
        return [
          placed(ti, ti.box, left.target, ink, '子 from 𪦸'),
          placed(ti, ti.box, [middle.target[0], left.target[1], middle.target[2], left.target[3]], ink, '子 from 𪦸'),
          right,
        ]
      }
      if (!['fangsong', 'pen-writing'].includes(composer.fontStyle)) return parts
      if (left.origin === 'glyph 子' || middle.origin !== 'glyph 子') return parts
      // Give the middle 子 the same rising-stroke (提) side cut as the left column, matching Sans, Serif and Regular 𡦪.
      return [
        left,
        { ...middle, part: left.part, source: left.source, native: left.native, origin: left.origin,
          target: [middle.target[0], left.target[1], middle.target[2], left.target[3]] },
        right,
      ]
    },
  },
  '⿱林𤆍': linDaHuoFix,
  '⿱林⿱大火': linDaHuoFix,
  '⿱工口': gongKouFix,
  '𢀛': gongKouFix,
  '⿴口丶': {
    glyphs: {},
    apply(parts, composer) {
      if (!['fangsong', 'pen-writing', 'woodblock'].includes(composer.fontStyle) || parts.length !== 2) return parts
      const [mouth, dot] = parts, room = composer.roomFromInk('⿴', [mouth], mouth.target)
      if (!room) return parts
      const dotBox = boxOf(dot)
      const dx = centreX(room) - centreX(dotBox), dy = centreY(room) - centreY(dotBox)
      return [mouth, { ...dot, target: dot.target.map((v, i) => v + (i % 2 ? dy : dx)) }]
    },
  },
  [WEALTH_IDS]: {
    glyphs: {},
    apply(parts, composer, region) {
      const boxes = wealthBoxes(WEALTH_IDS, composer.fontStyle, region, composer.face)
      const spec = wealthLayout[composer.fontStyle]
      if (!boxes || !spec || parts.length !== boxes.length) return parts
      return parts.map((part, i) => {
        let base = i === 4 ? cleanRegularBird(part, composer, boxes[i]) : { ...part, target: boxes[i] }
        if (i === 5 && composer.fontStyle === 'sans' && !composer.excluded?.('貝')) {
          const bei = composer.glyph?.('貝')
          if (bei) base = placed(bei, bei.box, boxes[i], composer.ink('貝'), 'glyph 貝')
        }
        const dir = growthDirection(base)
        const [ex, ey] = spec.embolden[i]
        return { ...base, weight: [dir * ex, dir * ey], fixed: true }
      })
    },
  },
  '⿰𭃂尤': {
    glyphs: { 那: '01053051d8d88a7b1897eaf9ce7cfa94a5ec113e2512adddfca040b9a94943cc' },
    apply(parts, composer, region) {
      if (composer.fontStyle !== 'fangsong' || ['那', '𭃂', '尤'].some(ch => composer.excluded(ch))) return parts
      const donor = composer.glyph('那'), you = composer.glyph('尤')
      if (!donor || !you) return parts
      // Contour 0 draws the knife with both crossbars. Contour 1 is the right-hand 阝.
      const knife = derived(donor, [donor.contours[0]])
      const cell = box => mapped(box, [0, 0, 1, 1], region)
      const right = parts.at(-1)
      if (right?.origin === 'learned 就') {
        return [
          placed(knife, knife.box, cell([0.020, 0.032, 0.505, 0.948]), composer.ink('那'), '𭃂 from 那'),
          { ...right, target: cell([0.370, 0.025, 0.980, 0.978]) },
        ]
      }
      return [
        placed(knife, knife.box, cell([0.015, 0.035, 0.500, 0.945]), composer.ink('那'), '𭃂 from 那'),
        placed(you, you.box, cell([0.455, 0.025, 0.985, 0.978]), composer.ink('尤'), 'glyph 尤'),
      ]
    },
  },
  '⿰虍刂': {
    glyphs: {},
    apply(parts, composer, region) {
      if (composer.fontStyle !== 'regular' || ['劇', '虍', '七', '刂'].some(ch => composer.excluded(ch))) return parts
      if (!matches({ glyphs: REGULAR_HU_KNIFE_GLYPHS }, composer)) return parts
      const hu = composer.glyph('虍'), qi = composer.glyph('七'), donor = composer.glyph('劇')
      if (!hu || !qi || !donor || hu.contours.length < 1 || qi.contours.length < 1 || donor.contours.length < 4) return parts
      const fullHu = regularHuPart(hu, qi)
      const knife = derived(donor, [donor.contours[2], donor.contours[3]])
      const frame = box => mapped(box, [0, 0, 1, 1], region)
      const atRoot = Boolean(region && composer.face && region.every((v, i) => Math.abs(v - composer.face[i]) < 1))
      const left = placed(fullHu, fullHu.box, frame([0, 0.005, 0.678, 1.005]), composer.ink('虍'), '虍 with 七')
      const right = placed(knife, knife.box, frame([0.702, -0.015, 0.99, 0.978]), composer.ink('劇'), '劇 刂')
      if (atRoot) { left.fixed = true; right.fixed = true }
      return [left, right]
    },
  },
  '⿲𠂤日千': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 3) return parts
      const frame = union(parts.map(part => part.target))
      if (composer.fontStyle === 'fangsong' || composer.fontStyle === 'regular') {
        // In 𧗧 the central 日 spans about three quarters of the full ink height.
        const [left, sun, right] = parts
        const inset = composer.fontStyle === 'regular' ? .12 : .135
        const height = heightOf(frame)
        // Shortening 日 changes stroke balancing. Extend the flanks to restore the original ink bounds.
        const limits = composer.fontStyle === 'regular' ? [0, -.0066, 1, 1.0066] : [0, -.0084, 1, 1.0097]
        const outer = mapped(limits, [0, 0, 1, 1], frame)
        return [{ ...left, target: mapped(left.target, frame, outer) }, { ...sun, target: [sun.target[0], frame[1] + inset * height,
          sun.target[2], frame[3] - inset * height] }, { ...right, target: mapped(right.target, frame, outer) }]
      }
      if (composer.fontStyle !== 'pen-writing') return parts
      // 日 is the short middle column. Give 千 room for its crossbar beside it.
      const boxes = [[0, .0233, .3438, .9767], [.3837, .1588, .6478, .8412], [.6797, -.0018, .9966, 1.0018]]
      return parts.map((part, i) => ({ ...part, target: mapped(boxes[i], [0, 0, 1, 1], frame),
        weight: i === 0 ? [0, -.10] : i === 1 ? [-.68, -.20] : [-.60, -.12], fixed: true }))
    },
  },
  '⿰舟邊': {
    glyphs: {},
    apply(parts, composer, region) {
      if (parts.length !== 2 || !['fangsong', 'regular', 'pen-writing', 'woodblock'].includes(composer.fontStyle)) return parts
      const [boat, border] = parts
      if (composer.fontStyle !== 'regular') {
        const frame = union(parts.map(part => part.target))
        const move = Math.max(0, (border.target[0] - boat.target[2] - .018 * widthOf(frame)) / 2)
        return parts.map((part, i) => ({ ...part, target: part.target.map((v, axis) => axis % 2 ? v : v + (i ? -move : move)) }))
      }
      // In Regular, learned 艭 + glyph 邊 sit in a vertically short box (~809 u)
      // compared to standalone TW-Kai 邊 (908 u) and the other faces (891–923 u).
      // Expand the root frame to a full two-column cell and give 邊 its full height
      // and right-column width without compressing 辶.
      const atRoot = region && composer.face && region.every((v, i) => Math.abs(v - composer.face[i]) < 1)
      const frame = atRoot
        ? mapped([-0.059, -0.014, 1.055, 1.026], [0, 0, 1, 1], region)
        : union(parts.map(part => part.target))
      return [
        { ...boat, target: mapped([0, 0.02, 0.35, 0.985], [0, 0, 1, 1], frame) },
        { ...border, target: mapped([0.355, 0, 1, 1], [0, 0, 1, 1], frame) },
      ]
    },
  },
  '⿱龹幸': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 2 || composer.excluded('幸')) return parts
      const xing = composer.glyph('幸')
      if (!xing) return parts
      const [top, bottom] = parts, frame = union([top.target, bottom.target])
      const upperBox = composer.fontStyle === 'pen-writing'
        ? mapped([.06, .50, .94, 1], [0, 0, 1, 1], frame)
        : composer.fontStyle === 'woodblock'
          ? mapped([.04, .53, .96, 1], [0, 0, 1, 1], frame)
          : composer.fontStyle === 'serif'
            ? mapped([.04, .50, .96, 1], [0, 0, 1, 1], frame)
            : top.target
      const upper = { ...top, target: upperBox }
      const fw = frame[2] - frame[0], fh = frame[3] - frame[1], cx = (frame[0] + frame[2]) / 2
      const minW = composer.fontStyle === 'pen-writing' ? 0.84 : 0.78
      const bw = Math.min(fw * 0.90, Math.max(bottom.target[2] - bottom.target[0], fw * minW))
      const size = 200, mid = size >> 1
      const mt = fill(groupRings([{ ...upper, flips: [] }], 16), size, frame)
      // Raise the unstretched 幸 from the baseline until it meets 龹's left and right legs
      // without driving its central stem across 龹's lower bar.
      const probe = frac => {
        const box = [cx - bw / 2, frame[1], cx + bw / 2, frame[1] + frac * fh]
        const cand = placed(xing, xing.box, box, composer.ink('幸'), 'glyph 幸')
        const mb = fill(groupRings([cand], 16), size, frame)
        let left = 0, right = 0, center = 0
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!mt[r * size + c] || !mb[r * size + c]) continue
            if (Math.abs(c - mid) <= 8) center++
            else if (c < mid) left++
            else right++
          }
        }
        return { cand, left, right, center }
      }
      let best = null
      for (let step = 520; step <= 780; step += 5) {
        const res = probe(step / 1000)
        if (res.center > 0) {
          if (!best) best = probe((step - 5) / 1000).cand
          break
        }
        if (res.left > 0 && res.right > 0) {
          best = res.cand
          break
        }
      }
      return [upper, best ?? probe(0.64).cand]
    },
  },
  [INCOME_IDS]: {
    glyphs: {},
    apply(parts, composer, region) {
      const boxes = incomeBoxes(INCOME_IDS, composer.fontStyle, region, composer.face)
      if (!boxes) return parts
      if (parts.length === 5 && parts[0].origin !== 'glyph 𪰍') {
        return parts.map((part, i) => ({ ...part, target: boxes[i] }))
      }
      // Exports that carry encoded 𪰍 collapse ⿰日斗 into one glyph in non-separated mode;
      // draw 日 and 斗 separately so normal and separated modes match at any nesting depth.
      if (parts.length === 4 && parts[0].origin === 'glyph 𪰍') {
        const top = union([boxes[0], boxes[1]])
        if (typeof composer.drawNode === 'function') {
          const split = Object.create(composer)
          split.separate = true
          const pair = split.drawNode(['⿰', '日', '斗'], top, false)
          if (pair.length === 2) {
            return [
              { ...pair[0], target: boxes[0] },
              { ...pair[1], target: boxes[1] },
              ...parts.slice(1).map((part, i) => ({ ...part, target: boxes[i + 2] })),
            ]
          }
        }
        return [{ ...parts[0], target: top }, ...parts.slice(1).map((part, i) => ({ ...part, target: boxes[i + 2] }))]
      }
      return parts
    },
  },
  '⿱投石': {
    glyphs: {},
    apply(parts, composer) {
      const [hand, stone] = parts
      if (parts.length !== 2) return parts
      if (composer.fontStyle === 'pen-writing' && hand.origin === 'glyph 投') {
        // The complete 投 shrinks into a shallow row; bring its strokes up to the weight of 石.
        return [{ ...hand, weight: [-.65, -.65], fixed: true }, stone]
      }
      if (composer.fontStyle !== 'regular') return parts
      const frame = union([hand.target, stone.target])
      return [{ ...hand, target: mapped([0.0161, 0.521, 0.9991, 1.002], [0, 0, 1, 1], frame) },
        // Center the ink of 石 below 投 as in 硩 and 磐. Its 口 pulls the ink right of the box center.
        { ...stone, target: mapped([0.0, -0.0, 0.8121, 0.481], [0, 0, 1, 1], frame) }]
    },
  },
  '⿰貝並': {
    glyphs: { 賦: 'adc3e80a626f45b4c611c368dea0e198bdd174b707ae9a4ea65fcf2e900f19bd' },
    apply(parts, composer) {
      if (composer.fontStyle !== 'fangsong' || parts.length !== 2) return parts
      const [shell, aligned] = parts, source = composer.glyph('賦')
      if (shell.part.contours.length !== 3 ||
          !shell.part.contours.every((contour, i) => contour === source.contours[i + 1])) return parts
      // The host cut owns the three separate contours of 貝. Its right foot runs
      // into the baseline of 武, between commands 25 and 31 of their shared contour.
      const foot = contourSections(source.contours, [0, 25, 31])
      const part = { ...shell.part, contours: [...shell.part.contours, foot] }
      if (part.strokes && source.strokes?.some(([id, cs]) => id === 6 && cs.length === 1 && cs[0] === 0))
        part.strokes = [...part.strokes, [6, [3]]]
      return [{ ...shell, part }, aligned]
    },
  },
  '⿰水行': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 2) return parts
      const [water, walk] = parts
      // These hosts spell the left side with 氵. R+02BE writes the full 水.
      if (!['learned 沼', 'learned 洽', 'learned 泊', 'transplant 汭', 'host 汳'].includes(water.origin)) return parts
      if (composer.excluded('水')) return parts
      let origin = 'glyph 水'
      let donorChar = '水'
      let glyph = composer.glyph('水')
      if (!glyph) return parts
      const donor = WATER_XING_DONORS[composer.fontStyle]
      const record = donor && !composer.excluded(donor.char) && composer.glyphRecord(donor.char)
      if (record && hexOf(JSON.stringify(record.p)) === donor.hash) {
        const host = partOf(record)
        glyph = derived(host, donor.contours.map(i => host.contours[i]))
        donorChar = donor.char
        origin = `水 from ${donorChar}`
      }
      if (!composer.partial) {
        if (composer.weighted) composer.balance(parts)
        else if (composer.staticFace) composer.staticBalance(parts)
      }
      const inkOf = part => union(groupRings([part], 24).map(pointsBox))
      const left = inkOf(water), right = inkOf(walk), frame = union([left, right])
      // The full 水 needs a two-sided column. Keep each part's vertical extent.
      const width = widthOf(frame)
      const leftRoom = [frame[0], left[1], frame[0] + .43 * width, left[3]]
      const rightRoom = [frame[0] + .46 * width, right[1], frame[2], right[3]]
      const full = placed(glyph, glyph.box, leftRoom, composer.ink(donorChar), origin)
      const neighbour = { ...walk, target: mapped(walk.target, right, rightRoom), fixed: true }
      if (!composer.partial && composer.staticFace) composer.staticBalance([full, neighbour])
      return [{ ...full, target: mapped(full.target, inkOf(full), leftRoom), fixed: true }, neighbour]
    },
  },
  '⿸厂𤿁': {
    glyphs: { '𤿁': ['265b41d9c34f6df9803deb35bcb60c79e090b55b7dac28605f1fa979e15c0435',
      '04a5aa68d4ac68d4e9f9a3ba91d78abe33e8adc0c8febc265361b35ce190b628'] },
    apply(parts, composer) {
      const [shell, inner] = parts, sans = composer.fontStyle === 'sans'
      if ((!sans && composer.fontStyle !== 'regular') || parts.length !== 2 || inner.origin !== 'glyph 𤿁' ||
          shell.origin !== (sans ? 'learned 厲' : 'learned 原')) return parts
      if (!composer.partial) {
        if (composer.weighted) composer.balance(parts)
        else if (composer.staticFace) composer.staticBalance(parts)
      }
      const [left, bottom, right, top] = union(groupRings([inner], 24).map(pointsBox))
      const width = sans ? .976 : .94
      // The six Sans counters close when its horizontal strokes take the full heavy master.
      const fitted = sans ? { ...inner, weight: [inner.weight[0], Math.min(inner.weight[1], .2)] } : inner
      const ink = union(groupRings([fitted], 24).map(pointsBox))
      // The upper 白 grazes the roof, and the lower-left 白 crosses the slope.
      // Keep the right edge and baseline of the encoded interior in place.
      const room = [right - width * (right - left), bottom, right, bottom + .97 * (top - bottom)]
      return [{ ...shell, fixed: true }, { ...fitted, fixed: true, target: mapped(inner.target, ink, room) }]
    },
  },
  '⿵门斗': penDoor('斗'),
  '⿵门T': penDoor('T'),
  '⿰𛂦方': {
    glyphs: {},
    apply(parts, composer, region) {
      if (!['fangsong', 'regular'].includes(composer.fontStyle) || parts.length !== 2 ||
          composer.excluded('𛂦') || composer.excluded('方')) return parts
      // Encoded 𭤪 gives the kana and 方 adjacent, full-height columns.
      const kana = composer.glyph('𛂦'), side = composer.glyph('方')
      if (!kana || !side) return parts
      const cell = box => mapped(box, [0, 0, 1000, 1000], region)
      return [placed(kana, kana.box, cell([28, 38, 475, 960]), composer.ink('𛂦'), 'glyph 𛂦'),
        placed(side, side.box, cell([512, 24, 968, 960]), composer.ink('方'), 'glyph 方')]
    },
  },
  '⿱艹堀': {
    glyphs: {
      堀: 'f43243bd31c0029a0b42e359bec3243f319aa4d4d8c8500f62e67fb1f5a69542',
      '䕋': '41fe0e171f99af334c530521fd232c29532c4f566d3435eb8f064f148ce2f740',
      '䓛': '24db65003a6ef60f8a9efcece91167f5bb035ea042a02da399a8babbf48e11e8',
    },
    apply: penGrassKu,
  },
  '⿰身花': {
    glyphs: {},
    apply(parts, composer) {
      const [body, flower, grass] = parts
      if (composer.fontStyle !== 'regular' || parts.length !== 3 ||
          body.origin !== 'learned 躭' || flower.origin !== 'glyph 花 kept' || grass.origin !== 'TW-Kai: 艹') return parts
      const columns = [{ ...body }, { ...flower }]
      const stems = columns.map(p => p.part.contours[0]?.width)
      const growth = composer.stem0.map(([light, heavy]) => heavy - light)
      if (stems.some(stem => !stem || stem.some(w => w <= 0)) || growth.some(step => step <= 0)) return parts
      if (!composer.partial) {
        const group = [...columns, { ...grass }], stroke = composer.stroke
        try {
          if (composer.weighted) composer.balance(group)
          else if (composer.staticFace) composer.staticBalance(group)
        } finally {
          composer.stroke = stroke
        }
      }
      const scales = columns.map(scaleOf)
      if (scales.some(scale => scale.some(s => s <= 0))) return parts
      // The geometric mean gives the two scaled stems reciprocal adjustment factors.
      const aim = [0, 1].map(axis => Math.sqrt(
        stems[0][axis] * scales[0][axis] * stems[1][axis] * scales[1][axis]))
      const ink = p => union(groupRings([p], 24).map(pointsBox))
      return [...columns.map((p, i) => {
        const weight = aim.map((width, axis) => {
          const adjustment = (width / scales[i][axis] - stems[i][axis]) / growth[axis]
          return Math.max(-0.6, Math.min(1, adjustment))
        })
        const revised = { ...p, weight, fixed: true }
        // Both pieces retain their previous visible bounds, including the brush tips.
        revised.target = mapped(p.target, ink(revised), ink(p))
        return revised
      }), grass]
    },
  },
  '⿰魚遂': {
    glyphs: {},
    apply(parts, composer) {
      if (composer.fontStyle !== 'fangsong' || parts.length !== 2) return parts
      const [fish, follow] = parts
      if (fish.origin !== 'learned 鯝' || follow.origin !== 'learned 𬭼') return parts
      const left = boxOf(fish), right = boxOf(follow)
      // In 鰱, the back of 魚 and the turns of 辶 interlock along the centre.
      const gap = right[0] - left[2]
      if (gap <= 0 || widthOf(left) <= 0 || widthOf(right) <= 0) return parts
      // The fish's outermost point and the tip of 辶 fall on different rows.
      // Share the empty strip in proportion to the ink widths, fixing both outer edges.
      const scale = 1 + gap / (widthOf(left) + widthOf(right))
      const widen = (part, edge) => ({ ...part, target: part.target.map((v, i) =>
        i % 2 ? v : edge + (v - edge) * scale) })
      return [widen(fish, left[0]), widen(follow, right[2])]
    },
  },
  '⿰忄実': {
    glyphs: {},
    apply: heartColumnSpacing,
  },
  '⿰忄實': {
    glyphs: {},
    apply: heartColumnSpacing,
  },
  '⿱一丛': {
    glyphs: { '丛': ['6101a4a331e919f7901aefbd3fb9feaec8802bb6daef6a46bea98fab1d35f811', 'dfc25b96a72d8ac1aa6559b6223e05b939b4899098b70cf468fb889a233a6b1f'] },
    apply(parts, composer) {
      const [bar, lower] = parts
      if (!['sans', 'serif'].includes(composer.fontStyle) || parts.length !== 2 || lower.origin !== 'glyph 丛') return parts
      // Inset the two people between the bars. The broad bottom contour is 丛’s own 一.
      const [l, b, r, t] = lower.source
      const bottomInset = composer.fontStyle === 'serif' ? 0.09 : 0.06
      const inset = shifted(lower, (_x, y, box) => widthOf(box) > 0.8 * (r - l)
        ? 0 : bottomInset * (t - b) - 0.14 * (y - b))
      const source = union(inset.part.contours.map(c => pointsBox(c.light)))
      inset.part.box = source
      return [bar, { ...inset, source, target: mapped(source, lower.source, lower.target) }]
    },
  },
  '⿰未⿱成公': {
    glyphs: { '未': '86de49086c3f6a0d4443132473553216c9228682c8a129c9f76ae916b99cb427' },
    apply(parts, composer) {
      if (composer.fontStyle !== 'pen-writing' || composer.excluded('未') || parts.length !== 3 || parts[0].origin !== 'host 㲠') return parts
      // 㲠 supplies a squat upper-left 未. Its broad bars grow heavy when stretched to a full column.
      const [wei, cheng, gong] = parts
      const glyph = composer.glyph('未')
      // Keep the host cut in the group's weight calculation so 成 and 公 retain their original ink.
      const finishOutline = part => {
        const [left, bottom, right, top] = part.target
        const inset = 0.06 * (top - bottom)
        return placed(glyph, glyph.box, [left, bottom + inset, right, top - inset], composer.ink('未'), 'glyph 未', [-0.7, -0.25])
      }
      return [{ ...wei, finishOutline }, cheng, gong]
    },
  },
  '⿰舟苗': {
    glyphs: {},
    apply(parts, composer) {
      const boat = parts[0]
      if (composer.fontStyle !== 'regular' || !composer.staticFace || composer.partial || composer.excluded('舳') ||
          boat?.origin !== 'learned 艃' || boat.fixed) return parts
      // In 舳 the narrow boat sits beside the enclosed 由, as it does beside 苗’s 田.
      const record = composer.glyphRecord('舳')
      if (record?.v !== 1 || !record.ls?.舟?.length ||
          hexOf(JSON.stringify(record.p)) !== '69594bf137680197f31cc87bd11c7899a30d9f11cc7c259d727bd14a2c5c47a8') return parts
      const cut = cutContours(partOf(record), record.ls.舟)
      const finishOutline = p => fitInk(placed(cut, cut.box, p.target, p.native, '舟 from 舳'), p)
      return [{ ...boat, finishOutline }, ...parts.slice(1)]
    },
  },
  // 𠷃 (BabelStone: ⿰口⿳穴𠆢又) has a broad, shallow 又. Its component's
  // proportions also occur in 𥔉. Keep both inner parts within 穴's outer span.

  '⿰車ト': {
    glyphs: { ト: 'ab453d8c58c4b817de9f562aaec9f1a600d347b59257584f93ff451e3d087c93' },
    apply(parts, composer) {
      if (composer.fontStyle !== 'regular' || !composer.staticFace || composer.partial || parts.length !== 2) return parts
      const [car, kana] = parts
      if (car.fixed || kana.fixed || car.origin !== 'learned 䡎' || kana.origin !== 'glyph ト' || composer.excluded('軋')) return parts
      const record = composer.glyphRecord('軋')
      if (record?.v !== 1 || hexOf(JSON.stringify(record.p)) !== '2bc1ae0f90e8ec4da0e920154e1b30487cd0a3f157fe252070b673a885244c1d') return parts
      // 軋 places 車 beside a single stroke. Its last contour is the right-hand hook.
      const column = cutContours(partOf(record), [0, 1, 2, 3, 4])
      const buRecord = !composer.excluded('卜') && composer.glyphRecord('卜')
      const right = buRecord?.v === 1 ? partOf(buRecord) : null
      return [
        { ...car, finishOutline: p => fitInk(placed(column, column.box, p.target, p.native, '車 from 軋'), p) },
        // At this width the native 卜 needs a small lift to retain the approved upright and arm weights.
        { ...kana, finishOutline: p => fitInk(right
          ? placed(right, right.box, p.target, p.native, 'glyph 卜', [0.17, 0.08])
          : { ...p, weight: [-0.8, -0.6] }, p) },
      ]
    },
  },
  '⿰生意': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 2 || !['regular', 'pen-writing'].includes(composer.fontStyle)) return parts
      let [sheng, yi] = parts
      if (composer.fontStyle === 'pen-writing') {
        const frame = union([sheng.target, yi.target])
        const move = Math.max(0, (yi.target[0] - sheng.target[2] - .008 * widthOf(frame)) / 2)
        return [sheng, yi].map((part, i) => ({ ...part, target: part.target.map((v, axis) => axis % 2 ? v : v + (i ? -move : move)) }))
      }
      if (!composer.excluded('甥') &&
          matches({ glyphs: { '甥': '8db2f5156d8bd3fbc122c207d283f5cd1372a975944f82539c440174e6852fce' } }, composer)) {
        const donor = composer.glyph('甥'), left = derived(donor, [donor.contours[0]])
        sheng = placed(left, left.box, sheng.target, composer.ink('甥'), 'host 甥')
      }
      // The raised foot of left-hand 生 tucks beside 意. Keep both columns near the same baseline.
      const frame = union(parts.map(part => part.target))
      return [{ ...sheng, target: mapped([0, .035, .43, .965], [0, 0, 1, 1], frame) },
        { ...yi, target: mapped([.438, 0, 1, 1], [0, 0, 1, 1], frame) }]
    },
  },
  '⿳吅工吅': {
    glyphs: { '工': '681e3af08c44f984ad14700a49907b9839eb996d42adde52e2e86b6ea4a35277' },
    apply(parts, composer) {
      if (composer.fontStyle !== 'fangsong') return parts
      const middle = parts.findIndex(p => p.origin === 'glyph 工')
      const below = parts.length - middle - 1
      if (middle < 1 || middle > 2 || below < 1 || below > 2) return parts
      if (parts.every(p => p.fixed)) return parts
      const gong = composer.glyph('工')
      if (!(gong.contours[0]?.width?.[1] > 0) || parts.some(p => !p.part?.contours?.length)) return parts
      const frame = union(parts.map(p => p.target))
      // Each 吅 can be one host cut or two separately drawn mouths.
      const rows = [parts.slice(0, middle), [parts[middle]], parts.slice(middle + 1)]
      const bands = [[0.10, 0.67, 0.90, 1], [0, 0.37, 1, 0.64], [0.10, 0, 0.90, 0.33]]
      const fitted = rows.flatMap((row, index) => {
        const band = mapped(bands[index], [0, 0, 1, 1], frame)
        const bounds = union(row.map(p => p.target))
        return row.map(p => ({ ...p, target: mapped(p.target, bounds, band) }))
      })
      // Use the heaviest mouth horizontal as the weight of the two long bars.
      const mouths = fitted.filter((_, i) => i !== middle)
      const widths = mouths.map(p => (p.part.contours[0]?.width?.[1] ?? gong.contours[0].width[1]) * scaleOf(p)[1])
      fitted[middle] = shortenGong(fitted[middle], gong, Math.max(...widths))
      const original = parts.map(p => ({ ...p }))
      // Measure both layouts at their final weights without changing a sibling enclosure's stroke.
      const stroke = composer.stroke
      try {
        for (const group of [original, fitted]) {
          if (!composer.partial && composer.weighted) composer.balance(group)
          else if (!composer.partial && composer.staticFace) composer.staticBalance(group)
        }
      } finally {
        composer.stroke = stroke
      }
      const rowRings = [fitted.slice(0, middle), [fitted[middle]], fitted.slice(middle + 1)].map(g => groupRings(g, 24))
      const after = union(rowRings.flat().map(pointsBox))
      const topGap = verticalGap(rowRings[0], rowRings[1], after)
      const bottomGap = verticalGap(rowRings[1], rowRings[2], after)
      if (topGap && bottomGap && topGap.min > 0 && bottomGap.min > 0) {
        const gongBox = union(rowRings[1].map(pointsBox))
        const lo = Math.max(after[1] - gongBox[1], -bottomGap.min / 2)
        const hi = Math.min(after[3] - gongBox[3], topGap.min / 2)
        const shift = Math.max(lo, Math.min(hi, (topGap.median - bottomGap.median) / 2))
        const t = fitted[middle].target
        fitted[middle] = { ...fitted[middle], target: [t[0], t[1] + shift, t[2], t[3] + shift] }
      }
      const before = union(groupRings(original, 24).map(pointsBox))
      return fitted.map(p => ({ ...p, fixed: true, target: mapped(p.target, after, before) }))
    },
  },
  // As in 堇's lower body, 口 crosses the stem above both of 土's horizontal bars.
  '⿻口土': {
    glyphs: { '口': '412b5a81c5efb7a5f824853645e81e3aea284eb92b129004596757cdba72cc17',
      '土': '9c2d33ff79e57ea5d21a905b5a319697d917da892271e6cfffae7c5581898373' },
    apply(parts, composer) {
      const mouth = partFrom(parts, 'glyph 口'), earth = partFrom(parts, 'glyph 土')
      if (!mouth || !earth) return parts
      const [x, y, right, top] = composer.face, width = right - x, height = top - y
      const mouthTarget = [x + 0.14 * width, y + 0.46 * height, right - 0.14 * width, y + 0.86 * height]
      let body = { ...earth, target: [x + 0.02 * width, y, right - 0.02 * width, top] }
      const bars = barsOf(body)
      if (bars.length > 1) {
        const upper = bars.at(-1)
        body = respanned(body, upper.index, x + 0.08 * width, right - 0.08 * width)
        body = lowered(body, [upper.index], Math.max(0, centreY(upper.box) - (y + 0.25 * height)))
      }
      return parts.map(part => part === mouth ? { ...part, target: mouthTarget } : part === earth ? body : part)
    },
  },
  // 卝's terminals must clear 干's first bar, as the right side of 哶 does.
  // A whole 鰥 cut stretches the left strokes and carries a sweeping lower stroke.
  // Keep 遝’s left strokes and stem, and replace both right strokes with compact 丶 glyphs.
  // Use 呼’s own spacing when both upper pieces came from that glyph.
  '⿱呼乙': {
    glyphs: {},
    apply(parts, composer) {
      const [left, right, bottom] = parts
      if (composer.fontStyle === 'woodblock' && parts.length === 2 && left.origin === 'glyph 呼') {
        if (['呼', '口', '乙'].some(ch => composer.excluded?.(ch))) return parts
        const [x, y, end, top] = left.target
        const foot = Math.max(y, right.target[3] + 0.06 * (top - right.target[1]))
        if (foot >= top) return parts
        const upper = { ...left, target: [x, foot, end, top], fixed: true }
        if (!matches({ glyphs: { '呼': 'b73f8bbbd1687712617bf708c60d9514fa0ab8b48a557a30444751a8a9fb66e9' } }, composer)) return [upper, right]
        // Lower the two contours of 口 (indices 0, 1) so 口 sits balanced beside 乎 while raising 呼 clear of 乙.
        const dyMouth = -0.14 * heightOf(left.source)
        const contours = left.part.contours.map((c, i) => {
          if (i >= 2) return c
          const shift = coords => coords.map((v, j) => v + (j % 2 ? dyMouth : 0))
          return { ...c, light: shift(c.light), heavy: shift(c.heavy) }
        })
        const source = union(contours.map(c => pointsBox(c.light)))
        const [x0, y0, x1, y1] = right.target, inset = 0.06 * (x1 - x0)
        return [{ ...upper, source, target: mapped(source, left.source, upper.target),
          part: { ...left.part, box: source, contours } }, { ...right, target: [x0 + inset, y0, x1 - inset, y1], fixed: true }]
      }
      if (composer.fontStyle === 'regular' && parts.length === 2 && left.origin === 'glyph 呼') {
        const [x, y, end, top] = left.target
        const foot = Math.max(y, right.target[3] + 0.05 * (top - right.target[1]))
        if (foot >= top) return parts
        const upper = { ...left, target: [x, foot, end, top] }
        if (!matches({ glyphs: { '呼': '6b1060852f4620bd5824536997f9105af07b09003e159930435718d8a51d291a' } }, composer)) return [upper, right]
        // Lower the two contours of 口, and move 乎 and its dots together.
        const dx = 0.03 * widthOf(left.source), dy = -0.025 * heightOf(left.source)
        const contours = left.part.contours.map((c, i) => {
          const mouth = i < 2
          const offsetX = mouth ? 0 : dx, offsetY = mouth ? -0.09 * heightOf(left.source) : dy
          const shift = coords => coords.map((v, j) => v + (j % 2 ? offsetY : offsetX))
          return { ...c, light: shift(c.light), heavy: shift(c.heavy) }
        })
        const source = union(contours.map(c => pointsBox(c.light)))
        const [x0, y0, x1, y1] = right.target, inset = 0.10 * (x1 - x0)
        return [{ ...upper, source, target: mapped(source, left.source, upper.target),
          part: { ...left.part, box: source, contours } }, { ...right, target: [x0 + inset, y0, x1 - inset, y1] }]
      }
      if (parts.length !== 3 || left.origin !== 'host 呼' || right.origin !== 'host 呼') return parts
      const host = union([left.source, right.source]), row = union([left.target, right.target])
      const gap = Math.max(0, right.target[0] - left.target[2])
      row[1] = Math.max(row[1], bottom.target[3] + gap)
      if (row[1] >= row[3]) return parts
      const face = composer.fontStyle
      if (face === 'fangsong' && !composer.excluded('呼') &&
          matches({ glyphs: { '呼': '7dad688f1c5b8a9dafc7284970077d1ba7d4b50ef36240ae67b2d0ec9bed711d' } }, composer)) {
        const glyph = composer.glyph('呼')
        const frame = [bottom.target[0], bottom.target[1], bottom.target[2], row[3] + 0.025 * heightOf(row)]
        return [
          { ...right, part: glyph, source: glyph.box, native: composer.ink('呼'), origin: 'glyph 呼',
            target: mapped([0.06, 0.36, 0.94, 1], [0, 0, 1, 1], frame), weight: [0, 0], fixed: true },
          { ...bottom, target: mapped([0.16, 0, 0.86, 0.33], [0, 0, 1, 1], frame) },
        ]
      }
      if (composer.excluded('口')) return parts
      const mouth = composer.glyph('口')
      if (!mouth) return parts
      const mouthBox = mapped(left.source, host, row), rightBox = mapped(right.source, host, row)
      // The cuts can overlap in 呼. Leave room for the wider corners of a standalone 口.
      mouthBox[2] = Math.min(mouthBox[2], rightBox[0] - gap)
      if (mouthBox[0] >= mouthBox[2]) return parts
      const lip = placed(mouth, mouth.box, fitted(mouth.box, mouthBox, 1), composer.ink('口'), 'glyph 口')
      // WenKai’s second master draws a lighter mouth, so its heavier setting is below zero.
      const setting = mouthWeights[composer.fontStyle]
      if (setting && matches({ glyphs: { '口': setting[0] } }, composer)) {
        lip.weight = [setting[1], setting[1]]
        lip.fixed = true
      }
      const hu = { ...right, target: rightBox }
      if (face === 'serif') {
        const frame = [bottom.target[0], bottom.target[1], bottom.target[2], row[3]]
        return [
          { ...lip, target: mapped([0.085, 0.58, 0.36, 0.91], [0, 0, 1, 1], frame) },
          { ...hu, target: mapped([0.39, 0.41, 0.94, 1], [0, 0, 1, 1], frame) },
          { ...bottom, target: mapped([0.09, 0, 0.94, 0.37], [0, 0, 1, 1], frame) },
        ]
      }
      if (face === 'pen-writing') {
        const fittedBox = fitted(hu.source, rightBox, 1.25)
        const inset = (widthOf(rightBox) - widthOf(fittedBox)) / 2
        lip.target = [lip.target[0] + inset, lip.target[1], lip.target[2] + inset, lip.target[3]]
        hu.target = fittedBox
      }
      if (composer.fontStyle === 'pen-writing' && matches({ glyphs: { '呼': 'bfc223bec870e2306976f48830406872284ae282c08cc697bf4127fa55b44779' } }, composer)) {
        hu.weight = [-0.6, -0.6]
        hu.fixed = true
      }
      return [lip, hu, bottom]
    },
  },
  // ⿱一心: the top 一 is cut from a host whose bar fills a tall teacher band. In the two static
  // Kai faces it comes out much thicker than 心's strokes. The face's own 一 gives the bar its
  // height at the band's width. Regular Kai lowers it into the spare space above 心.
  // Fangsong’s learned 芯 overlaps the 亘 band, so lower the peak while holding the baseline.
  '⿱一心': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 2) return parts
      const [top, heart] = parts
      if (composer.fontStyle === 'fangsong' && top.origin === 'learned 亘' && heart.origin === 'learned 芯') {
        const [x, base, end, peak] = heart.target
        const ceiling = top.target[1] - 0.08 * (top.target[3] - base)
        if (ceiling >= peak || ceiling <= base) return parts
        return [top, { ...heart, target: [x, base, end, ceiling] }]
      }
      if (composer.fontStyle !== 'regular' && composer.fontStyle !== 'pen-writing') return parts
      const bar = composer.glyph('一')
      if (!bar) return parts
      const ownWidth = bar.box[2] - bar.box[0], ownHeight = bar.box[3] - bar.box[1]
      const width = top.target[2] - top.target[0]
      if (!(ownWidth > 0 && width > 0)) return parts
      const height = ownHeight * width / ownWidth
      const spare = Math.max(0, heightOf(top.target) - height)
      const peak = top.target[3] - (composer.fontStyle === 'regular' ? 0.65 * spare : 0)
      return [{ ...top, target: [top.target[0], peak - height, top.target[2], peak], fixed: true }, heart]
    },
  },
  // ⿻日丿 family: frame a clipped, centered glyph 丿 inside 昌’s wide lower 日 across all six
  // faces, with native short top ㇒ (for ⿱㇒⿻日丿 / ⿱⿱㇒⿻日丿十) and native lower 十
  // (for ⿱⿻日丿十 / ⿱⿱㇒⿻日丿十) so 丿 stops cleanly on 十’s bar as in native 𤰞/卑/俾.
  // ⿻日丿 retains the overlay 甲 + overlay 屮 fallback when 昌 is excluded or unmatched.
  '⿻日丿': {
    glyphs: {},
    apply(parts, composer, region) {
      const built = buildRiPieFamily(parts, composer, region, { hasTopPie: false, hasShi: false })
      if (built) return built
      const frame = partFrom(parts, 'overlay 甲'), slash = partFrom(parts, 'overlay 屮')
      if (!frame || !slash) return parts
      if (composer?.glyphRecord && !matches({ glyphs: { '甲': 'db4b5893a98a4005abf097b7100d8f9cf6eff88240aceb25c7b474b1ce9ce3ef',
        '屮': '52041b363c2da211e721574b5136ec16e60fc243bffae7d6116ff071ac0498d1' } }, composer)) return parts
      const bars = barsOf(frame)
      if (!bars.length) return parts
      const top = Math.max(...frame.part.contours.map(c => boxIn(frame, c)[3]))
      const thickness = Math.min(...bars.map(({ box }) => heightOf(box)))
      return parts.map(part => part === slash ? clippedAbove(part, part.part.contours.map((_, i) => i), top - thickness) : part)
    },
  },
  '⿱㇒⿻日丿': {
    glyphs: {},
    apply(parts, composer, region) {
      return buildRiPieFamily(parts, composer, region, { hasTopPie: true, hasShi: false }) ?? parts
    },
  },
  '⿱⿻日丿十': {
    glyphs: {},
    apply(parts, composer, region) {
      return buildRiPieFamily(parts, composer, region, { hasTopPie: false, hasShi: true }) ?? parts
    },
  },
  '⿱⿱㇒⿻日丿十': {
    glyphs: {},
    apply(parts, composer, region) {
      return buildRiPieFamily(parts, composer, region, { hasTopPie: true, hasShi: true }) ?? parts
    },
  },
  // ⿻二丿: 二 drawn on its own has its lower line sitting lower than 龵 draws the pair under a
  // 丿 — the font lifts that line towards the upper one. The lower bar keeps its width and rises.
  // ⿻一止 as the lower part of 𡋨 and 𢓩 draws it: the 一 crosses the stem a third of the way down,
  // leaving the head of 止 above it. Below the crossing, 止's right bar and left stroke sit as 正
  // sets them between its top line and base: the bar 46% of the way down that gap, the left stroke
  // starting 28.5% down. The strokes are found by where the outline's points lie, so a face that
  // joins 止 into one outline moves the same strokes. The left stroke is shortened below its head,
  // which keeps its shape.
  '⿻一止': {
    glyphs: { '止': ['d9cf7eaf2648b8013a21bd390043e9d8f757f7af0f35af748ec96357a65ea6d0', '5c3b9c7da7f4c9120ea1966ca6f3c7ffebfe374b344fff5e3e9b4ece8440201f',
      '057fcad4bac3a40f3749acaaec39e7beff5e18d0e01deb18b074bc3e06367174', '2e7bfdb342d36055f8d4138b9b64ceaa892cc6504d62ea76c696800d6faf3221',
      '5b6ad905a25d1b050e00cbf2880c5dbe39f474faace65f2ec048a660daf41103'] },
    apply(parts) {
      const stop = partFrom(parts, 'glyph 止'), bar = parts.find(part => part !== stop)
      if (!stop || !bar || heightOf(bar.target) > 0.2 * widthOf(bar.target)) return parts
      const [, y, , top] = boxOf(stop), height = top - y, thickness = heightOf(bar.target)
      const across = (/** @type {number} */ down) => ({ ...bar, target: [bar.target[0], top - down * height - thickness / 2, bar.target[2], top - down * height + thickness / 2] })
      const layout = stopLayout(stop)
      if (!layout) return parts
      const { stem, width, baseTop, leftTop } = layout, [low, high] = layout.bar, band = (high - low) / 2
      const line = across(0.33), [, sy] = scaleOf(stop)
      const under = stop.source[1] + (line.target[1] - stop.target[1]) / sy, gap = under - baseTop
      const drop = (low + high) / 2 - (under - 0.46 * gap), rise = under - 0.285 * gap - leftTop
      const neck = leftTop - 0.15 * (leftTop - baseTop), stretch = (neck + rise - baseTop) / (neck - baseTop) - 1
      // A contour of its own moves whole; in a joined outline, the points on the stroke's side do.
      const body = shifted(stop, (x, y, box) => {
        if (y > low - band && y < high + band && (x > stem || box[1] > low - band && box[3] < high + band)) return -drop
        if (y > baseTop && (x < stem - 0.1 * width || box[2] < stem)) return y >= neck ? rise : (y - baseTop) * stretch
        return 0
      })
      return parts.map(part => part === stop ? body : part === bar ? line : part)
    },
  },
  // ⿱𠂉一: the cut of 監's right side leaves the 一 short; as the component's lower line it runs
  // out to the face's right edge, five percent in from the left.
  // ⿱𠂉丶: the 丶 is taken from 遝, whose lower dot is a 捺, and fills the band as one. The 丶
  // glyph is reduced within the local face and lifted, as 今 and 厶 set the dot.
  // ⿸⿹丅丿丨, the G-source left part of 𡉹, 𣂘 and 𥘱 (T writes ⿸⿹丅丿丶, 示 under its top bar),
  // after SimSun-ExtB's drawing: the bar spans the cell from 6% in and the stem stands at its middle.
  // The 丿 and the 丨 hang either side of the stem from 24% below the top, the 丿 down to 7% above
  // the foot and the 丨, the face's own glyph, to 11% above it. The three strokes share one width.
  // The 丿 and the 丨 are drawn at the scale that gives them the stem's, which a static face keeps;
  // a weighted face's balance then restores the stem's own width at any scale as far as the heavy
  // master reaches, and weights the two as it weights the stem. Of the white between the cell's
  // left edge and the stem, less the 丿's stroke, 38% lies between the 丿's head and the stem, and
  // the tail is drawn in to the rest, so the head keeps its weight. Of the white between the stem
  // and the cell's right edge, less the 丨, 53% lies between the stem and the 丨, and no less than
  // 0.8 of a stroke where heavy strokes fill a narrow cell.
  '⿸⿹丅丿丨': {
    glyphs: {
      '丅': ['78dcd9aa0146cd9317b3cb7455389db2cc8f21df17d072493358c5efb0ed98fd', 'f2668a2d4aa3d88c538ddcecd7a48f607521f1be4f5e4b53d786ff9de7d8445d',
        'c855dc3aa69a0b863c3062a014e876708b73d2b3b213773f679529340d4dcbdf', '5c45e7e1ea0d588d8d6d80706db05a36fee0b6ff51766d296d908483d81db0b8'],
      '丿': ['be6e7c77ed22a138be59cae82446668db20e3f4a9ecd6cf3beaa3e60b9777751', '12e1853850e8835f94404d0791cbab5c3699809e4343e8e04a636126138fa7d9',
        '28ae5a6b2a054b8427219468f99f957470444028396162ba75dfa52335a4016e', 'ea4cd61f8ca90215144de4b8b1f0e4387c61097afd0b5820c7bb204d5c75d46e'],
      '丨': ['7a86fb1164e56134835216c1085defdbce640b035e60a788677eb53f6af77129', '9e418e5a6f65e3857fb1f5e8b976250e544ee7cdaaecde9555f6e854ca884f1c',
        '5ee12cda66677f02028da080932fc19f68bd23c83e5d30d11cf5509060aca6ae', 'aabe4c0f157f163a2d1a12310696bebac525fadea126faa8ad176029dc6bfc37'],
    },
    apply(parts, composer, region = composer.face) {
      const tee = partFrom(parts, 'glyph 丅'), slash = partFrom(parts, 'glyph 丿'), stroke = parts.find(part => part !== tee && part !== slash)
      const glyph = composer.glyph('丨')
      if (!tee || !slash || !stroke || parts.length !== 3 || !glyph) return parts
      const source = union(glyph.contours.map(contour => pointsBox(contour.light)))
      // The 丿 and the 丨 carry 丅's ink, and the 丨 a box of 丅's breadth, so the balance weights
      // them as it weights the stem and stops them at the heavy master where it stops the stem.
      const line = { ...placed(derived(glyph, glyph.contours, source), source, source, tee.native, 'glyph 丨'), balanceBox: tee.source.slice() }
      const stem = strokeAt(tee, 0.5), head = strokeAt(slash, 0.75), own = strokeAt(line, 0.5)
      if (!stem || !head || !own) return parts
      const [x, y, right, top] = region, width = right - x, height = top - y
      const bar = { ...tee, target: [x + 0.06 * width, y, right, top] }, [sx] = scaleOf(bar)
      // The width the strokes end at, and where the stem stands.
      const thick = composer.weighted ? Math.min(stem.width, (strokeAt(tee, 0.5, true) ?? stem).width * sx) : stem.width * sx
      const middle = bar.target[0] + (stem.middle - tee.source[0]) * sx
      const headScale = sx * stem.width / head.width, lineScale = sx * stem.width / own.width
      const headAt = middle - thick - 0.38 * Math.max(0, middle - x - 1.5 * thick)
      const slashRight = headAt + (slash.source[2] - head.middle) * headScale
      // The head is kept whole in the master it is drawn from, the heavy one's being the wider.
      const from = composer.weighted ? Math.min(head.left, strokeAt(slash, 0.75, true)?.left ?? head.left) : head.left
      const drawn = drawnIn(slash, from, (slashRight - x) / headScale)
      // The 丨's box at the width it ends at shares the white; its stroke's middle is placed from that.
      const ended = thick / own.width, white = Math.max(0, right - middle - thick / 2 - widthOf(source) * ended)
      const lineAt = middle + thick / 2 + Math.min(white, Math.max(0.53 * white, 0.8 * thick)) + (own.middle - source[0]) * ended
      const lineLeft = lineAt - (own.middle - source[0]) * lineScale
      return [bar,
        { ...drawn, native: tee.native, target: [Math.max(x, slashRight - widthOf(drawn.source) * headScale), y + 0.07 * height, slashRight, top - 0.24 * height] },
        { ...line, target: [lineLeft, y + 0.11 * height, lineLeft + widthOf(source) * lineScale, top - 0.24 * height] }]
    },
  },
  // The vertical hook projects above the bent bar, including when used inside C078.
  // 㐧 supplies the proportions: a long projecting hook head and a diagonal
  // starting under the bar. The generic surround shrinks this body twice.
  '⿹⿻乛亅㇒': {
    glyphs: { '乛': 'a69b2b57b6cd11538bdc7c7167de84cd8a7230733fde05a719ad938a26e8eeee',
      '亅': '94220e40be5cc0d543297333f960bf55dee8a8f099224a03ca973429aeeab603' },
    apply(parts, composer, region = composer.face) {
      const bar = partFrom(parts, 'glyph 乛'), hook = partFrom(parts, 'glyph 亅'), slash = partFrom(parts, 'glyph ㇒')
      if (!bar || !hook || !slash) return parts
      const [x, y, right, top] = region, width = right - x, height = top - y
      const targets = new Map([
        [bar, [x, y + 0.46 * height, right, y + 0.70 * height]],
        [hook, [x + 0.28 * width, y, x + 0.58 * width, top]],
        [slash, [x, y + 0.12 * height, x + 0.61 * width, y + 0.66 * height]],
      ])
      return parts.map(part => targets.has(part) ? { ...part, target: targets.get(part) } : part)
    },
  },
  // 鬲 supplies the complete lower frame. Fit it to the enclosing component’s full height.
  '⿵𦉪丅': {
    glyphs: {
      '鬲': [
        '77e24fb157b9a4fff77f27a1a31f1fb9b9ca21bc332dd18809015d3f0214a9a6',
        'f2cce4e4b895cb546341399693139fdbb7478ff5c02f2c9c565a3817099bbc91',
        '34c251f59334a1df4fe395aca9131e4b77cf3bf349417a8c58180ebf488cfd2e',
      ],
    },
    apply(parts, composer) {
      if (composer.fontStyle === 'regular' && !composer.excluded('裔') && !composer.excluded('丅')) {
        const yi = composer.glyph('裔'), ding = composer.glyph('丅')
        if (yi && ding && yi.contours.length === 5) {
          const frameContour = yi.contours[2], source = pointsBox(frameContour.light)
          const target = union(parts.map(boxOf)), unit = [0, 0, 1, 1]
          return [
            placed(derived(yi, [frameContour], source), source, target, composer.ink('裔'), 'host 裔'),
            placed(ding, ding.box, mapped([0.22, 0.03, 0.78, 0.50], unit, target), composer.ink('丅'), 'glyph 丅'),
          ]
        }
      }
      const frame = partFrom(parts, 'glyph 𦉪') ?? parts.find(part => /鬲/.test(part.origin)), glyph = composer.glyph('鬲')
      if (!frame || !glyph) return parts
      const indices = glyph.contours.length === 10 ? [0, 1, 3, 4, 8, 9] : glyph.contours.length === 5 ? [0] : [1, 2, 3, 4, 5, 8]
      const contours = indices.map(index => glyph.contours[index])
      const source = union(contours.map(contour => pointsBox(contour.light)))
      const target = boxOf(frame)
      return [placed(derived(glyph, contours, source), source, target, composer.ink('鬲'), 'body 鬲')]
    },
  },
  // 鬲 supplies the complete 𦉪 frame with its inner 丿 and 乚, as for ⿵𦉪丅. 十 stands in 鬲’s own
  // 丅 cross: its bar joins the two inner strokes’ feet the way the font draws them, and its vertical
  // runs on above the bar, between 丿 and 乚, as 十’s stem does. The strokes keep the frame’s
  // proportions and its weight, so a frame fitted into a narrow or compressed cell stays in scale.
  '⿵𦉪十': {
    glyphs: {
      '鬲': [
        '77e24fb157b9a4fff77f27a1a31f1fb9b9ca21bc332dd18809015d3f0214a9a6',
        'f2cce4e4b895cb546341399693139fdbb7478ff5c02f2c9c565a3817099bbc91',
        '34c251f59334a1df4fe395aca9131e4b77cf3bf349417a8c58180ebf488cfd2e',
      ],
      '十': [
        'ce6ceba94c9cff059884ae9f408b550499c7fd68870f52d4b58249bc654f8c48',
        '8ba0401e9267ccab67dd66212c1cb4d456dec0c706ea12d995a7ec7493512d3f',
        '0b14b79b7a3e5edda08ab22dbfe5aceddd8e6bee2d2d420ec2b6d27ba0b51e3d',
      ],
    },
    apply(parts, composer) {
      if (composer.fontStyle === 'regular' && !composer.excluded('裔') && !composer.excluded('十')) {
        const yi = composer.glyph('裔'), cross = composer.glyph('十')
        const idx = 2
        if (yi && cross && yi.contours[idx]) {
          const frameContour = yi.contours[idx], source = pointsBox(frameContour.light)
          const target = union(parts.map(boxOf)), unit = [0, 0, 1, 1]
          return [
            placed(derived(yi, [frameContour], source), source, target, composer.ink('裔'), 'host 裔'),
            placed(cross, cross.box, mapped([0.22, 0.02, 0.78, 0.62], unit, target), composer.ink('十'), 'glyph 十'),
          ]
        }
      }
      // The frame, the 丅 bar and stem 鬲 draws, and the 十 contour that is the bar: Sans orders 十
      // as bar then stem, Serif as stem then bar.
      const faces = {
        9: { frame: [3, 4, 5, 8], bar: 0, geBar: 1, geStem: 2, barBox: [286, 34, 720, 90] },
        10: { frame: [3, 4, 8, 9], bar: 1, geBar: 0, geStem: 1, barBox: [270, 96, 754, 166], stemBox: [452, -65, 537, 300], rise: 0.12 },
      }
      const frame = partFrom(parts, 'glyph 𦉪'), body = composer.glyph('鬲'), cross = composer.glyph('十')
      const face = body && faces[body.contours.length]
      if (!frame || !face || !cross || cross.contours.length < 2) return parts
      const bar = cross.contours[face.bar], stem = cross.contours[1 - face.bar]
      const barSource = pointsBox(bar.light), stemSource = pointsBox(stem.light)
      // An export of another face would pass the digests with the two strokes swapped.
      if (widthOf(barSource) <= heightOf(barSource) || heightOf(stemSource) <= widthOf(stemSource)) return parts
      const contours = face.frame.map(index => body.contours[index])
      const source = union(contours.map(contour => pointsBox(contour.light)))
      const target = boxOf(frame)
      const geBar = pointsBox(body.contours[face.geBar].light)
      const geStem = pointsBox(body.contours[face.geStem].light)
      const top = Math.max(...contours.map(contour => pointsBox(contour.light)[3]))
      // 十's vertical runs a little over half way up the room above the bar, under the frame's top.
      const stemTop = geBar[3] + (face.rise ?? 0.18) * (top - geBar[3])
      const stemTarget = face.stemBox ?? [geStem[0], geStem[1], geStem[2], stemTop]
      if (face.stemBox) stemTarget[3] = stemTop
      const stroke = (contour, box) => {
        const from = pointsBox(contour.light)
        const out = placed(derived(cross, [contour], from), from, mapped(box, source, target), composer.ink('十'), 'glyph 十')
        // The bar and stem are the frame's own strokes: they keep its weight rather than taking one
        // of their own, so they stay in scale when the frame is fitted into a small cell.
        out.fixed = true
        return out
      }
      return [placed(derived(body, contours, source), source, target, composer.ink('鬲'), 'body 鬲'),
        stroke(bar, face.barBox), stroke(stem, stemTarget)]
    },
  },
  // ⿰𠄠𠄠: the pair is set as one cell each, and the two 𠄠 meet with only a sliver between
  // them. 臼 sets its inner bars at 0.12 of the face apart; the pair keeps that distance, taking it
  // from their inner ends so the outer edges stay where the layout put them.
  '⿰𠄠𠄠': {
    glyphs: { '𠄠': 'cd8c6569945d1d15acf7c0bcd567dbb4491a257ac4ef5bb80a45aa409493fe7e' },
    apply(parts) {
      const pair = parts.filter(part => part.origin === 'glyph 𠄠')
      if (pair.length !== 2) return parts
      const [left, right] = [...pair].sort((a, b) => centreX(a.target) - centreX(b.target))
      const a = boxOf(left), b = boxOf(right), gap = b[0] - a[2]
      const want = 0.12 * (b[2] - a[0])
      if (!(want > gap)) return parts
      const extra = (want - gap) / 2
      const wider = [
        { ...left, target: [left.target[0], left.target[1], left.target[2] - extra, left.target[3]] },
        { ...right, target: [right.target[0] + extra, right.target[1], right.target[2], right.target[3]] },
      ]
      return parts.map(part => part === left ? wider[0] : part === right ? wider[1] : part)
    },
  },
  // ⿳𰀉冖木: the three host cuts meet at their boxes, but the 冖 is a roof, so its box's foot is
  // its legs while the wood under it starts at the bar's underside, leaving a band of white inside
  // the roof. The 冖 is raised to 𰀉's lowest bar where it stands short, and the 木 is stretched to
  // the bar's underside, so the three join and the wood still reaches the face's foot.
  // ⿱𰀁口: the 口 is cut from 吂, where it fills the band below as a narrow, shallow box, so
  // under 𰀁 the top overhangs it as 亮 and 凉 never let it. The 口 takes the cell's foot and the
  // width and height 亮's 口 has; 𰀁 keeps a short stem below its lower bar, clear of 口.
  '⿱𰀁口': {
    glyphs: { '𤆖': 'e2341850ee010f94f376c8724147025f713626cbdb97a050d310fb33ed9d5c74',
      '吂': 'f5b707cdf67842858aacb756da8c6aeeb61982cfa5925930403ae59616acfa10' },
    apply(parts, composer, region = composer.face) {
      const top = partFrom(parts, 'learned 𤆖'), mouth = partFrom(parts, 'learned 吂')
      if (!top || !mouth) return parts
      const face = region, width = face[2] - face[0], height = face[3] - face[1]
      const middle = (face[0] + face[2]) / 2
      const lower = { ...mouth, target: [middle - 0.355 * width, face[1], middle + 0.355 * width,
        face[1] + 0.38 * height] }
      // 𤆖 joins both bars and the stem in one contour. Move the lower bar's
      // vertices together, including its stem junction, to preserve its thickness.
      const contours = top.part.contours.map(contour => {
        const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
        for (let i = 0; i < light.length; i += 2) {
          const x = contour.light[i], y = contour.light[i + 1]
          // Stop the stem at 口's top edge; it reaches the mouth without running inside it.
          if (y < 150) { light[i + 1] = 150; heavy[i + 1] = 116; continue }
          if (y !== 400 && y !== 471) continue
          const dx = x === 135 ? -63 : x === 884 ? 56 : 0
          light[i] += dx; heavy[i] += dx
          light[i + 1] -= 40; heavy[i + 1] -= 40
        }
        return { ...contour, light, heavy }
      })
      // The stem overlaps the 口's top edge, as 吉 joins its two parts.
      const upper = { ...revised(top, contours), target: [top.target[0], lower.target[3] - 0.03 * height,
        top.target[2], top.target[3]] }
      return parts.map(part => part === mouth ? lower : part === top ? upper : part)
    },
  },
  // 布依方塊古文字 shows a slightly upright oval with room on all four sides.
  '⿴囗〇': {
    glyphs: {},
    apply(parts, composer) {
      if (parts.length !== 2) return parts
      const [frame, zero] = parts
      const opening = composer.roomFromInk('⿴', [frame], drawnBox(frame))
      if (!opening) return parts
      return [frame, { ...zero, target: enclosedZeroTarget(zero, opening) }]
    },
  },
  // ⿵冂丨: the 丨 is laid in the frame's lower middle with its top short of the bar. In 㒳 and
  // 麗 a vertical inside 冂 hangs from the top bar; this one is raised to the frame's top, where the
  // bar hides its end and the stroke reads as joined.
  '⿵冂丨': {
    glyphs: { '円': '86e9d56419bf78529599d260ae57dd0a9c3cd6c9ac4b4bbe853207586e403f23',
      '丨': '7a86fb1164e56134835216c1085defdbce640b035e60a788677eb53f6af77129' },
    apply(parts) {
      const frame = partFrom(parts, 'learned 円'), bar = partFrom(parts, 'glyph 丨')
      if (!frame || !bar) return parts
      const target = [bar.target[0], bar.target[1], bar.target[2], frame.target[3]]
      return parts.map(part => part === bar ? { ...part, target } : part)
    },
  },
  // ⿹丅丿: the ⿹ leaves its opening at the lower left, but 丿 is set on the right, floating clear
  // of the cross. In 第 and 弔's 𢎨 the falling stroke stands left of the stem, below the bar: a
  // short, shallow ㇒, not a 刀 cut squeezed upright. It is drawn from the ㇒ glyph at that lean.
  // ⿵𠆢丶: the 丶 is cut from a 捺 and fills its band as a long slash. Under 𠆢 it is the dot
  // of 厶, as 能 and 熊 set it; the 丶 glyph stands in, sized to the band and standing on its foot.
  // 𡱃 compresses the cap above a taller 巾; the centre stem reaches its falling tip.
  // 監 supplies either a single right-hand cut or two separate strokes. Split the cut before
  // sizing the pair, so 臣 stays compact and the lower 一 spans the right column.

  // ⿵戊𠃌: in 成, 𠃌 joins the inner edge of 戊's left sweep around mid-height instead of floating
  // away from it or stretching up to 戊's top bar. Split native 成 directly where its contours are
  // separate (Sans, Serif), and seat 𠃌 flush against 戊's left sweep in fused faces.
  '⿵戊𠃌': {
    glyphs: {},
    apply(parts, composer, region) {
      if (parts.length !== 2) return parts
      const [outer, inner] = parts
      if (!composer.excluded('成')) {
        const cheng = composer.glyph('成')
        if (cheng && cheng.contours.length === 7) {
          const [cx0, cy0, cx1, cy1] = cheng.box, cw = cx1 - cx0, ch = cy1 - cy0
          const boxes = cheng.contours.map(c => pointsBox(c.light))
          const isGou = b => b[2] < cx0 + 0.56 * cw && b[3] < cy0 + 0.66 * ch && b[1] > cy0 + 0.08 * ch
          if (isGou(boxes[0]) && isGou(boxes[1])) {
            const wuPart = cutContours(cheng, [2, 3, 4, 5, 6])
            const gouPart = cutContours(cheng, [0, 1])
            const frame = fitted(cheng.box, region, composer.C.STRETCH)
            const ink = composer.ink('成')
            return [
              { ...placed(wuPart, wuPart.box, mapped(wuPart.box, cheng.box, frame), ink, '成 戊'), fixed: true },
              { ...placed(gouPart, gouPart.box, mapped(gouPart.box, cheng.box, frame), ink, '成 𠃌'), fixed: true },
            ]
          }
        }
      }
      const [ox0, oy0, ox1, oy1] = outer.target, ow = ox1 - ox0, oh = oy1 - oy0
      // Find the inner edge of 戊's left sweep at mid-height so 𠃌's horizontal bar connects cleanly.
      const size = 128
      const mask = fill(groupRings([outer]), size, outer.target)
      const probeRow = Math.round(size * (1 - 0.52))
      let joinCol = Math.round(size * 0.18)
      for (let c = 0; c < Math.floor(size * 0.4); c++) {
        if (mask[probeRow * size + c]) {
          while (c < Math.floor(size * 0.4) && mask[probeRow * size + c]) c++
          joinCol = Math.max(0, c - 2)
          break
        }
      }
      const leftX = ox0 + (joinCol / size) * ow
      const target = [
        leftX,
        oy0 + 0.16 * oh,
        ox0 + 0.46 * ow,
        oy0 + 0.55 * oh,
      ]
      return [outer, { ...inner, target }]
    },
  },
  // In Sans and Serif, learned layout picks an enclosing-height 鹿 host (麑, long left 丿 tail)
  // that takes ~56–60% of the em and crushes 金 underneath it. Use the compact stacked 鹿 from 麤
  // when available and give both operands a balanced vertical split with clear separation.
  '⿱鹿金': {
    glyphs: {},
    matches: composer => composer.fontStyle === 'sans' || composer.fontStyle === 'serif',
    apply(parts, composer) {
      if (parts.length !== 2) return parts
      const [lu, jin] = parts
      if (lu.fixed || jin.fixed) return parts
      const y0 = jin.target[1], y1 = lu.target[3], h = y1 - y0
      if (!(h > 0)) return parts
      const topTarget = [lu.target[0], y0 + 0.505 * h, lu.target[2], y1]
      const botTarget = [jin.target[0], y0, jin.target[2], y0 + 0.48 * h]
      let top = { ...lu, target: topTarget }
      if (!composer.excluded?.('麤')) {
        const host = composer.hostsOf('鹿', 'T').find(entry => entry.h === '麤')
        const raw = host && composer.pieceOf(host)
        if (raw?.contours?.length) {
          const source = composer.pieceFor('鹿', raw)
          top = { ...lu, ...placed(source, source.box, topTarget, composer.ink('麤'), 'learned 麤') }
        }
      }
      return [top, { ...jin, target: botTarget }]
    },
  },
  // The three columns of ⿲木十木 share by ink, leaving the middle 十 a sliver. The middle takes
  // 90% of the gap the two 木 leave, centered; a designer's row of three gives it that room.
  '⿲木十木': {
    glyphs: {},
    apply(parts) {
      if (parts.length !== 3) return parts
      const [left, middle, right] = parts
      const lo = left.target[2], hi = right.target[0]
      if (!(hi > lo)) return parts
      const width = Math.max(middle.target[2] - middle.target[0], (hi - lo) * 0.9)
      const cx = (lo + hi) / 2
      middle.target = [cx - width / 2, middle.target[1], cx + width / 2, middle.target[3]]
      return parts
    },
  },
}

/** Whether `composer`'s glyphs are the outlines a correction was read against. */
function matches(fix, composer) {
  return (!fix.matches || fix.matches(composer)) && Object.entries(fix.glyphs).every(([ch, digests]) => {
    const record = composer.glyphRecord(ch)
    return record && [digests].flat().includes(hexOf(JSON.stringify(record.p)))
  })
}

/** `parts`, with the correction a description carries applied where the outlines are the ones it
 *  was read against. */
export function componentFix(sequence, parts, composer, region = composer.face) {
  const fix = COMPONENT_FIXES[sequence]
  if (!fix || !matches(fix, composer)) return parts
  if (composer.ruleOn && !composer.ruleOn('component-fixes', `component-fixes:${sequence}`)) return parts
  return fix.apply(parts, composer, region)
}
