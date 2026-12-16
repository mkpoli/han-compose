// @ts-nocheck
import { hexOf } from './sha256.js'
import penVessel from './pen-vessel.json' with { type: 'json' }
import { brushQiRows } from './qi-brush-cuts.js'
import { backwards, segments, windingOf, derived, drawnContours, makePart, mapped, partInk, partOf, placed, pointsBox, rings, union } from './geometry.js'

export const qiReference = '⿳吅犬吅'
const isMouth = ch => ch === '吅' || ch === '𫩏'
const isBody = ch => ch === '大' || ch === '犬' || ch === '太'
const isPair = node => Array.isArray(node) && !node.note && node.length === 3
const isLowerPair = node => isPair(node) && (node[0] === '⿱' || node[0] === '⿵') && isBody(node[1]) && isMouth(node[2])

// The two lower rows stand alone or form the bottom of a four-mouth stack.
// Keep their written leaf order for the editor, regardless of grouping.
export function qiOperands(node) {
  if (!Array.isArray(node) || node.note) return null
  const [op, a, b, c] = node
  if (op === '⿳' && node.length === 4 && isMouth(a) && isMouth(c) &&
      (isBody(b) || (b === '𡗜' && a === '吅' && c === '吅'))) return [a, b, c]
  if (isLowerPair(node)) return [a, b]
  if (op !== '⿱' || node.length !== 3) return null
  if (isMouth(a) && isLowerPair(b)) return [a, b[1], b[2]]
  if (isPair(a) && a[0] === '⿱' && isMouth(a[1]) && isBody(a[2]) && isMouth(b)) return [a[1], a[2], b]
  return null
}

export function qiFamilyDonors(node) {
  const operands = qiOperands(node)
  if (!operands) return []
  return [qiReference, '器', '器', '吅', '犬', ...(operands.length === 2 ? ['大'] : []),
    ...(operands.includes('𫩏') ? ['丨'] : []), ...(operands.includes('𡗜') ? ['半'] : [])]
}

const inkRings = part => rings(part.contours, part.contours.map(c => c.light), 16)
const bounds = part => union(inkRings(part).map(pointsBox))
const unit = [0, 0, 1, 1]

function freeze(piece) {
  const points = drawnContours(piece)
  return makePart(piece.part.contours.map((c, i) => ({ ...c, light: points[i], heavy: points[i] })), null, piece.part.reverse)
}

// Upper mouths, 大, lower mouths and dot in the dotted vessel of each export.
const cuts = {
  // Sans 器
  a2f530a92e83c228d1d1cd79633fbee99221538cd991b81411d37cb8eae32322: [[0, 1, 2, 3], [4, 7, 10], [5, 6, 8, 9], 11],
  // Serif 器
  '1fa82819af58c7d6423d4806e1048d9bd95f488fab391fd374e26bf686bfceea': [[10, 11, 12, 13, 14, 15], [1, 2, 3], [4, 5, 6, 7, 8, 9], 0],
  // Pen 器
  b014e58f7266b4223f742563ad1e519c41a75f3a38c3cab84915f620fdb8b3d1: [[0, 1, 2, 3], [4], [6, 7, 8, 9], 5],
  // Regular 器
  a86b9cb37ed95d18812400359caf143542216b365bf6486b9cc83d16dd528447: [[1, 2, 7, 8], [0], [3, 4, 5, 6], 9],
}

const nativeRows = new WeakMap()
function nativeTemplate(composer) {
  for (const ch of ['器', '器']) {
    if (composer.excluded(ch)) continue
    let record = composer.glyphRecord(ch)
    // The sparse Pen export omits both vessels. Use 器 from the same Kureedo
    // Full 0.5.0 build (SIL OFL 1.1, docs/licensing.md) only for this layout.
    if (record?.v !== 1 && ch === '器' && composer.fontStyle === 'pen-writing' &&
        composer.data.manifest?.composer?.font_sha256?.['KureedoFull-Regular.ttf'] ===
          '737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6') record = penVessel
    if (record?.v !== 1) continue
    if (!nativeRows.has(record)) {
      const digest = hexOf(JSON.stringify(record.p)), glyph = partOf(record)
      const cut = cuts[digest]
      const group = indices => derived(glyph, indices.map(i => glyph.contours[i]))
      nativeRows.set(record, cut ? { upper: group(cut[0]), body: group(cut[1]), lower: group(cut[2]), dot: group([cut[3]]) }
        : brushQiRows(glyph, digest))
    }
    if (nativeRows.get(record)) return nativeRows.get(record)
  }
  return null
}

function fit(part, target, sameWindingAs = part) {
  const source = bounds(part)
  const reverse = windingOf(inkRings(part)) !== windingOf(inkRings(sameWindingAs))
  return part.contours.map(c => {
    const points = c.light.map((v, i) => {
      const k = i % 2
      return target[k] + (v - source[k]) / (source[k + 2] - source[k]) * (target[k + 2] - target[k])
    })
    if (reverse) {
      const segs = backwards(segments(c.ops, points))
      const reversed = Float64Array.from(segs.flatMap(([, ps]) => ps.flat()))
      return { ...c, ops: segs.map(([op, ps]) => [op, ps.length, false]), light: reversed, heavy: reversed }
    }
    return { ...c, light: points, heavy: points }
  })
}

// Positions where the outline crosses a line parallel to one of its axes.
function crossings(polygons, axis, value) {
  const values = []
  for (const ring of polygons) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const a = ring[i + axis], b = ring[j + axis]
      if ((a > value) === (b > value)) continue
      const other = 1 - axis
      values.push(ring[i + other] + (ring[j + other] - ring[i + other]) * (value - a) / (b - a))
    }
  }
  return values.sort((a, b) => a - b)
}

function dividedMouth(pair, post) {
  const row = bounds(pair), cx = (row[0] + row[2]) / 2
  const contours = pair.contours.filter(c => pointsBox(c.light)[2] < cx)
  if (!contours.length || !post) return null
  const left = derived(pair, contours), polygons = inkRings(left)
  const [x0, y0, x1, y1] = bounds(left), mid = (x0 + x1) / 2
  const vertical = crossings(polygons, 0, mid), horizontal = crossings(polygons, 1, (y0 + y1) / 2)
  if (vertical.length < 4 || horizontal.length < 4) return null
  const innerLeft = horizontal[1], innerRight = horizontal.at(-2)
  if (innerRight <= innerLeft) return null
  const extra = row[2] - row[0] - (x1 - x0)
  // Extend the two bars between the walls. Preserve the widths of both uprights.
  const frame = contours.map(c => {
    const points = c.light.map((v, i) => i % 2 ? v : v + extra * Math.max(0, Math.min(1, (v - innerLeft) / (innerRight - innerLeft))))
    return { ...c, light: points, heavy: points }
  })
  const stem = horizontal.at(-1) - innerRight
  const bottom = (vertical[0] + vertical[1]) / 2, top = (vertical.at(-2) + vertical.at(-1)) / 2
  return makePart([...frame, ...fit(post, [cx - stem / 2, bottom, cx + stem / 2, top], left)], null, pair.reverse)
}

function composedTemplate(reference, middle) {
  if (reference?.length !== 3 || reference.some(p => p.cut || p.flips)) return null
  const [upper, dog, lower] = reference.map(freeze)
  const [x0, y0, x1, y1] = bounds(dog)
  const dots = dog.contours.filter(c => {
    const b = pointsBox(c.light)
    return b[0] > (x0 + x1) / 2 && b[1] > (y0 + y1) / 2
  })
  if (dots.length !== 1) return middle === '犬' ? { upper, lower, dog } : null
  return { upper, lower, body: derived(dog, dog.contours.filter(c => c !== dots[0])), dot: derived(dog, dots) }
}

function lowerDotBox(body, dotBox, lower, box) {
  // 太's dot sits below the crossing and above the two lower mouths.
  const x = (box[0] + box[2]) / 2
  const w = dotBox[2] - dotBox[0], h = dotBox[3] - dotBox[1]
  const outline = inkRings(body), floor = bounds(lower)[3]
  const roof = Math.min(...[-.5, 0, .5].map(dx => crossings(outline, 0, x + dx * w)[0]))
  const scale = Math.min(1, .8 * (roof - floor) / h)
  if (!(scale > 0)) return null
  const y = (floor + roof) / 2
  return [x - w * scale / 2, y - h * scale / 2, x + w * scale / 2, y + h * scale / 2]
}

function centre({ body, dot, lower, dog }, ch, composer, native, full) {
  if (dog) return dog
  if (ch === '大') return body
  const dotBox = bounds(dot), bodyBox = bounds(body)
  if (ch === '犬') {
    // The Regular dot overhangs the right edge. FangSong's rises above 大.
    // Move just the dot inside the undotted rows so the mouths stay put.
    const right = Math.max(bodyBox[2], bounds(lower)[2])
    const dx = Math.min(0, right - dotBox[2]), dy = full ? 0 : Math.min(0, bodyBox[3] - dotBox[3])
    const mark = dx || dy ? fit(dot, dotBox.map((v, i) => v + (i % 2 ? dy : dx))) : dot.contours
    return derived(body, [...body.contours, ...mark])
  }
  const box = union([bodyBox, dotBox])
  if (ch === '太') {
    const target = native ? lowerDotBox(body, dotBox, lower, box) : mapped([.435, .015, .62, .24], unit, box)
    return target && derived(body, [...body.contours, ...fit(dot, target, body)])
  }
  // 𡗜 has an inward-pointing stroke on each side of 大. 半 supplies both in the current face.
  const half = !composer.excluded('半') && composer.glyph('半')
  const [left, bottom, right, top] = half ? bounds(half) : unit, middle = (left + right) / 2
  const strokes = (half?.contours ?? []).filter(c => {
    const b = pointsBox(c.light)
    return b[1] > bottom + (top - bottom) * .48 && (b[2] < middle || b[0] > middle)
  })
  if (strokes.length !== 2) {
    const whole = composer.glyph(ch)
    return whole && makePart(fit(whole, box), null, whole.reverse)
  }
  if (!native) return derived(body, [...body.contours, ...fit(derived(half, strokes), mapped([.12, .30, .88, .61], unit, box), body)])
  // Place each mark between the crossbar and its adjacent falling stroke.
  const contours = [...body.contours], outline = inkRings(body)
  for (const stroke of strokes) {
    const mark = derived(half, [stroke]), b = bounds(mark)
    const x = box[0] + (box[2] - box[0]) * (b[2] < middle ? .14 : .86)
    const edges = crossings(outline, 0, x)
    if (edges.length < 4) return null
    const bottom = edges[1], top = edges.at(-2), y = (bottom + top) / 2
    const h = Math.min(.78 * (top - bottom), dotBox[3] - dotBox[1]) / 2
    if (!(h > 0)) return null
    const w = Math.min(.44 * (dotBox[2] - dotBox[0]), 1.5 * h)
    contours.push(...fit(mark, [x - w, y - h, x + w, y + h], body))
  }
  return derived(body, contours)
}

export function qiFamilyParts(composer, operands, region, measure) {
  const middle = operands.at(-2), bottom = operands.at(-1)
  const native = nativeTemplate(composer)
  const measureReference = () => composer.excluded('吅') || composer.excluded('犬') ? null : measure(qiReference)
  const reference = native ? null : measureReference()
  const template = native ?? composedTemplate(reference, middle)
  if (!template) return null
  const post = operands.includes('𫩏') && !composer.excluded('丨') && composer.glyph('丨')
  const mouths = (ch, row) => ch === '吅' ? row : dividedMouth(row, post)
  const full = operands.length === 3
  const rows = [centre(template, middle, composer, Boolean(native), full), mouths(bottom, template.lower)]
  if (full) rows.unshift(mouths(operands[0], template.upper))
  if (rows.some(row => !row)) return null
  const boxes = rows.map(bounds), extent = union(boxes)
  // Give both two-row spellings the same footprint. A complete vessel keeps
  // the ink bounds of its flat stack, falling back to the reference for 𡗜.
  const original = full
    ? measure('⿳' + operands.join('')) ?? reference ?? measureReference()
    : (middle === '大' || composer.excluded('大') ? null : measure('⿱大' + bottom)) ?? measure('⿱' + middle + bottom)
  if (!original) return null
  const originalInk = union(original.map(piece => bounds(freeze(piece))))
  const frame = mapped(originalInk, composer.face, region)
  return rows.map((row, i) => ({
    ...placed(row, boxes[i], mapped(boxes[i], extent, frame), partInk(row), operands[i] + ' in 器'),
    fixed: true,
  }))
}
