// @ts-check
// The three stems of 告, made from any cut whose stem stops on the lower bar: the other two forms
// carry that stem on through the bar, so all three keep one cut's proportions and weight.
import { commands, derived, rings } from './geometry.js'

/** The foot of a free stem, left to right, in stem widths above its lowest point: read from each
 *  face's own 吿 (serif, pen-writing), 口 (woodblock) or 牛 (fangsong, regular).
 *  @type {Record<string, readonly (readonly [number, number])[]>} */
const FEET = {
  sans: [
    [0, 0],
    [1, 0]
  ],
  serif: [
    [0, 0],
    [0.38, 0],
    [0.76, 0.12],
    [1, 0.3]
  ],
  woodblock: [
    [0, 0],
    [0.14, 0],
    [0.62, 0.12],
    [1, 0.37]
  ],
  fangsong: [
    [0, 0.8],
    [0.08, 0.7],
    [0.82, 0.03],
    [0.93, 0],
    [1, 0.08]
  ],
  regular: [
    [0, 1.1],
    [0.14, 0.45],
    [0.27, 0.12],
    [0.4, 0],
    [0.56, 0.04],
    [0.76, 0.3],
    [0.92, 0.85],
    [1, 1.3]
  ],
  'pen-writing': [
    [0, 0.5],
    [0.05, 0.24],
    [0.2, 0.08],
    [0.45, 0],
    [0.7, 0],
    [0.9, 0.12],
    [1, 0.34]
  ]
}

/** @typedef {{ left: number, right: number, barTop: number, barFoot: number, mouth: number, inner: number }} Stem */
/** A place on the outline: where it stands in the light master and, on the same edge, in the heavy.
 *  @typedef {[light: number, heavy: number]} Edge */

/** The outlines of `part` as closed rings of `[light x, light y, heavy x, heavy y]`.
 *  @param {any} part @returns {number[][][]} */
function edges(part) {
  const light = rings(
    part.contours,
    part.contours.map((/** @type {any} */ c) => c.light)
  )
  const heavy = rings(
    part.contours,
    part.contours.map((/** @type {any} */ c) => c.heavy)
  )
  return light.map((/** @type {number[]} */ ring, /** @type {number} */ k) =>
    Array.from({ length: ring.length / 2 }, (_, i) => [
      ring[2 * i],
      ring[2 * i + 1],
      heavy[k][2 * i],
      heavy[k][2 * i + 1]
    ])
  )
}

/** The spans of ink (nonzero winding) along `axis`: 0 reads across at the height `at`, 1 reads up at
 *  the x `at`.
 *  @param {number[][][]} lines @param {0 | 1} axis @param {number} at @returns {[Edge, Edge][]} */
function spans(lines, axis, at) {
  /** @type {[Edge, number][]} */
  const hits = []
  for (const ring of lines) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const p = a[1 - axis],
        q = b[1 - axis]
      if (p <= at === q <= at) continue
      const t = (at - p) / (q - p)
      hits.push([
        [a[axis] + t * (b[axis] - a[axis]), a[2 + axis] + t * (b[2 + axis] - a[2 + axis])],
        q > p ? 1 : -1
      ])
    }
  }
  hits.sort((a, b) => a[0][0] - b[0][0])
  /** @type {[Edge, Edge][]} */
  const out = []
  let winding = 0
  /** @type {Edge} */
  let start = [0, 0]
  for (const [edge, turn] of hits) {
    const before = winding
    winding += turn
    if (!before && winding) start = edge
    else if (before && !winding) {
      const last = out.at(-1)
      if (last && start[0] - last[1][0] < 0.5) last[1] = edge
      else out.push([start, edge])
    }
  }
  return out
}

/** @param {[Edge, Edge]} span */
const extent = ([a, b]) => b[0] - a[0]

/** The stem of a 告 in both masters, measured where it meets the lower bar, with the height its foot
 *  reaches; null where the ink reads otherwise.
 *  @param {any} part @returns {{ light: Stem, heavy: Stem, foot: number } | null} */
function stemOf(part) {
  const lines = edges(part)
  const [x0, y0, x1, y1] = part.box
  const w = x1 - x0,
    h = y1 - y0
  if (!(w > 0 && h > 0)) return null
  // The stem's column is the one whose topmost ink runs from the crown to the lower bar.
  let crown = null,
    column = 0
  for (let step = 30; step <= 70; step++) {
    const x = x0 + (step / 100) * w
    const top = spans(lines, 1, x).at(-1)
    if (top && (!crown || extent(top) > extent(crown) + 1)) {
      crown = top
      column = x
    }
  }
  if (!crown || extent(crown) < 0.3 * h) return null
  for (const share of [0.62, 0.68, 0.56]) {
    const across = spans(lines, 0, y0 + share * h).find(([a, b]) => a[0] <= column && column <= b[0])
    if (!across || extent(across) > 0.3 * w) continue
    const [left, right] = across,
      width = extent(across)
    // Beside the stem a column crosses 口's foot and head, then the lower bar. The falling stroke can
    // cross it higher up, so only those three are read. 口 can be so narrow inside that a column far
    // from the stem runs down its leg.
    /** @param {number} edge @param {number} way */
    const beside = (edge, way) => {
      for (const far of [0.5, 0.3, 0.15]) {
        const [sole, head, bar] = spans(lines, 1, edge + way * far * width)
        if (sole && head && bar && extent(head) < 0.2 * h && extent(bar) < 0.2 * h) return [head, bar]
      }
      return null
    }
    const west = beside(left[0], -1),
      east = beside(right[0], 1)
    if (!west || !east) continue
    /** @param {0 | 1} master @returns {Stem} */
    const read = (master) => {
      /** @param {0 | 1} stroke @param {0 | 1} side */
      const mid = (stroke, side) => (west[stroke][side][master] + east[stroke][side][master]) / 2
      return {
        left: left[master],
        right: right[master],
        barTop: mid(1, 1),
        barFoot: mid(1, 0),
        mouth: mid(0, 1),
        inner: mid(0, 0)
      }
    }
    const light = read(0)
    if (!(light.inner < light.mouth && light.mouth < light.barFoot && light.barFoot < light.barTop)) continue
    const own = spans(lines, 1, (left[0] + right[0]) / 2).find(
      ([a, b]) => a[0] <= light.barTop && light.barTop <= b[0]
    )
    if (own) return { light, heavy: read(1), foot: own[0][0] }
  }
  return null
}

/** Whether the ink where `stem` meets the bar runs clockwise (y up). A cut can hold strokes of
 *  either direction, and a stroke laid against the bar's own would cut it open.
 *  @param {any} part @param {Stem} stem */
function clockwise(part, stem) {
  const x = (stem.left + stem.right) / 2,
    y = (stem.barTop + stem.barFoot) / 2
  let winding = 0
  for (const ring of rings(
    part.contours,
    part.contours.map((/** @type {any} */ c) => c.light)
  )) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      const [ax, ay, bx, by] = [ring[i], ring[i + 1], ring[j], ring[j + 1]]
      if (ay <= y !== by <= y && ax + ((y - ay) / (by - ay)) * (bx - ax) > x) winding += by > ay ? 1 : -1
    }
  }
  return winding < 0
}

/** The stroke that carries `stem` below the bar, as points around it. It starts up in the stem and,
 *  joined, ends deep in 口's head, so a weight change that thins every outline leaves no seam.
 *  @param {Stem} stem @param {'gap' | 'joined'} id @param {readonly (readonly [number, number])[]} foot
 *  @param {boolean} reverse */
function extension(stem, id, foot, reverse) {
  const { left, right, barTop, barFoot, mouth, inner } = stem
  const width = right - left,
    top = barTop + 0.5 * width,
    room = barFoot - mouth
  const low =
    id === 'joined' ? inner + 0.3 * (mouth - inner) : mouth + Math.min(Math.max(0.28 * room, 26), 0.5 * room)
  const rise = Math.max(...foot.map(([, y]) => y)) * width
  const scale = rise > 0 ? Math.min(1, (0.8 * (barFoot - low)) / rise) : 1
  /** @type {readonly (readonly [number, number])[]} */
  const end =
    id === 'joined'
      ? [
          [0, 0],
          [1, 0]
        ]
      : foot
  const points = [
    [left, top],
    ...end.map(([x, y]) => [left + x * width, low + y * width * scale]),
    [right, top]
  ]
  return Float64Array.from((reverse ? points.reverse() : points).flat())
}

/** `part`, a cut of 告, with the stem the form asks for; null where the cut does not draw the
 *  stem stopping on the bar and so lends no form.
 *  @param {any} part @param {string} id @param {string} style */
export function gaoStem(part, id, style) {
  if (!part?.contours?.length) return null
  const stem = stemOf(part)
  // A foot below the bar is a stem that already passes through it.
  if (!stem || stem.light.barFoot - stem.foot > 0.12 * (stem.light.barFoot - stem.light.mouth)) return null
  if (id === 'plain') return part
  if (id !== 'gap' && id !== 'joined') return null
  const foot = FEET[style] ?? FEET.sans
  const reverse = clockwise(part, stem.light)
  const below = extension(stem.light, id, foot, reverse)
  const { width, scaled, foreign, kindred } = part.contours[0]
  const stroke = {
    ops: commands('M' + 'L'.repeat(below.length / 2 - 1)),
    light: below,
    heavy: extension(stem.heavy, id, foot, reverse),
    width,
    ...(scaled ? { scaled } : {}),
    ...(foreign ? { foreign } : {}),
    ...(kindred ? { kindred } : {})
  }
  const made = derived(part, [...part.contours, stroke], part.box)
  return part.fixed ? { ...made, fixed: true } : made
}
