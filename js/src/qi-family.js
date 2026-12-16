// @ts-nocheck
import { hexOf } from './sha256.js'
import penVessel from './pen-vessel.json' with { type: 'json' }
import { brushQiRows, houTop } from './qi-brush-cuts.js'
import { backwards, segments, windingOf, derived, drawnContours, joinedDrawing, makePart, mapped, partInk, partOf, placed, pointsBox, rings, union } from './geometry.js'

export const qiReference = '⿳吅犬吅'
export const gongReference = '⿳吅工吅'
const isMouth = ch => ch === '吅' || ch === '𫩏'
const isHouTop = ch => ['ユ', '&X-00014;', '&CDP-8BC8;', '{14}', '\u{F000E}'].includes(ch)
const isDot = ch => ch === '丶' || ch === '㇔'
const dotPositions = {
  '⿵': 'below', '⿶': 'above', '⿷': 'insideRight', '⿼': 'insideLeft',
  '⿺': 'upperRight', '⿽': 'upperLeft', '⿸': 'lowerRight', '⿹': 'lowerLeft',
  '⿻': 'inside', '⿴': 'inside',
}

// Keep one entry per written leaf. A separately written dot can be selected
// even when the two strokes together have the same drawing as 犬 or 太.
function readMiddle(node, pieces) {
  if (!Array.isArray(node)) {
    if (!['大', '犬', '太', '𡗜', '工', '𫝀'].includes(node) && !isHouTop(node)) return false
    pieces.push({ ch: node })
    return true
  }
  if (node.note) return false
  const [op, a, b, c] = node
  if (op === '㇯' && a === '五' && b === '一') return readMiddle('𫝀', pieces)
  if (op === '⿰' || op === '⿱' || op === '⿲' || op === '⿳') {
    const vertical = op === '⿱' || op === '⿳'
    let found = false
    for (const child of node.slice(1)) {
      if (isDot(child)) {
        const position = vertical ? (found ? 'below' : 'above') : (found ? 'right' : 'left')
        pieces.push({ ch: child, position })
      } else {
        if (found || !readMiddle(child, pieces)) return false
        found = true
      }
    }
    return found
  }
  if (c || !dotPositions[op]) return false
  if (op === '⿻' && isDot(a)) {
    pieces.push({ ch: a, position: 'inside' })
    return readMiddle(b, pieces)
  }
  if (!isDot(b) || !readMiddle(a, pieces)) return false
  pieces.push({ ch: b, position: dotPositions[op] })
  return true
}

// 雅余, 滋蘭館本, 國立公文書館（内閣文庫）, viewed 2026-12-16.
// https://glyphatlas.org/en/crop/7kc0007g and https://glyphatlas.org/en/crop/7keg004p
// Editorial spellings from the supplied IDS discussion, 2026-12-16.
// Each group is one editable leaf. In ⿹⿷ the mouth inside the hook
// comes first. The second mouth sits under the short sweep.
const yayu = new Map([
  ['⿹⿷尤口口', [['尤', 'head', 'hook', 'dot'], ['口', 'east'], ['口', 'west']]],
  ['⿹⿷尢口口', [['尢', 'head', 'hook'], ['口', 'east'], ['口', 'west']]],
  ['⿸⿺𠂇丶⿺𠮜口', [['𠂇', 'head'], ['丶', 'dot'], ['𠮜', 'west', 'hook'], ['口', 'east']]],
  ['⿸𠂇⿺𠮜口', [['𠂇', 'head'], ['𠮜', 'west', 'hook'], ['口', 'east']]],
  ['⿸⿺古丶⿺乚口', [['古', 'head', 'west'], ['丶', 'dot'], ['乚', 'hook'], ['口', 'east']]],
  ['⿺⿸古⿺乚口丶', [['古', 'head', 'west'], ['乚', 'hook'], ['口', 'east'], ['丶', 'dot']]],
])

// Open only vertical groups. In ⿵大丶 the dot belongs to 大, whereas
// ⿵大吅 spells the same two lower rows as ⿱大吅.
export function qiOperands(node, keyOf) {
  if (!Array.isArray(node) || node.note) return null
  const [op, first, second] = node
  if (op === '⿱' && first === '吅' && Array.isArray(second)) {
    const lower = keyOf(second), groups = yayu.get(lower)
    if (groups) return { top: first, host: '器', lower, groups, leaves: [first, ...groups.map(([ch]) => ch)] }
  }
  // Expand compact spellings for placement, then restore the original
  // two editable leaves after fitting the rows.
  if (op === '⿱' && first === '哭' && isMouth(second))
    return { ...qiOperands(['⿳', '吅', '犬', second], keyOf), compact: first }
  if (node.length === 3 && isDot(second) && ((op === '⿻' && first === '噐') || (op === '⿴' && first === '器'))) {
    const inner = first === '噐' ? ['⿻', '工', second] : ['⿱', '犬', second]
    return { ...qiOperands(['⿳', '吅', inner, '吅'], keyOf), compact: first }
  }
  if (!['⿱', '⿳', '⿵'].includes(op)) return null
  const rows = []
  function unpack(group) {
    if (Array.isArray(group) && !group.note && (group[0] === '⿱' || group[0] === '⿳' ||
        (group[0] === '⿵' && (isMouth(group[2]) || group[2] === '口')))) {
      for (const child of group.slice(1)) unpack(child)
    } else rows.push(group)
  }
  unpack(node)
  const bottom = rows.pop()
  const top = isMouth(rows[0]) ? rows.shift() : null
  if (!isMouth(bottom) && !(bottom === '口' && top === '𫩏')) return null
  const pieces = []
  if (!readMiddle(rows.length === 1 ? rows[0] : ['⿱', ...rows], pieces)) return null
  const body = pieces.find(p => !p.position).ch
  if (bottom === '口' && !['大', '太', '犬'].includes(body)) return null
  const host = body === '工' || body === '𫝀' || isHouTop(body) ? '噐' : '器'
  const leaves = [...(top ? [top] : []), ...pieces.map(p => p.ch), bottom]
  return { top, bottom, body, host, pieces, leaves }
}

// Match splitEnclosure before a host can absorb one row in an editable drawing.
export function qiStack(node) {
  return node[0] === '⿴' && node[1] === '㗊' && !node.note ? ['⿳', '吅', node[2], '吅'] : node
}

export function qiFamilyDonors(node, keyOf) {
  const form = qiOperands(qiStack(node), keyOf)
  if (!form) return []
  if (form.groups) return [qiReference, '器', '器', '尤', '尢', '乚', '𠂇', '口', '吅']
  const { top, body, host, leaves } = form
  const donors = host === '噐' ? [gongReference, '噐', '工'] : [qiReference, '犬']
  if (host === '器' || leaves.some(isDot)) donors.push('器', '器')
  if (leaves.some(isDot)) donors.push('丶')
  if (!top && host === '器') donors.push('大')
  if (leaves.includes('𫩏')) donors.push('丨')
  if (isHouTop(body)) donors.push('侯')
  if (body === '𫝀') donors.push('五')
  if (body === '𡗜') donors.push('半')
  return [...donors, '吅', ...leaves]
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

// Centre one of the original lower mouths beneath the crossing of 大.
function singleMouth(pair) {
  const [l, b, r, t] = bounds(pair), x = (l + r) / 2
  const left = pair.contours.filter(c => pointsBox(c.light)[2] < x)
  if (!left.length) return null
  const half = (r - l) * .27
  return inBox(derived(pair, left), [x - half, b, x + half, t])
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

// 噐 has three independent bands. Partition by contour centres so the counters
// travel with their frames even where brush tips overlap the next band.
function gongTemplate(reference) {
  if (!reference || reference.some(p => p.cut || p.flips)) return null
  if (reference.length === 3) {
    const [upper, body, lower] = reference.map(freeze)
    return { upper, body, lower }
  }
  if (reference.length !== 1 || reference[0].origin !== 'glyph 噐') return null
  const glyph = freeze(reference[0]), [x0, y0, x1, y1] = bounds(glyph)
  const bands = [[], [], []]
  for (const contour of glyph.contours) {
    const [, bottom, , top] = pointsBox(contour.light)
    const y = ((bottom + top) / 2 - y0) / (y1 - y0)
    bands[y < 1 / 3 ? 0 : y > 2 / 3 ? 2 : 1].push(contour)
  }
  if (bands.some(b => !b.length)) return null
  const [lower, body, upper] = bands.map(b => derived(glyph, b))
  const middle = (x0 + x1) / 2
  if ([upper, lower].some(row => !row.contours.some(c => pointsBox(c.light)[2] < middle) ||
      !row.contours.some(c => pointsBox(c.light)[0] > middle))) return null
  return { upper, body, lower }
}

function inBox(part, box) {
  return derived(part, fit(part, box))
}

// Canonicalize the measurement too. A dot written separately in 犬 or 太
// keeps its own editor handle without changing the footprint.
function spelling({ body, pieces }) {
  let ids = isHouTop(body) ? '工' : body
  for (const { position } of pieces) {
    if (!position) continue
    if (ids === '大' && position === 'below') ids = '太'
    else if (ids === '大' && position === 'upperRight') ids = '犬'
    else if (body === '大' && (position === 'inside' || position === 'insideRight')) ids = '⿷' + ids + '丶'
    else if (position === 'below') ids = '⿱' + ids + '丶'
    else if (position === 'above') ids = '⿱丶' + ids
    else if (position === 'left') ids = '⿰丶' + ids
    else if (position === 'right') ids = '⿰' + ids + '丶'
    else ids = Object.keys(dotPositions).find(op => dotPositions[op] === position) + ids + '丶'
  }
  return ids
}

const houTops = new WeakMap()
function hanCentre(composer, frame) {
  const record = !composer.excluded('侯') && composer.glyphRecord('侯')
  if (record?.v !== 1) return null
  if (!houTops.has(record)) houTops.set(record, houTop(partOf(record), hexOf(JSON.stringify(record.p))))
  const top = houTops.get(record)
  if (!top) return null
  const box = bounds(frame)
  const result = inBox(top, box)
  // A full-width bar stretches the short return of 侯. Match its thickness
  // to the upright in the face's 工 while retaining the bend and terminals.
  const middle = (box[1] + box[3]) / 2
  const stem = crossings(inkRings(result), 1, middle)
  const upright = crossings(inkRings(frame), 1, middle)
  if (stem.length !== 2 || upright.length !== 2) return result
  const excess = stem[1] - stem[0] - (upright[1] - upright[0])
  if (excess <= 0) return result
  return derived(result, result.contours.map(c => {
    const points = c.light.map((v, i) => {
      if (i % 2 || v <= stem[0] || v >= box[2]) return v
      return v - excess * Math.min((v - stem[0]) / (stem[1] - stem[0]), (box[2] - v) / (box[2] - stem[1]))
    })
    return { ...c, light: points, heavy: points }
  }))
}

// In 器󠄉 and 器󠄊 the dot sits under the right arm of 大. Look for an
// opening across the whole width of the mark, including the brush tips.
// GlyphWiki u5668-ue0109 and u5668-ue010a, consulted 2026-12-16.
function insideDot(main, host, body, right, w, h) {
  const [left, , end] = bounds(main), outline = inkRings(main)
  const offsets = host === '器' ? [.12, .15, .18, .21, .24, .27] : body === '工' ? [.28] : [.4, .46, .52]
  let best
  for (const fraction of offsets) {
    const x = left + (end - left) * (right ? 1 - fraction : fraction)
    const sections = [-.5, 0, .5].map(dx => crossings(outline, 0, x + dx * w))
    if (sections.some(edges => edges.length < 4)) continue
    const bottom = Math.max(...sections.map(edges => edges[1]))
    const top = Math.min(...sections.map(edges => edges.at(-2)))
    const height = Math.min(h, .8 * (top - bottom))
    if (height <= 0 || (best && height <= best[3] - best[1])) continue
    const y = (bottom + top) / 2, width = Math.min(w, 1.55 * height)
    best = [x - width / 2, y - height / 2, x + width / 2, y + height / 2]
  }
  return best
}

// Nest a lower mark between two separate mouths. Rescale each side
// horizontally only when the native gap is too narrow for its tip.
function mouthGap(lower, room) {
  const [l, , r] = bounds(lower), middle = (l + r) / 2
  const halves = [[], []]
  for (const contour of lower.contours) {
    const box = pointsBox(contour.light)
    if (box[0] < middle && box[2] > middle) return null
    halves[box[2] <= middle ? 0 : 1].push(contour)
  }
  if (halves.some(side => !side.length)) return null
  const [left, right] = halves.map(side => derived(lower, side))
  const a = bounds(left), b = bounds(right)
  const x = (a[2] + b[0]) / 2
  if (b[0] - a[2] >= room) return { lower, x }
  a[2] = x - room / 2
  b[0] = x + room / 2
  if (a[0] >= a[2] || b[0] >= b[2]) return null
  return { lower: derived(lower, [...fit(left, a), ...fit(right, b)]), x }
}

function moved(row, dy) {
  return dy ? inBox(row, bounds(row).map((v, i) => i % 2 ? v + dy : v)) : row
}

// 𫝀 is taller than its band in 噐. Compress the gaps between its bars
// more than the ink, using the face's 工 to gauge the two stroke weights.
function fiveBase(measure, frame, upper) {
  // Pen supplies the component through a cut of 舝.
  const source = measure('𫝀')
  if (source?.length !== 1 || source[0].cut) return null
  const box = bounds(frame), width = box[2] - box[0]
  if (upper) box[3] = Math.min(box[3], bounds(upper)[1] - .017 * width)
  const part = inBox(freeze(source[0]), box)
  const bars = crossings(inkRings(part), 0, box[0] + width * .54)
  const model = crossings(inkRings(frame), 0, box[0] + width * .32)
  if (bars.length < 4 || model.length !== 4) return part
  const height = box[3] - box[1]
  const weight = Math.min(.23 * height, .4 * (model[1] - model[0] + model[3] - model[2]))
  const bottom = Math.max(bars[1], bars[0] + weight)
  const middle = Math.min(bars[2], bars[3] - weight)
  if (middle <= bottom || bars[3] >= box[3]) return part
  const from = [bars[0], bars[1], bars[2], bars[3]]
  const to = [bars[0], bottom, middle, bars[3]]
  return derived(part, part.contours.map(c => {
    const points = c.light.map((v, i) => {
      if (i % 2 === 0 || v <= from[0] || v >= from[3]) return v
      const j = v < from[1] ? 0 : v < from[2] ? 1 : 2
      return to[j] + (v - from[j]) * (to[j + 1] - to[j]) / (from[j + 1] - from[j])
    })
    return { ...c, light: points, heavy: points }
  }))
}

function markedRows(composer, form, template, native, upper, lower, measure) {
  const { body, host, pieces, top } = form
  let main
  if (host === '器') main = centre(template, body, composer, native, !!top)
  else if (body === '工') main = template.body
  else if (body === '𫝀') main = fiveBase(measure, template.body, upper)
  else main = hanCentre(composer, template.body)
  if (!main) return null
  const rows = [], slots = new Map(), occupied = new Set()
  // A run before the base is read from the outside in.
  for (const { position } of pieces) {
    if (position === 'above' || position === 'left') slots.set(position, (slots.get(position) ?? 0) + 1)
  }
  if (body === '犬') slots.set('upperRight', 1)
  if (body === '太') slots.set('below', 1)
  // Size extra marks from the complete 犬 or 太 even when its first dot
  // remains a separate editor leaf.
  const first = body === '大' && pieces.find(p => p.position)
  const named = first && (first.position === 'upperRight' ? '犬' : first.position === 'below' ? '太' : null)
  const base = named ? centre(template, named, composer, native, !!top) : main
  if (!base) return null
  const [x0, y0, x1, y1] = bounds(base), width = x1 - x0
  const gap = .025 * width, w = .13 * width, h = .105 * width
  let ceiling = y1, floor = y0
  let outside = slots.get('left') ?? 0
  for (const { position, ch } of pieces) {
    if (!position) { rows.push(main); continue }
    const inward = position === 'above' || position === 'left'
    const n = inward ? slots.get(position) - 1 : slots.get(position) ?? 0
    slots.set(position, inward ? n : n + 1)
    const namedSlot = host === '器' && (position === 'below' || position === 'upperRight')
    if (namedSlot && !n) {
      if (!template.body) return null
      const marked = named && position === first.position ? base
        : centre(template, position === 'below' ? '太' : '犬', composer, native, !!top)
      if (!marked) return null
      rows.push(derived(marked, marked.contours.slice(template.body.contours.length)))
      continue
    }
    const dot = template.dot ?? nativeTemplate(composer)?.dot ??
      (composer.excluded('丶') ? null : composer.glyph('丶')) ?? composer.glyph(ch)
    if (!dot) return null
    let x = (x0 + x1) / 2, y = (y0 + y1) / 2
    if (position.endsWith('Left')) x -= .26 * width
    if (position.endsWith('Right')) x += .26 * width
    if (position === 'left') x = x0 - gap - w / 2 - n * (w + gap)
    if (position === 'right') x = x1 + gap + w / 2 + n * (w + gap)
    if (position.startsWith('inside')) {
      const preferred = position === 'insideRight' || (position === 'inside' && host === '器')
      const right = occupied.has(preferred) ? !preferred : preferred
      const target = !occupied.has(right) && insideDot(main, host, body, right, w, h)
      if (target) {
        occupied.add(right)
        rows.push(inBox(dot, target))
        continue
      }
      x = x0 - gap - w / 2 - outside++ * (w + gap)
    }
    const offset = gap + h / 2 + (namedSlot ? n - 1 : n) * (gap + h)
    if (position === 'above' || position.startsWith('upper')) y = y1 + offset
    if (position === 'below' || position.startsWith('lower')) y = y0 - offset
    if (isHouTop(body) && position === 'below' && !n && form.bottom === '吅') {
      const opening = mouthGap(lower, w + 1.6 * gap)
      if (opening) {
        lower = opening.lower
        const centre = opening.x
        rows.push(inBox(dot, [centre - w / 2, y - h / 2, centre + w / 2, y + h / 2]))
        continue
      }
    }
    rows.push(inBox(dot, [x - w / 2, y - h / 2, x + w / 2, y + h / 2]))
    ceiling = Math.max(ceiling, y + h / 2)
    floor = Math.min(floor, y - h / 2)
  }
  // Move each frame only as far as the outermost extra mark requires.
  if (top) rows.unshift(ceiling > y1 ? moved(upper, Math.max(0, ceiling + gap - bounds(upper)[1])) : upper)
  rows.push(floor < y0 ? moved(lower, Math.min(0, floor - gap - bounds(lower)[3])) : lower)
  return rows
}

// Change the span between two strokes while keeping their outer edges
// anchored. Only the opening takes up the extra space.
function openSpan(part, axis, start, end, scale) {
  const box = bounds(part), low = box[axis], high = box[axis + 2]
  if (scale >= 1 || !(low < start && start < end && end < high)) return part
  const extra = (high - low) * (1 - scale)
  return derived(part, part.contours.map(c => {
    const light = c.light.map((v, i) => {
      if (i % 2 !== axis) return v
      const progress = Math.max(0, Math.min(1, (v - start) / (end - start)))
      return low + (v - low) * scale + extra * progress
    })
    return { ...c, light, heavy: light }
  }))
}

function tallMouth(mouth, box) {
  const height = box[3] - box[1]
  const [left, , right] = bounds(mouth)
  const bars = crossings(inkRings(mouth), 0, (left + right) / 2)
  return bars.length >= 4 ? openSpan(mouth, 1, bars[1], bars.at(-2), .27 / height) : mouth
}

// The bar crosses the short sweep near the top of 𠂇. Keep the bar's
// weight while lifting the end of the sweep onto the left mouth.
function yayuHead(head, landing) {
  const [x0, y0, x1, y1] = bounds(head)
  const edges = crossings(inkRings(head), 0, x0 + .24 * (x1 - x0))
  if (edges.length < 2) return null
  const [lo, hi] = edges.slice(-2)
  if (!(y0 < lo && lo < hi && hi < y1)) return null
  const weight = Math.min(75, (hi - lo) / (x1 - x0) * 760)
  const floor = 650 - weight / 2, roof = 650 + weight / 2
  return derived(head, head.contours.map(c => {
    const light = c.light.map((v, i) => {
      if (i % 2 === 0) return 760 * (v - x0) / (x1 - x0) + 167 * Math.max(0, (lo - c.light[i + 1]) / (lo - y0)) ** 4
      if (v < lo) return floor - (floor - landing * 1000) * (lo - v) / (lo - y0)
      if (v > hi) return roof + (760 - roof) * (v - hi) / (y1 - hi)
      return floor + weight * (v - lo) / (hi - lo)
    })
    return { ...c, light, heavy: light }
  }))
}

function yayuParts(composer, { lower, groups }, region, measure) {
  const dotted = groups.some(group => group.includes('dot'))
  const read = ch => !composer.excluded(ch) && composer.glyph(ch)
  const glyph = read('尤') || (!dotted && read('尢')), mouth = read('口')
  if (!glyph || !mouth) return null
  const [l, b, r, t] = bounds(glyph)
  const centre = l + .44 * (r - l), mid = (b + t) / 2
  const dot = glyph.contours.find(c => {
    const [x, y] = pointsBox(c.light)
    return x > centre && y > mid
  })
  const foot = glyph.contours.find(c => {
    const [x, y] = pointsBox(c.light)
    return x > centre && y < mid
  })
  // Woodblock joins the hook and sweep in one contour.
  const head = foot ? derived(glyph, glyph.contours.filter(c => c !== dot && c !== foot)) : read('𠂇')
  const hook = foot ? derived(glyph, [foot]) : read('乚')
  if (!head || !head.contours.length || !hook || (dotted && !dot)) return null

  // Sparse exports may lack 𠮜 or 尢. Borrow just the bounds from the
  // nested spelling, measuring the dotted frame last if necessary.
  let original = measure('⿱吅' + lower)
  if (!original && !dotted && lower !== '⿹⿷尢口口') original = measure('⿱吅⿹⿷尢口口')
  if (!original && lower !== '⿹⿷尤口口') original = measure('⿱吅⿹⿷尤口口')
  if (!original?.length) return null
  const frame = mapped(union(original.map(p => bounds(freeze(p)))), composer.face, region)
  const place = (part, box, name) => {
    const source = bounds(part)
    return { ...placed(part, source, mapped(box, [0, 0, 1, 1], frame), partInk(part), name), fixed: true }
  }
  const vessel = nativeTemplate(composer)
  const half = right => {
    if (!vessel) return mouth
    const row = vessel.lower, [x0, , x1] = bounds(row)
    const contours = row.contours.filter(c => {
      const [left, , rightEdge] = pointsBox(c.light)
      return (left + rightEdge > x0 + x1) === right
    })
    return contours.length ? derived(row, contours) : mouth
  }
  const westBox = [.076, .09, .37, .45], eastBox = [.56, .202, .835, .512]
  const west = vessel ? tallMouth(half(false), westBox) : mouth
  const bars = crossings(inkRings(inBox(west, westBox)), 0, .2)
  const landing = bars.length >= 4 ? (bars.at(-1) + bars.at(-2)) / 2 : .426
  const sweep = yayuHead(head, landing)
  if (!sweep) return null

  // Extend the horizontal run of the hook between the stem and the
  // upturned tip. Scale both ends alike, preserving the corner curves.
  const [x0, y0, x1, y1] = bounds(hook)
  const width = x1 - x0, height = y1 - y0
  const hookBox = [.434, 0, 1, .627]
  const stem = openSpan(hook, 0, x0 + .28 * width, x1 - .28 * width, .82 * width / (1000 * (hookBox[2] - hookBox[0])))
  const slim = openSpan(stem, 1, y0 + .5 * height, y1 - .25 * height, .82 * height / (1000 * hookBox[3]))
  const pieces = {
    head: place(sweep, [0, landing, .76, .76], '𠂇'),
    hook: place(slim, hookBox, '乚'),
    west: place(west, westBox, '口'),
    east: place(vessel ? tallMouth(half(true), eastBox) : mouth, eastBox, '口'),
    dot: dotted && place(derived(glyph, [dot]), [.807, .578, .959, .743], '丶'),
  }
  // 吅 can itself be a decomposition with two independently drawn mouths.
  const pair = !vessel && measure('吅')
  const upper = vessel?.upper ?? (pair?.length && joinedDrawing(pair, '吅').part)
  if (!upper) return null
  const top = place(upper, [.128, .75, .82, 1], '吅 in 器')
  return [top, ...groups.map(([ch, ...names]) => joinedDrawing(names.map(name => pieces[name]), ch + ' in 器'))]
}

export function qiFamilyParts(composer, form, region, measure) {
  const { top, bottom, body, leaves, host } = form
  if (form.groups) return yayuParts(composer, form, region, measure)
  if (form.compact && composer.excluded(form.compact)) return null
  const gong = host === '噐'
  const native = !gong && nativeTemplate(composer)
  const measureReference = () => {
    if (gong && !composer.excluded('噐') && composer.glyphRecord('噐')?.v === 1) return measure('噐')
    if (composer.excluded('吅') || composer.excluded(gong ? '工' : '犬')) return null
    return measure(gong ? gongReference : qiReference)
  }
  const reference = native ? null : measureReference()
  const template = native || (gong ? gongTemplate(reference) : composedTemplate(reference, body))
  if (!template) return null
  const post = leaves.includes('𫩏') && !composer.excluded('丨') && composer.glyph('丨')
  const mouths = (ch, row) => ch === '吅' ? row : ch === '口' ? singleMouth(row) : dividedMouth(row, post)
  const upper = top && mouths(top, template.upper), lower = mouths(bottom, template.lower)
  if (!lower || (top && !upper)) return null
  const rows = markedRows(composer, form, template, !!native, upper, lower, measure)
  if (!rows) return null
  const boxes = rows.map(bounds), extent = union(boxes)
  const middle = spelling(form)
  // The right dot is inside 大. Reuse its paired-mouth width so a divided
  // frame cannot squeeze the clearance under the crossbar.
  const stack = middle === '⿷大丶' ? '⿳吅⿷大丶吅' : '⿳' + top + middle + bottom
  const original = top
    ? measure(stack) ?? reference ?? measureReference()
    : (gong || composer.excluded('大') ? null : measure('⿱大' + bottom)) ?? measure('⿱' + middle + bottom)
  if (!original) return null
  const originalInk = union(original.map(piece => bounds(freeze(piece))))
  const frame = mapped(originalInk, composer.face, region)
  const parts = rows.map((row, i) => ({
    ...placed(row, boxes[i], mapped(boxes[i], extent, frame), partInk(row), leaves[i] + ' in ' + host),
    fixed: true,
  }))
  if (!form.compact) return parts
  const index = form.compact === '哭' ? 2 : parts.length - 2
  const [inner] = parts.splice(index, 1)
  return [joinedDrawing(parts, form.compact + ' in ' + host), inner]
}
