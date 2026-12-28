// @ts-check
// One stroke with several bends, sharp (#(PDPD), #(DTDT), #(HSHSH)) or round (the lying wave
// #(-◟-◞◜◝-◟-◞◜◝) over 平 in Tây Sơn edicts), drawn with one pen. A chain joins its strokes from the
// face's own, which no face has drawn to follow one another this often: each arrives with its own
// head and tail. The pen keeps the width of every leg to its direction, as the face's strokes do.
import table from './bent-stroke.json' with { type: 'json' }
import { makePart, partInk, placed } from './geometry.js'
import { drawingChain } from './chain-corrections.js'
import { historicalChainGraph } from './historical-chains.js'
import { SEGMENTS, parseChain } from './stroke-chain.js'

/** @typedef {{ kind: 'up' | 'lie' | 'step' | 'three', wave: boolean, first: number, bends: number }} Bent */
/** @typedef {[number, number]} Point */
/** @typedef {{ N: number, P: number, T: number, H: number, S: number, cap: number, taper: number, weight: number }} Pen */

/** The 3 of 布依 characters: two legs, then a bowl. */
export const THREE = '#(㇇◝◞)'
/** Two arcs that together make one half of a wave. @type {Record<string, [string, number]>} */
const HALVES = { '-◜-◟': ['up', 0], '◝◞': ['up', 1], '-◟-◞': ['lie', 0], '◜◝': ['lie', 1] }
/** Two directions a sharp stroke turns between, and the end it starts from. @type {Record<string, [string, number]>} */
const TURNS = { PN: ['up', 0], NP: ['up', 1], NT: ['lie', 0], TN: ['lie', 1], HS: ['step', 0], SH: ['step', 1] }

const PLAIN = new Set('丿丶㇀一丨𠃍𠃊㇅㇎𠃑')
/** The legs from which a stroke has no code of its own. @type {Record<string, number>} */
const LEAST = { up: 2, lie: 2, step: 4 }

/** @type {Map<string, Bent | null>} */
const read = new Map()

/** What a chain bends like, or null where it is no such stroke or a character already is one (㇅ ㇎).
 *  @param {any} text @returns {Bent | null} */
export function bentStroke(text) {
  if (typeof text !== 'string' || !text.startsWith('#(')) return null
  let bent = read.get(text)
  if (bent === undefined) read.set(text, bent = reading(text))
  return bent
}

/** @param {string} text @returns {Bent | null} */
function reading(text) {
  if (text === THREE) return { kind: 'three', wave: true, first: 0, bends: 3 }
  // A historical spelling states how its strokes join, which need not be end to end.
  const chain = historicalChainGraph(drawingChain(text)) ? null : parseChain(text)
  if (!chain || chain.closed || chain.strokes.length < 2 || chain.strokes.some(s => s.cross !== null)) return null
  const written = chain.strokes.map(s => (s.reversed ? '-' : '') + s.char)
  if (written.every(s => /^-?[◜◝◞◟]$/u.test(s))) {
    if (written.length % 2) return null
    const halves = Array.from({ length: written.length / 2 }, (_, i) => HALVES[written[2 * i] + written[2 * i + 1]])
    if (halves.some((half, i) => !half || half[0] !== halves[0][0] || half[1] !== (halves[0][1] + i) % 2)) return null
    return { kind: /** @type {any} */ (halves[0][0]), wave: true, first: halves[0][1], bends: halves.length }
  }
  // 乀 and the hooked strokes keep their own shapes; only the plain ones are drawn as legs.
  if (!written.every(s => PLAIN.has(s))) return null
  const legs = [...chain.strokes.map(s => SEGMENTS[s.char]).join('')], turn = TURNS[legs[0] + legs[1]]
  if (!turn || legs.some((leg, i) => leg !== legs[i % 2]) || legs.length < LEAST[turn[0]]) return null
  return { kind: /** @type {any} */ (turn[0]), wave: false, first: turn[1], bends: legs.length - 1 }
}

/** The ends and bends in a unit square, y down. @param {Bent} bent @returns {Point[]} */
function stations({ kind, first, bends }) {
  const legs = bends + 1
  if (kind !== 'step') {
    return Array.from({ length: legs + 1 }, (_, i) => {
      const side = (i + first) % 2, along = i / legs
      return kind === 'up' ? [1 - side, along] : [along, side]
    })
  }
  let x = 0, y = 0
  /** @type {Point[]} */
  const out = [[0, 0]]
  for (let i = 0; i < legs; i++) {
    if ((i + first) % 2) y++
    else x++
    out.push([x, y])
  }
  return out.map(p => [p[0] / x, p[1] / y])
}

/** The line of the 3, its two legs meeting in a turned corner. @returns {Point[]} */
function threeLine() {
  /** @type {Point[]} */
  let out = []
  const legs = [[0.07, 0.03], [0.86, 0], [0.36, 0.42]]
  for (let i = 0; i < 2; i++) for (let k = 0; k < 20; k++) {
    out.push([legs[i][0] + (legs[i + 1][0] - legs[i][0]) * k / 20, legs[i][1] + (legs[i + 1][1] - legs[i][1]) * k / 20])
  }
  const [a, b, c, d] = [[0.36, 0.42], [1.06, 0.4], [1.16, 1.04], [0, 0.97]]
  for (let k = 0; k <= 40; k++) {
    const t = k / 40, u = 1 - t
    const at = (/** @type {number} */ i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]
    out.push([at(0), at(1)])
  }
  for (let turn = 0; turn < 3; turn++) {
    const row = out, eased = (/** @type {number} */ i, /** @type {0 | 1} */ k) => (row[i - 1][k] + 2 * row[i][k] + row[i + 1][k]) / 4
    out = row.map((p, i) => !i || i === row.length - 1 ? p : [eased(i, 0), eased(i, 1)])
  }
  const wide = Math.max(...out.map(p => p[0]))
  return out.map(p => [p[0] / wide, p[1]])
}

const STEPS = 24
/** The body the foot of the 3 keeps. */
const FOOT = 0.62
/** A wave through its bends, a cosine between each two. @param {Point[]} points @param {boolean} lying @returns {Point[]} */
function waveLine(points, lying) {
  const swing = lying ? 1 : 0
  /** @type {Point[]} */
  const out = []
  for (let i = 0; i + 1 < points.length; i++) for (let k = 0; k < STEPS; k++) {
    const t = k / STEPS, turned = (1 - Math.cos(Math.PI * t)) / 2
    out.push(/** @type {Point} */ ([0, 1].map(d => points[i][d] + (points[i + 1][d] - points[i][d]) * (d === swing ? turned : t))))
  }
  out.push(points[points.length - 1])
  return out
}

/** @param {Point} a @param {Point} b @returns {Point} */
function towards(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
}

/** The share of a stem a leg running along `v` has, y down. @param {Pen} pen @param {Point} v */
function widthOf(pen, v) {
  const at = Math.atan2(-v[1], v[0]) * 180 / Math.PI
  const named = [[-180, pen.H], [-135, pen.P], [-90, pen.S], [-45, pen.N], [0, pen.H], [45, pen.T], [90, pen.T], [180, pen.H]]
  let k = 0
  while (k < named.length - 2 && at > named[k + 1][0]) k++
  const t = (at - named[k][0]) / (named[k + 1][0] - named[k][0]), eased = t * t * (3 - 2 * t)
  return named[k][1] + (named[k + 1][1] - named[k][1]) * eased
}

/** @param {Point} p @param {Point} v @param {number} by @returns {Point} */
const beside = (p, v, by) => [p[0] - v[1] * by, p[1] + v[0] * by]

/** The points of a tip, from the left side of a stroke leaving along `v` to its right.
 *  @param {Point} at @param {Point} v @param {number} width @param {number} cap @returns {Point[]} */
function tip(at, v, width, cap) {
  if (!cap) return []
  return [1, 2, 3, 4, 5].map(step => {
    const angle = Math.PI * step / 6, out = Math.sin(angle) * width / 2 * cap
    const side = beside(at, v, Math.cos(angle) * width / 2)
    return [side[0] + v[0] * out, side[1] + v[1] * out]
  })
}

/** Curves through a row of points, as control and end points. @param {Point[]} row @returns {Point[]} */
function curves(row) {
  return row.slice(1).flatMap((end, i) => {
    const before = row[Math.max(i - 1, 0)], start = row[i], after = row[Math.min(i + 2, row.length - 1)]
    return [[start[0] + (end[0] - before[0]) / 6, start[1] + (end[1] - before[1]) / 6],
      [end[0] - (after[0] - start[0]) / 6, end[1] - (after[1] - start[1]) / 6], end]
  })
}

/** Where two lines meet, each given by two points. @param {Point[]} s @param {Point[]} t @returns {Point} */
function crossing([a, b], [c, d]) {
  const k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
  if (Math.abs(k) < 1e-9) return b
  const u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k
  return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]
}

/** The outline of a round stroke along `line`, no thinner at its end than `foot` of its weight.
 *  @param {Point[]} line @param {Pen} pen @param {number} width @param {number} [foot] */
function round(line, pen, width, foot = 0) {
  const last = line.length - 1
  const at = line.map((p, i) => {
    const v = towards(line[Math.max(i - 1, 0)], line[Math.min(i + 1, last)])
    let own = width * widthOf(pen, v)
    // The brush leaves the paper on a last leg that rises or runs back; a falling one it sets down.
    const left = (last - i) / STEPS
    if (left < 0.8 && !(v[1] > 0 && v[0] > 0)) own *= 1 - pen.taper * (1 - left / 0.8)
    if (left < 1) own = Math.max(own, width * foot * (1 - left / 2))
    return { p, v, own }
  })
  const kept = at.filter((_, i) => i % 3 === 0 || i === last)
  const left = kept.map(({ p, v, own }) => beside(p, v, own / 2)), right = kept.map(({ p, v, own }) => beside(p, v, -own / 2))
  const start = at[0], end = at[last]
  return closed([
    ['C', left],
    ['T', [left[left.length - 1], ...tip(end.p, end.v, end.own, pen.cap), right[right.length - 1]]],
    ['C', [...right].reverse()],
    ['T', [right[0], ...tip(start.p, [-start.v[0], -start.v[1]], start.own, pen.cap), left[0]]],
  ])
}

/** The outline of a sharp stroke through `points`. @param {Point[]} points @param {Pen} pen @param {number} width */
function sharp(points, pen, width) {
  const legs = points.slice(1).map((b, i) => {
    const a = points[i], v = towards(a, b), own = width * widthOf(pen, v), t = pen.taper
    const slanted = Math.abs(v[0] * v[1]) > 0.05, falls = v[0] > 0 && v[1] > 0
    // A falling leg swells towards its foot, the others thin towards theirs.
    const from = !slanted ? own : falls ? own * (1 - t * (i ? 0.75 : 0.35)) : own * (1 + t * 0.35)
    const to = !slanted ? own : falls ? own * (1 + t * 0.12) : own * (1 - t * 0.6)
    return { v, a, b, from, to, left: [beside(a, v, from / 2), beside(b, v, to / 2)], right: [beside(a, v, -from / 2), beside(b, v, -to / 2)] }
  })
  const first = legs[0], end = legs[legs.length - 1]
  const side = (/** @type {'left' | 'right'} */ s) =>
    [first[s][0], ...legs.slice(1).map((leg, i) => crossing(legs[i][s], leg[s])), end[s][1]]
  const left = side('left'), right = side('right')
  return closed([
    ['L', left],
    ['T', [left[left.length - 1], ...tip(end.b, end.v, end.to, pen.cap), right[right.length - 1]]],
    ['L', [...right].reverse()],
    ['T', [right[0], ...tip(first.a, [-first.v[0], -first.v[1]], first.from, pen.cap), left[0]]],
  ])
}

/** Runs of points, each starting where the last ended, as one outline.
 *  @param {[string, Point[]][]} runs @returns {{ ops: [string, number, boolean][], points: Point[] }} */
function closed(runs) {
  /** @type {[string, number, boolean][]} */
  const ops = [['M', 1, false]], points = [runs[0][1][0]]
  for (const [kind, row] of runs) {
    if (kind === 'C' || (kind === 'T' && row.length > 2)) {
      points.push(...curves(row))
      for (let i = 1; i < row.length; i++) ops.push(['C', 3, false])
    } else {
      points.push(...row.slice(1))
      for (let i = 1; i < row.length; i++) ops.push(['L', 1, false])
    }
  }
  return { ops, points }
}

/** A bent stroke filling `box` (y up), `width` a stem at the light and at the heavy weight. `fall` draws
 *  the last leg out to a point under the box.
 *  @param {Bent} bent @param {string} style @param {number[]} box @param {number[]} width @param {number[]} [fall] */
export function bentPart(bent, style, box, width, fall) {
  const pen = /** @type {Record<string, Pen>} */ (table.styles)[style] ?? table.styles.sans
  const edge = Math.min(width[0] * Math.max(pen.N, 1) / 2, (box[2] - box[0]) / 4, (box[3] - box[1]) / 4)
  const x = (/** @type {number} */ v) => box[0] + edge + (box[2] - box[0] - 2 * edge) * v
  const y = (/** @type {number} */ v) => -(box[3] - edge) + (box[3] - box[1] - 2 * edge) * v
  const own = bent.kind === 'three' ? threeLine() : stations(bent)
  const ends = own.map(p => /** @type {Point} */ ([x(p[0]), y(p[1])]))
  if (fall) ends[ends.length - 1] = [fall[0], -fall[1]]
  const line = bent.kind === 'three' ? ends : bent.wave ? waveLine(ends, bent.kind === 'lie') : ends
  const [light, heavy] = width.map(w => bent.wave ? round(line, pen, w * pen.weight, bent.kind === 'three' ? FOOT : 0) : sharp(line, pen, w * pen.weight))
  const flat = (/** @type {Point[]} */ points) => Float64Array.from(points.flatMap(p => [p[0], -p[1]]))
  return makePart([{ ops: light.ops, light: flat(light.points), heavy: flat(heavy.points), width: null }])
}

/** Whether a lying stroke's last leg falls. @param {Bent} bent */
export const endsLow = bent => bent.kind === 'lie' && (bent.bends + 1 + bent.first) % 2 === 1

/** The room a bent stroke takes of `region`: it runs the region's length, and swings no wider than a
 *  written one does. @param {Bent} bent @param {number[]} region */
export function bentRoom(bent, region) {
  const w = region[2] - region[0], h = region[3] - region[1], swing = bent.bends === 1 ? 0.45 : Math.min(0.4, 0.2 + 0.03 * bent.bends)
  const wide = bent.kind === 'up' ? Math.min(w, h * swing) : bent.kind === 'three' ? Math.min(w, h * 0.74) : w
  const high = bent.kind === 'lie' ? Math.min(h, w * swing) : h
  const cx = (region[0] + region[2]) / 2, cy = (region[1] + region[3]) / 2
  return [cx - wide / 2, cy - high / 2, cx + wide / 2, cy + high / 2]
}

/** Where a part held by the 3 stands: in its upper bowl, clear of the legs. @param {number[]} region */
export function bentSeat(region) {
  const [x0, y0, x1, y1] = bentRoom(/** @type {Bent} */ (bentStroke(THREE)), region), w = x1 - x0, h = y1 - y0
  return [x0 + 0.17 * w, y1 - 0.31 * h, x0 + 0.42 * w, y1 - 0.14 * h]
}

/** A bent stroke as a component. @param {any} composer @param {string} key @param {number[]} region
 *  @param {string} [written] */
export function bentStrokeParts(composer, key, region, written = key) {
  const bent = bentStroke(key)
  // An excluded stroke draws nothing, under the spelling written or the one it is read as.
  const strokes = [...written.slice(2, -1), ...key.slice(2, -1), ...(parseChain(key)?.strokes ?? []).map(s => s.char)]
  if (!bent || composer.excluded(key) || strokes.some(char => composer.excluded(char))) return null
  const part = bentPart(bent, composer.fontStyle, bentRoom(bent, region), composer.stem0[0])
  return [placed(part, part.box, part.box, partInk(part), `chain ${written}, pen`)]
}

/** The 3, where its cell is no narrower than one is written: in the narrow left of 𭥟 it keeps the
 *  recorded drawing that mirrors the right. @param {any} composer @param {string} key
 *  @param {number[]} region @param {string} [written] */
export const bentThreeParts = (composer, key, region, written = key) =>
  key === THREE && region[2] - region[0] >= 0.42 * (region[3] - region[1]) ? bentStrokeParts(composer, key, region, written) : null
