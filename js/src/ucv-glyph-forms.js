// @ts-check
// IRG's UCV entries 184 (黑/黒), 185 (熏/𤋱), 186 (柬/東), 187 (曾/曽) and 188 (會/㑹) unify two
// forms that differ only inside one box: two dots in it, or a line closing each cell. A face's
// glyph draws one of them for a character whatever a description names, so Noto Sans CJK JP draws
// 嚜 with 黑 where ⿰口⿱黒土 asks for 黒. `ucv-glyph-forms.json` (`scripts/build_ucv_glyph_forms.py`)
// records, per face, which form each glyph draws and where its box's inside lies; a glyph drawn in
// the other form keeps its own outline with the inside of that box taken from the face's glyph of
// the asked form.
import { commands, derived } from './geometry.js'
import measured from './ucv-glyph-forms.json' with { type: 'json' }

/** @typedef {{ ops: any[], light: Float64Array, heavy: Float64Array }} Contour */
/** @typedef {{ contours: Contour[], box: number[], reverse?: boolean }} Part */
/** @typedef {[string, 'L' | 'R']} Form */

/** The top of 黑 that no code point names (ids-input's `&X-00067;`, drawn as U+F0043). */
const BLACK_TOP = ['&X-00067;', '\u{F0043}']

/** The form each member names: its entry and side. @type {Map<string, Form>} */
const MEMBERS = new Map()
/** The member a description swaps a member for to find the glyph of the other form. @type {Map<string, string>} */
const PARTNERS = new Map()
for (const [entry, [left, right]] of Object.entries(measured.pairs)) {
  MEMBERS.set(left, [entry, 'L']).set(right, [entry, 'R'])
  PARTNERS.set(left, right).set(right, left)
}
for (const top of BLACK_TOP) { MEMBERS.set(top, ['184', 'L']); PARTNERS.set(top, '里') }

const FACES = /** @type {Record<string, { donors: Record<string, string[]>, forms: Record<string, Record<string, (string | number)[]>>, lenders?: Record<string, string[]> }>} */ (measured.faces)

/** Whether `style` has measured glyphs. @param {string} style */
export const hasUcvForms = style => Object.hasOwn(FACES, style)

/** The forms a description names by its members, by entry; an entry named both ways names none.
 *  With `apart`, 里 names 黒's form, as it does over 灬 (黙 ⿱⿰里犬灬) and as a cut of it does
 *  anywhere: 黑's top is no 里. @param {string} key @param {boolean} [apart] @returns {Map<string, 'L' | 'R'>} */
export function namedForms(key, apart = key.includes('灬')) {
  /** @type {Map<string, 'L' | 'R' | null>} */
  const found = new Map()
  for (const token of key.match(/&[^;]+;|./gu) ?? []) {
    const form = MEMBERS.get(token) ?? (apart && token === '里' ? /** @type {Form} */ (['184', 'R']) : undefined)
    if (!form) continue
    const [entry, side] = form
    found.set(entry, found.has(entry) && found.get(entry) !== side ? null : side)
  }
  return /** @type {Map<string, 'L' | 'R'>} */ (new Map([...found].filter(([, side]) => side !== null)))
}

/** The description with each named member written in its other form; 黑's top, spelled as 黑 less
 *  灬 (㇯黑灬), is written 里. @param {string} key */
export function partnerKey(key) {
  return (key.replaceAll('㇯黑灬', '里').match(/&[^;]+;|./gu) ?? []).map(token => PARTNERS.get(token) ?? token).join('')
}

/** The form `char`'s glyph draws for `entry` in `style`, and its box's inside, or null where unmeasured.
 *  @param {string} style @param {string} char @param {string} entry */
export function glyphForm(style, char, entry) {
  const row = FACES[style]?.forms[char]?.[entry]
  return row ? { side: /** @type {'L' | 'R'} */ (row[0]), inside: /** @type {number[]} */ (row.slice(1)) } : null
}

/** @type {Record<string, string>} */
const SPELLED = /** @type {any} */ (measured).spelled ?? {}

/** The character a description names where it writes 黑's top as ids-input does (㇯黑灬, or
 *  &X-00067; or U+F0043), which BabelStone writes {68}: ⿱⿰㇯黑灬占灬 is 㸃. @param {string} key */
export function spelledCharacter(key) {
  return SPELLED[BLACK_TOP.reduce((text, top) => text.replaceAll(top, '㇯黑灬'), key)] ?? null
}

/** @type {Map<string, string[]>} */
const donorsBy = new Map()

/** The face's glyphs that can lend the inside of their box for `side` of `entry`, the closest
 *  in shape to `host`'s box first: 黙's narrow top-left takes 點's 黑, which the font already drew
 *  narrow, before the standalone 黑 squeezed into it. Without a host, the entry's own donor.
 *  @param {string} style @param {string} entry @param {'L' | 'R'} side @param {string} [host] */
export function insideDonors(style, entry, side, host) {
  const face = FACES[style]
  const own = face?.donors[entry]?.[side === 'L' ? 0 : 1]
  if (!own) return []
  const box = host && glyphForm(style, host, entry)?.inside
  if (!box) return [own]
  const id = `${style}\u0000${entry}\u0000${side}\u0000${host}`
  const known = donorsBy.get(id)
  if (known) return known
  const lenders = new Set(face.lenders?.[entry] ?? [])
  const [w, h] = [box[2] - box[0], box[3] - box[1]]
  const misfit = (/** @type {number[]} */ b) =>
    Math.abs(Math.log((b[2] - b[0]) / (b[3] - b[1]) / (w / h))) + 0.5 * Math.abs(Math.log((b[2] - b[0]) * (b[3] - b[1]) / (w * h)))
  /** @type {[string, number][]} */
  const ranked = []
  for (const [char, forms] of Object.entries(face.forms)) {
    const row = forms[entry]
    if (char === host || !row || row[0] !== side || !lenders.has(char)) continue
    const b = /** @type {number[]} */ (row.slice(1))
    if (b[2] > b[0] && b[3] > b[1]) ranked.push([char, misfit(b) - (char === own ? 0.05 : 0)])
  }
  ranked.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
  const out = ranked.slice(0, 6).map(([char]) => char)
  if (!out.includes(own)) out.push(own)
  donorsBy.set(id, out)
  return out
}

/** The face's own glyph for `side` of `entry`, the one its measurement took as the form.
 *  @param {string} style @param {string} entry @param {'L' | 'R'} side */
export function insideDonor(style, entry, side) {
  return insideDonors(style, entry, side)[0] ?? null
}

/** Where a glyph's own form for an entry differs from the one a description names, or null.
 *  @param {string} style @param {string} char @param {Map<string, 'L' | 'R'>} named
 *  @returns {{ entry: string, side: 'L' | 'R' } | null} */
export function formToSwap(style, char, named) {
  for (const [entry, side] of named) {
    const form = glyphForm(style, char, entry)
    if (form && form.side !== side) return { entry, side }
  }
  return null
}

/** @param {Float64Array} points */
function boundsOfPoints(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1]
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return [x0, y0, x1, y1]
}
/** @param {Contour} contour */
const boundsOf = contour => boundsOfPoints(contour.light)

/** @param {Contour} contour */
function signedArea(contour) {
  const p = contour.light
  let sum = 0
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    sum += p[i] * p[j + 1] - p[j] * p[i + 1]
  }
  return sum / 2
}

/** The winding of a part's ink: that of its largest contour. @param {Part} part */
function inkSign(part) {
  let best = 0, sign = 0
  for (const contour of part.contours) {
    const a = signedArea(contour)
    if (Math.abs(a) > best) { best = Math.abs(a); sign = Math.sign(a) }
  }
  return sign
}

/** The contours that draw the inside of a box: centred in it and lying within it but for a stroke's
 *  reach into its walls. Counters, dots and the line of a cell all are; the outline of the walls,
 *  which runs round the whole box, and a stem that runs on past it are not. @param {Part} part @param {number[]} inside */
export function insideContours(part, inside) {
  const [x0, y0, x1, y1] = inside
  const least = Math.min(x1 - x0, y1 - y0)
  const rx = Math.max(0.22 * least, 0.12 * (x1 - x0)), ry = Math.max(0.22 * least, 0.12 * (y1 - y0)), edge = 0.04 * least
  return part.contours.filter(contour => {
    const [a, b, c, d] = boundsOf(contour)
    const cx = (a + c) / 2, cy = (b + d) / 2
    const round = a < x0 - edge && c > x1 + edge && b < y0 - edge && d > y1 + edge
    return !round && cx > x0 && cx < x1 && cy > y0 && cy < y1 &&
      a >= x0 - rx && c <= x1 + rx && b >= y0 - ry && d <= y1 + ry
  })
}

/** `contour` moved by `map` in both weight masters. @param {Contour} contour @param {(x: number, y: number) => number[]} map */
function mappedContour(contour, map) {
  const move = (/** @type {Float64Array} */ points) => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) [out[i], out[i + 1]] = map(points[i], points[i + 1])
    return out
  }
  return { ...contour, light: move(contour.light), heavy: move(contour.heavy) }
}

/** Moves each master of `contour` by its own map. @param {Contour} contour
 *  @param {(x: number, y: number) => number[]} light @param {(x: number, y: number) => number[]} heavy */
function mappedMasters(contour, light, heavy) {
  const move = (/** @type {Float64Array} */ points, /** @type {(x: number, y: number) => number[]} */ map) => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) [out[i], out[i + 1]] = map(points[i], points[i + 1])
    return out
  }
  return { ...contour, light: move(contour.light, light), heavy: move(contour.heavy, heavy) }
}

/** One axis of the donor's box mapped onto the host's, its cells' spans given: the gaps between
 *  cells (the line across 田, the stem down it) keep their thickness while the cells take up what
 *  the box gains or loses, so 黒's 田 squeezed into 黨's flat box keeps a middle line as heavy as
 *  its walls. The gaps give way only where they would fill over half the box.
 *  @param {number[][]} spans @param {number} d0 @param {number} d1 @param {number} h0 @param {number} h1 */
function partedAxis(spans, d0, d1, h0, h1) {
  const scale = (h1 - h0) / (d1 - d0)
  const linear = (/** @type {number} */ v) => h0 + (v - d0) * scale
  /** @type {number[][]} */
  const runs = []
  for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) {
    const last = runs[runs.length - 1]
    if (last && a < last[1]) last[1] = Math.max(last[1], b)
    else runs.push([a, b])
  }
  if (runs.length < 2) return linear
  const first = runs[0][0], end = runs[runs.length - 1][1]
  const gaps = runs.slice(1).reduce((sum, run, i) => sum + run[0] - runs[i][1], 0)
  const cells = end - first - gaps, room = linear(end) - linear(first)
  if (cells <= 0 || room <= 0) return linear
  const keep = Math.min(1, 0.5 * room / gaps), grow = (room - gaps * keep) / cells
  const knots = [[first, linear(first)]]
  for (const [i, [a, b]] of runs.entries()) {
    if (i) knots.push([a, knots[knots.length - 1][1] + (a - runs[i - 1][1]) * keep])
    knots.push([b, knots[knots.length - 1][1] + (b - a) * grow])
  }
  return (/** @type {number} */ v) => {
    if (v <= first) return knots[0][1] + (v - first) * scale
    if (v >= end) return knots[knots.length - 1][1] + (v - end) * scale
    const k = knots.findIndex(([at]) => at >= v)
    const [a, ha] = knots[k - 1], [b, hb] = knots[k]
    return b === a ? ha : ha + (v - a) * (hb - ha) / (b - a)
  }
}

/** A rectangle over `light` and `heavy` ([x0, y0, x1, y1] in each master), wound as `sign`.
 *  @param {Contour} like @param {number[]} light @param {number[]} heavy @param {number} sign */
function rectangle(like, light, heavy, sign) {
  const corners = (/** @type {number[]} */ [x0, y0, x1, y1]) =>
    Float64Array.from(sign > 0 ? [x0, y0, x1, y0, x1, y1, x0, y1] : [x0, y0, x0, y1, x1, y1, x1, y0])
  return { ...like, ops: commands('MLLL'), light: corners(light), heavy: corners(heavy) }
}

/** The gaps between neighbouring cells of a box, in both masters: side by side (`across`), the
 *  stem between columns, or one above another (`down`), the line between rows. Gaps over one
 *  another merge into one. @param {Contour[]} cells @param {'across' | 'down'} way */
function cellGaps(cells, way) {
  const [lo, hi] = way === 'across' ? [0, 2] : [1, 3]
  const [olo, ohi] = way === 'across' ? [1, 3] : [0, 2]
  /** @type {{ light: number[], heavy: number[] }[]} */
  const gaps = []
  const boxes = cells.map(c => ({ light: boundsOfPoints(c.light), heavy: boundsOfPoints(c.heavy) }))
  for (const a of boxes) {
    const next = boxes
      .filter(b => b.light[lo] >= a.light[hi] &&
        Math.min(a.light[ohi], b.light[ohi]) - Math.max(a.light[olo], b.light[olo]) > 0.5 * Math.min(a.light[ohi] - a.light[olo], b.light[ohi] - b.light[olo]))
      .sort((p, q) => p.light[lo] - q.light[lo])[0]
    if (!next) continue
    const span = (/** @type {'light' | 'heavy'} */ m) => {
      const out = [0, 0, 0, 0]
      out[lo] = a[m][hi]; out[hi] = next[m][lo]
      out[olo] = Math.min(a[m][olo], next[m][olo]); out[ohi] = Math.max(a[m][ohi], next[m][ohi])
      return out
    }
    const gap = { light: span('light'), heavy: span('heavy') }
    const same = gaps.find(g => g.light[lo] < gap.light[hi] && gap.light[lo] < g.light[hi])
    if (!same) { gaps.push(gap); continue }
    for (const m of /** @type {const} */ (['light', 'heavy'])) {
      same[m][olo] = Math.min(same[m][olo], gap[m][olo]); same[m][ohi] = Math.max(same[m][ohi], gap[m][ohi])
    }
  }
  return gaps
}

/**
 * `host` with the inside of its box drawn as `donor` draws the inside of its own. The host's
 * counters give way to the donor's, stretched to the host's box; ink inside it keeps its
 * proportions where it is small (dots) and spans the box where the donor's does (a line). A stem
 * the host's outline runs between its cells stays, and where the host has no counters to replace
 * the donor's rows come as lines. Null where either box has nothing inside or the two wind apart.
 * @param {Part} host @param {number[]} hostInside @param {Part} donor @param {number[]} donorInside
 */
export function swappedInside(host, hostInside, donor, donorInside) {
  const sign = inkSign(host)
  if (!sign || inkSign(donor) !== sign) return null
  const old = insideContours(host, hostInside), fresh = insideContours(donor, donorInside)
  if (!old.length || !fresh.length) return null
  const isInk = (/** @type {Contour} */ c) => Math.sign(signedArea(c)) === sign
  const oldCells = old.filter(c => !isInk(c)), freshCells = fresh.filter(c => !isInk(c))
  const [hx0, hy0, hx1, hy1] = hostInside, [dx0, dy0, dx1, dy1] = donorInside
  const sx = (hx1 - hx0) / (dx1 - dx0), sy = (hy1 - hy0) / (dy1 - dy0)
  const stretch = (/** @type {number} */ x, /** @type {number} */ y) => [hx0 + (x - dx0) * sx, hy0 + (y - dy0) * sy]
  const stretched = (/** @type {number[]} */ [x0, y0, x1, y1]) => [...stretch(x0, y0), ...stretch(x1, y1)]
  const like = old[0]
  // Each master's donor cells are placed with their parting lines kept whole.
  const parted = (/** @type {'light' | 'heavy'} */ m) => {
    const boxes = freshCells.map(c => boundsOfPoints(c[m]))
    const mx = partedAxis(boxes.map(b => [b[0], b[2]]), dx0, dx1, hx0, hx1)
    const my = partedAxis(boxes.map(b => [b[1], b[3]]), dy0, dy1, hy0, hy1)
    return (/** @type {number} */ x, /** @type {number} */ y) => [mx(x), my(y)]
  }
  const light = parted('light'), heavy = parted('heavy')
  /** @type {Contour[]} */
  const added = []
  if (oldCells.length) {
    if (freshCells.length) added.push(...freshCells.map(c => mappedMasters(c, light, heavy)))
    else {
      const all = (/** @type {'light' | 'heavy'} */ m) => oldCells.map(c => boundsOfPoints(c[m]))
        .reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])
      added.push(rectangle(like, all('light'), all('heavy'), -sign))
    }
    for (const gap of cellGaps(oldCells, 'across')) added.push(rectangle(like, gap.light, gap.heavy, sign))
  } else {
    const placed = (/** @type {(x: number, y: number) => number[]} */ map, /** @type {number[]} */ [x0, y0, x1, y1]) => [...map(x0, y0), ...map(x1, y1)]
    for (const gap of cellGaps(freshCells, 'down')) added.push(rectangle(like, placed(light, gap.light), placed(heavy, gap.heavy), sign))
  }
  // Ink inside the box (黑's dots, a bar) keeps the face's stroke weight: a bar stretches only
  // along its length and a dot shrinks no more than the box's roomier axis does.
  const weight = Math.min(1, Math.max(sx, sy))
  for (const contour of fresh.filter(isInk)) {
    const [a, b, c, d] = boundsOf(contour)
    const kx = c - a > 0.6 * (dx1 - dx0) ? sx : Math.min(weight, sx * 1.25)
    const ky = d - b > 0.6 * (dy1 - dy0) ? sy : Math.min(weight, sy * 1.25)
    const [cx, cy] = (freshCells.length ? light : stretch)((a + c) / 2, (b + d) / 2)
    added.push(mappedContour(contour, (x, y) => [cx + (x - (a + c) / 2) * kx, cy + (y - (b + d) / 2) * ky]))
  }
  const gone = new Set(old)
  return derived(host, [...host.contours.filter(c => !gone.has(c)), ...added], host.box)
}
