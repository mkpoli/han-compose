// @ts-check
// One stroke with several bends, sharp (#(PDPD), #(DTDT), #(HSHSH)) or round (the lying wave
// #(-◟-◞◜◝-◟-◞◜◝) over 平 in Tây Sơn edicts), drawn with one pen. A chain joins its strokes from the
// face's own, which no face has drawn to follow one another this often: each arrives with its own
// head and tail. The pen keeps the width of every leg to its direction, as the face's strokes do.
import table from './bent-stroke.json' with { type: 'json' }
import { makePart, partInk, placed, wound } from './geometry.js'
import { drawingChain } from './chain-corrections.js'
import { historicalChainGraph } from './historical-chains.js'
import { SEGMENTS, parseChain } from './stroke-chain.js'

/** @typedef {{ kind: 'up' | 'lie' | 'step' | 'three', wave: boolean, first: number, bends: number }} Bent */
/** @typedef {[number, number]} Point */
/** @typedef {{ N: number[], P: number[], T: number[], H: number, S: number, head: number, tail: number, cap: number, shoulder: number, slope: number, weight: number, three: number[] }} Pen */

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

/** A round horizontal chain, distinct from a sharp zigzag. @param {Bent | null} bent */
export const lyingWave = bent => bent?.kind === 'lie' && bent.wave

/** The ends and bends in a unit square, y down. @param {Bent} bent @returns {Point[]} */
function stations(bent, lands = false) {
  const { kind, first, bends } = bent
  const legs = bends + 1
  if (kind !== 'step') {
    return Array.from({ length: legs + 1 }, (_, i) => {
      const side = (i + first) % 2, along = i / legs
      // Open ends leave the wave near its midline, half a turn from the first and last extrema.
      if (lyingWave(bent) && bends === 3) {
        return i === 0 || i === legs ? [along, 0.5] : [(i - 0.5) / (bends + (lands ? 0.5 : 0)), side]
      }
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

/** The 3: a bar, a leg to the waist, and a bowl little wider than they are. @type {Point[]} */
const THREE_HEAD = [[0.07, 0], [0.84, 0], [0.34, 0.41], [0.55, 0.402]]
/** @type {Point[]} */
const THREE_BOWL = [[0.5, 0.404], [0.86, 0.39], [1, 0.52], [0.97, 0.68], [0.93, 0.92], [0.6, 1.02], [0, 0.95]]

/** The points of a row of joined cubics. @param {Point[]} bowl @returns {Point[]} */
function cubics(bowl) {
  /** @type {Point[]} */
  const out = [bowl[0]]
  for (let part = 0; part + 3 < bowl.length; part += 3) for (let k = 1; k <= 24; k++) {
    const t = k / 24, u = 1 - t, [a, b, c, d] = bowl.slice(part, part + 4)
    const at = (/** @type {0 | 1} */ i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]
    out.push([at(0), at(1)])
  }
  return out
}

const STEPS = 24
/** How far a leg of a wave has swung at `t`: flat where it meets another, on its way at an open end.
 *  @param {number} t @param {boolean} opens @param {boolean} ends */
const eased = (t, opens, ends) => opens && ends ? t : opens ? Math.sin(Math.PI * t / 2) : ends ? 1 - Math.cos(Math.PI * t / 2) : (1 - Math.cos(Math.PI * t)) / 2

/** A wave through its bends, a cosine between each two. @param {Point[]} points @param {boolean} lying @returns {Point[]} */
function waveLine(points, lying) {
  const swing = lying ? 1 : 0
  /** @type {Point[]} */
  const out = []
  for (let i = 0; i + 1 < points.length; i++) for (let k = 0; k < STEPS; k++) {
    const t = k / STEPS, turned = eased(t, !i, i + 2 === points.length)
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

/** Which stroke a leg running along `v` is, y down: 捺, 提 or 撇, or a bar or stem.
 *  @param {Point} v @returns {'H' | 'S' | 'T' | 'N' | 'P'} */
const legOf = v => Math.abs(v[0] * v[1]) < 0.05 ? (Math.abs(v[0]) > Math.abs(v[1]) ? 'H' : 'S') : v[1] < 0 ? 'T' : v[0] > 0 ? 'N' : 'P'

/** A value between `values` set at `at`, eased from each to the next. @param {number[]} at @param {number[]} values @param {number} t */
function profile(at, values, t) {
  let k = 0
  while (k < at.length - 2 && t > at[k + 1]) k++
  const u = Math.max(0, Math.min(1, (t - at[k]) / (at[k + 1] - at[k]))), eased = u * u * (3 - 2 * u)
  return values[k] + (values[k + 1] - values[k]) * eased
}

/** The width of each leg at its start, middle and end, in stems: as the pen presses falling strokes and
 *  lifts on rising ones, the first set down with a head and the last run out.
 *  @param {Point[]} points @param {Pen} pen @returns {number[][]} */
function pressed(points, pen) {
  const legs = points.slice(1).map((b, i) => {
    const kind = legOf(towards(points[i], b)), set = pen[kind]
    return { kind, set: typeof set === 'number' ? [set, set, set] : set.slice() }
  })
  for (let i = 0; i + 1 < legs.length; i++) {
    const meet = (legs[i].set[2] + legs[i + 1].set[0]) / 2
    if (typeof pen[legs[i].kind] !== 'number') legs[i].set[2] = legs[i + 1].set[0] = meet
  }
  const first = legs[0], last = legs[legs.length - 1]
  if (first.kind === 'N') first.set[0] = pen.head
  if (first.kind === 'T') first.set[0] = pen.N[2]
  if (last.kind === 'T' || last.kind === 'P') last.set[2] *= pen.tail
  return legs.map(leg => leg.set)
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

/** Where the edges of two legs meet, each given by two points, no farther than `most` from their joint `at`.
 *  @param {Point[]} s @param {Point[]} t @param {Point} at @param {number} most @returns {Point} */
function crossing([a, b], [c, d], at, most) {
  const k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
  if (Math.abs(k) < 1e-9) return b
  const u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k
  const x = a[0] + u * (b[0] - a[0]) - at[0], y = a[1] + u * (b[1] - a[1]) - at[1], pull = Math.min(1, most / (Math.hypot(x, y) || 1))
  return [at[0] + x * pull, at[1] + y * pull]
}

/** The outline of a round stroke along `line`, `widths` across at each point.
 *  @param {Point[]} line @param {number[]} widths @param {number} cap */
function round(line, widths, cap, horizontal = false) {
  const last = line.length - 1
  const at = line.map((p, i) => ({ p, v: towards(line[Math.max(i - 1, 0)], line[Math.min(i + 1, last)]), own: widths[i] }))
  const kept = at.filter((_, i) => i % 3 === 0 || i === last)
  // Keep the inner edge on its side of the turn when the pen is wider than the bend.
  const edge = (/** @type {number} */ sign) => kept.map(({ p, v, own }, j) => {
    const r = sign * own / 2, dx = -v[1] * r
    if (horizontal && dx && j > 0 && j < kept.length - 1) {
      const i = j * 3
      const turn = (dx > 0 ? Math.ceil(i / STEPS) : Math.floor(i / STEPS)) * STEPS
      if (turn > 0 && turn < last) {
        const gap = line[turn][0] - p[0]
        // Ease the offset from 40% to at most 70% of the gap, preserving the pen radius.
        if (dx * gap >= 0 && Math.abs(dx) > 0.4 * Math.abs(gap)) {
          const reach = gap ? gap * (0.7 - 0.3 * Math.exp((0.4 - dx / gap) / 0.3)) : 0
          return /** @type {Point} */ ([p[0] + reach, p[1] + sign * Math.sqrt(r * r - reach * reach)])
        }
      }
    }
    return beside(p, v, r)
  })
  const left = edge(1), right = edge(-1)
  const start = at[0], end = at[last]
  return closed([
    ['C', left],
    ['T', [left[left.length - 1], ...tip(end.p, end.v, end.own, cap), right[right.length - 1]]],
    ['C', [...right].reverse()],
    ['T', [right[0], ...tip(start.p, [-start.v[0], -start.v[1]], start.own, cap), left[0]]],
  ])
}

/** The outline of a sharp stroke through `points`, its corners no longer than `most` widths.
 *  @param {Point[]} points @param {number[][]} widths @param {number} cap @param {number} [most] */
function sharp(points, widths, cap, most = 2) {
  const legs = points.slice(1).map((b, i) => {
    const a = points[i], v = towards(a, b), [from, , to] = widths[i]
    return { v, a, b, from, to, left: [beside(a, v, from / 2), beside(b, v, to / 2)], right: [beside(a, v, -from / 2), beside(b, v, -to / 2)] }
  })
  const first = legs[0], end = legs[legs.length - 1]
  const side = (/** @type {'left' | 'right'} */ s) =>
    [first[s][0], ...legs.slice(1).map((leg, i) => crossing(legs[i][s], leg[s], leg.a, most * Math.max(legs[i].to, leg.from))), end[s][1]]
  const left = side('left'), right = side('right')
  return closed([
    ['L', left],
    ['T', [left[left.length - 1], ...tip(end.b, end.v, end.to, cap), right[right.length - 1]]],
    ['L', [...right].reverse()],
    ['T', [right[0], ...tip(first.a, [-first.v[0], -first.v[1]], first.from, cap), left[0]]],
  ])
}

/** The shoulder a brush leaves where the bar of the 3 turns. @param {Point} at @param {number} size */
function shoulder(at, size) {
  const point = (/** @type {number} */ x, /** @type {number} */ y) => /** @type {Point} */ ([at[0] + x * size, at[1] + y * size])
  return closed([['L', [point(-0.95, 0), point(0.1, 0.9), point(1.25, 0.1), point(0.35, -0.72), point(-0.95, 0)]]])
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
 *  @param {Bent} bent @param {string} style @param {number[]} box @param {number[]} width @param {number[]} [fall] @param {number[]} [upright] */
export function bentPart(bent, style, box, width, fall, upright = width) {
  const pen = /** @type {Record<string, Pen>} */ (table.styles)[style] ?? table.styles.sans
  const horizontal = lyingWave(bent)
  const contrast = horizontal && (style === 'serif' || style === 'woodblock')
  const edge = Math.min(width[0] * (horizontal ? 1 : Math.max(pen.N[1], 1)) / 2, (box[2] - box[0]) / 4, (box[3] - box[1]) * (horizontal ? 0.35 : 0.25))
  const x = (/** @type {number} */ v) => box[0] + edge + (box[2] - box[0] - 2 * edge) * v
  const y = (/** @type {number} */ v) => -(box[3] - edge) + (box[3] - box[1] - 2 * edge) * v
  const seat = (/** @type {Point[]} */ points) => points.map(p => /** @type {Point} */ ([x(p[0]), y(p[1])]))
  /** @param {number} w */
  const three = w => {
    const [bar, corner, leg, waist, from, right, bottom, foot] = pen.three.map(v => v * w), head = seat(THREE_HEAD.map((p, i) => i ? p : [p[0], pen.slope])), bowl = seat(cubics(THREE_BOWL))
    const across = alongLine(bowl).map(t => profile([0, 0.42, 0.72, 1], [from, right, bottom, foot], t))
    const body = [sharp(head, [[bar, bar, corner], [leg, leg, waist], [from, from, from]], pen.cap, pen.shoulder ? 0.75 : 2), round(bowl, across, pen.cap)]
    return pen.shoulder ? [...body, shoulder(head[1], w * pen.shoulder * 0.95)] : body
  }
  const ends = seat(stations(bent, Boolean(fall)))
  if (fall) {
    // A short bar can end before the last bend. Share the shorter run
    // among the legs, so the tip never doubles back over the bend.
    const first = ends[0][0], last = ends[ends.length - 1][0]
    if (fall[0] < last && first < last) {
      for (const p of ends) p[0] = first + (p[0] - first) * (fall[0] - first) / (last - first)
    }
    ends[ends.length - 1] = [fall[0], -fall[1]]
  }
  const limit = Math.min(0.7 * (box[3] - box[1]), (box[2] - box[0] - 2 * edge) / (bent.bends + 1))
  /** @param {number} w @param {number} stem */
  const row = (w, stem) => {
    // Interpolate the face's pressure profile between 一 and 丨 at each master.
    const legs = pressed(ends, pen).map(leg => leg.map(v => {
      if (!horizontal) return v * w
      if (!contrast) return (1 + 0.25 * (v - 1)) * w
      const pressure = Math.min(1, Math.max(0, (v - pen.H) / (1 - pen.H)))
      return Math.min(w + pressure * (stem - w), limit)
    }))
    // The short open legs have only half a turn to change pressure.
    if (contrast && bent.bends === 3) {
      const last = legs[legs.length - 1]
      legs[0][0] = last[2] = w
      legs[0][1] = (w + legs[0][2]) / 2
      last[1] = (w + last[0]) / 2
    }
    if (!bent.wave) return [sharp(ends, legs, pen.cap)]
    // Give each master room for its own turns. A landing may reach below the band.
    const centers = horizontal ? ends.map(([x, y], i) => {
      if (fall && i === legs.length) return ends[i]
      const radius = (legs[i]?.[0] ?? legs[i - 1][2]) / 2
      return /** @type {Point} */ ([x, Math.max(radius - box[3], Math.min(-box[1] - radius, y))])
    }) : ends
    const line = waveLine(centers, bent.kind === 'lie')
    return [round(line, line.map((_, i) => profile([0, 0.55, 1], legs[Math.min(Math.floor(i / STEPS), legs.length - 1)], i === line.length - 1 ? 1 : i % STEPS / STEPS)), pen.cap, horizontal)]
  }
  const [light, heavy] = width.map((own, i) => bent.kind === 'three' ? three(own * pen.weight)
    : row(horizontal ? Math.min(own, limit) : own * pen.weight, upright[i]))
  const flat = (/** @type {Point[]} */ points) => Float64Array.from(points.flatMap(p => [p[0], -p[1]]))
  // A landing stroke and the bar below it must add ink under nonzero fill.
  return wound(makePart(light.map((run, i) => ({ ops: run.ops, light: flat(run.points), heavy: flat(heavy[i].points), width: null }))))
}

/** How far along a line each point lies, from 0 to 1. @param {Point[]} line */
function alongLine(line) {
  let far = 0
  const out = line.map((p, i) => far += i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0)
  return out.map(v => v / far)
}

/** Whether a lying stroke's last leg falls. @param {Bent} bent */
export const endsLow = bent => bent.kind === 'lie' && (bent.bends + 1 + bent.first) % 2 === 1

/** The room a bent stroke takes of `region`: it runs the region's length, and swings no wider than a
 *  written one does. @param {Bent} bent @param {number[]} region */
export function bentRoom(bent, region) {
  const w = region[2] - region[0], h = region[3] - region[1]
  let swing = bent.bends === 1 ? 0.45 : Math.min(0.4, 0.26 + 0.025 * bent.bends)
  // R+1E38 starts falling. The opposite three bends form two crests, and 平 has four bends.
  if (lyingWave(bent) && bent.bends === 3) swing = bent.first ? 0.24 : 1 / 6
  if (lyingWave(bent) && bent.bends === 4 && !bent.first) swing = 0.26
  const wide = bent.kind === 'up' ? Math.min(w, h * swing) : bent.kind === 'three' ? Math.min(w, h * 0.7) : w
  const high = bent.kind === 'lie' ? Math.min(h, w * swing) : h
  const cx = (region[0] + region[2]) / 2, cy = (region[1] + region[3]) / 2
  return [cx - wide / 2, cy - high / 2, cx + wide / 2, cy + high / 2]
}

/** Where a part held by the 3 stands: in its upper bowl, clear of the legs. @param {number[]} region */
export function bentSeat(region) {
  const [x0, y0, x1, y1] = bentRoom(/** @type {Bent} */ (bentStroke(THREE)), region), w = x1 - x0, h = y1 - y0
  return [x0 + 0.12 * w, y1 - 0.32 * h, x0 + 0.36 * w, y1 - 0.14 * h]
}

/** A bent stroke as a component. @param {any} composer @param {string} key @param {number[]} region
 *  @param {string} [written] */
export function bentStrokeParts(composer, key, region, written = key) {
  const bent = bentStroke(key)
  // An excluded stroke draws nothing, under the spelling written or the one it is read as.
  const strokes = [...written.slice(2, -1), ...key.slice(2, -1), ...(parseChain(key)?.strokes ?? []).map(s => s.char)]
  if (!bent || composer.excluded(key) || strokes.some(char => composer.excluded(char))) return null
  // In a stack the 3 stands clear of the bar over or under it.
  const clear = bent.kind === 'three' && region[3] - region[1] < 0.85 * (region[2] - region[0]) ? Math.min(0.45 * composer.stem0[0][0], 0.12 * (region[3] - region[1])) : 0
  const part = bentPart(bent, composer.fontStyle, bentRoom(bent, [region[0], region[1] + clear, region[2], region[3] - clear]), composer.stem0[lyingWave(bent) ? 1 : 0], undefined, composer.stem0[0])
  return [placed(part, part.box, part.box, partInk(part), `chain ${written}, pen`)]
}

/** The 3, where its cell is no narrower than one is written: in the narrow left of 𭥟 it keeps the
 *  recorded drawing that mirrors the right. @param {any} composer @param {string} key
 *  @param {number[]} region @param {string} [written] */
export const bentThreeParts = (composer, key, region, written = key) =>
  key === THREE && region[2] - region[0] >= 0.42 * (region[3] - region[1]) ? bentStrokeParts(composer, key, region, written) : null
