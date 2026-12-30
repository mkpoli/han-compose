// @ts-check
// What ㇯ takes out of a glyph, as outlines. A stroke is looked for by the names the glyph's record
// lists, then by its shape among the glyph's own contours, then in the ink itself where strokes are
// drawn as one contour; what is found is cut out of the outline, in both weight masters.
import clipper from 'clipper-lib'
import { contours as isolines } from 'd3-contour'
import { derived, fill, rings, windingOf } from './geometry.js'

/** @typedef {{ X: number, Y: number }[][]} Paths */
/** @typedef {{ contours: any[], box: number[], reverse?: boolean }} Part */
/** What goes: whole contours (`at`), or a place in the ink (`gone`).
 *  @typedef {{ took: string, how: 'exact' | 'similar' | 'cut', at?: number, gone?: Paths }} Found */

const SCALE = 100, STEPS = 10

/** Names of one stroke: the character written for it, and the stroke's own. @type {Record<string, string[]>} */
const SAME = {
  一: ['一', '㇐'], '㇐': ['㇐', '一'], 丨: ['丨', '㇑'], '㇑': ['㇑', '丨'], 丿: ['丿', '㇒'], '㇒': ['㇒', '丿'],
  丶: ['丶', '㇔'], '㇔': ['㇔', '丶'], 乀: ['㇏'], '㇏': ['㇏'], '㇂': ['㇂'], 亅: ['㇚', '亅'], '㇚': ['㇚', '亅'],
  '㇀': ['㇀'],
}
/** Strokes written for one another, nearest first: a last stroke ㇏ or ㇂ for 乀 (又, 民), a hooked stem for
 *  a plain one, a rising bar for a level one. @type {Record<string, string[]>} */
const NEAR = {
  乀: ['㇂', '㇟'], '㇏': ['㇂', '㇔'], '㇂': ['㇏', '㇟'], 亅: ['丨', '㇑'], '㇚': ['丨', '㇑'], 丨: ['㇚', '亅'], '㇑': ['㇚', '亅'],
  '㇀': ['㇔', '丶'], 一: ['㇀'], '㇐': ['㇀'], 丿: ['㇓', '㇀'], '㇒': ['㇓', '㇀'],
}
/** A dot as the strokes of a component may be named: the right leg of 八 is written 丶 or ㇏ (眞), and
 *  KanjiVG names the dot of 亠 and 宀 a stem (文). @type {[string, string[]][]} */
const DOTS = [['亠', ['㇑', '丨']], ['宀', ['㇑', '丨']], ['八', ['㇏']]]
/** The strokes of a part no record names as a whole, last written first. @type {Record<string, string[]>} */
const STROKES = {
  二: ['一', '一'], '𠄠': ['一', '一'], 三: ['一', '一', '一'], 小: ['丶', '丿', '亅'], 八: ['乀', '丿'],
  丁: ['亅', '一'], '⺊': ['一', '丨'], 卜: ['丶', '丨'], 十: ['丨', '一'], 冫: ['㇀', '丶'], 乂: ['乀', '丿'], 厂: ['丿', '一'], '𫠠': ['㇂', '一'],
}

/** Whether two names are of one stroke (一 and ㇐). @param {string} a @param {string} b */
export const sameStroke = (a, b) => a === b || Boolean(SAME[a]?.includes(b))

/** The strokes a part is written with, last first, or null for one that is not a few plain strokes.
 *  @param {any} part A leaf, or a description as nested arrays. @returns {string[] | null} */
export function strokesOf(part) {
  if (typeof part === 'string') return part in SAME ? [part] : STROKES[part] ?? null
  if (!Array.isArray(part)) return null
  if (part[0] === '㇯') {
    // What is left of a few strokes is the others (㇯二一 is 一).
    const left = strokesOf(part[1])?.slice(), gone = strokesOf(part[2])
    const like = (/** @type {string} */ stroke) => left?.findIndex(at => sameStroke(stroke, at)) ?? -1
    if (!left || !gone || !gone.every(stroke => like(stroke) >= 0 && left.splice(like(stroke), 1))) return null
    return left.length ? left : null
  }
  // Mirrored or turned, a stroke is another one.
  if (part.length === 2) return null
  const each = part.slice(1).map(strokesOf)
  return each.every(Boolean) ? /** @type {string[][]} */ (each).reverse().flat() : null
}

/** @param {any[]} contours @returns {Paths} */
const pathsOf = contours => rings(contours, contours.map(c => c.light), STEPS).map(ring => {
  const out = []
  for (let i = 0; i < ring.length; i += 2) out.push({ X: Math.round(ring[i] * SCALE), Y: Math.round(ring[i + 1] * SCALE) })
  return out
})

/** @param {Paths} subject @param {Paths} other @param {any} operation @returns {Paths} */
function combined(subject, other, operation) {
  const engine = new clipper.Clipper()
  engine.AddPaths(subject, clipper.PolyType.ptSubject, true)
  if (other.length) engine.AddPaths(other, clipper.PolyType.ptClip, true)
  /** @type {Paths} */
  const out = []
  engine.Execute(operation, out, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  return out
}
const { ctDifference, ctIntersection, ctUnion } = clipper.ClipType
/** Outlines pushed out by `by` units, or in where it is negative. @param {Paths} paths @param {number} by @returns {Paths} */
function grown(paths, by) {
  const offset = new clipper.ClipperOffset(2, 25)
  offset.AddPaths(paths, clipper.JoinType.jtMiter, clipper.EndType.etClosedPolygon)
  /** @type {Paths} */
  const out = []
  offset.Execute(out, by * SCALE)
  return out
}
/** @param {Paths} paths */
const areaOf = paths => Math.abs(paths.reduce((sum, path) => sum + clipper.Clipper.Area(path), 0)) / SCALE ** 2

/** The ink of `whole` that `kept` no longer holds. @param {any[]} whole @param {any[]} kept @returns {Paths} */
export const lost = (whole, kept) => grown(grown(combined(pathsOf(whole), pathsOf(kept), ctDifference), -1), 1)

/**
 * `glyph` without the ink of `gone`: contours it does not reach stay as they are, and those it does
 * are cut, each new point moving toward the heavy master as the outline beside it does. What is left
 * thinner than a stroke (`thin` units) beside the cut goes with it.
 * @template {Part} P
 * @param {P} glyph @param {Paths} gone @param {number} thin @param {boolean} [bare] Whether a glyph with nothing left is given as one without contours.
 * @returns {P | null} Null where nothing is left, or nothing goes.
 */
export function carve(glyph, gone, thin, bare = false) {
  const paths = glyph.contours.map(contour => pathsOf([contour])), boxes = paths.map(boxOf), touched = new Set()
  const sign = windingOf(glyph.contours.map(c => c.light)), turn = paths.map(path => Math.sign(clipper.Clipper.Area(path[0] ?? [])))
  const holds = (/** @type {number[]} */ p, /** @type {number[]} */ q) => p[0] <= q[0] && p[1] <= q[1] && p[2] >= q[2] && p[3] >= q[3]
  const size = (/** @type {number[]} */ box) => (box[2] - box[0]) * (box[3] - box[1])
  // A counter goes with the closest outline around it, and is no ink: 囗 holds 古 without touching it.
  const groups = new Map(paths.flatMap((_, k) => turn[k] === sign ? [[k, [k]]] : []))
  paths.forEach((_, k) => {
    if (turn[k] === sign) return
    const around = [...groups.keys()].filter(o => holds(boxes[o], boxes[k])).sort((a, b) => size(boxes[a]) - size(boxes[b]))[0]
    if (around !== undefined) groups.get(around)?.push(k)
  })
  const reached = boxOf(gone)
  for (const [k, members] of groups) {
    const own = boxes[k]
    if (own[0] < reached[2] && own[2] > reached[0] && own[1] < reached[3] && own[3] > reached[1]
      && areaOf(combined(members.flatMap(m => paths[m]), gone, ctIntersection)) > 4) for (const m of members) touched.add(m)
  }
  if (!touched.size) return null
  const cut = glyph.contours.filter((_, k) => touched.has(k)), stays = glyph.contours.filter((_, k) => !touched.has(k))
  let left = combined(cut.flatMap(contour => pathsOf([contour])), gone, ctDifference)
  const open = grown(grown(left, -thin / 2), thin / 2 + 0.5)
  const slivers = combined(combined(left, open, ctDifference), grown(gone, thin * 1.5), ctIntersection)
  left = combined(left, grown(slivers, 0.3), ctDifference)
  left = clipper.Clipper.CleanPolygons(left, 0.3 * SCALE).filter(path => path.length > 2 && Math.abs(clipper.Clipper.Area(path)) / SCALE ** 2 > thin * thin / 2)
  // The foot of a hook or the tip of a dot is cut off with its stroke: a crumb that touched what went goes too.
  const reach = grown(gone, thin / 4), outer = Math.sign(windingOfPaths(left)), holes = left.filter(path => Math.sign(clipper.Clipper.Area(path)) !== outer)
  left = left.filter(path => holes.includes(path) || areaOf([path]) > thin * thin * 12 || holes.some(hole => holds(boxOf([path]), boxOf([hole])))
    || !areaOf(combined([path], reach, ctIntersection)))
  // So does the patch where two strokes that went crossed: what went lies nearly all round it.
  const around = grown(gone, thin / 4)
  left = left.filter(path => {
    if (holes.includes(path) || areaOf([path]) > thin * thin * 60 || holes.some(hole => holds(boxOf([path]), boxOf([hole])))) return true
    const ring = combined(grown(outer < 0 ? [[...path].reverse()] : [path], thin / 2), outer < 0 ? [[...path].reverse()] : [path], ctDifference)
    return areaOf(combined(ring, around, ctIntersection)) < areaOf(ring) * 0.6
  })
  const moved = displacement(cut)
  const made = left.map(path => {
    const flat = (sign < 0 ? [...path].reverse() : path).flatMap(p => [p.X / SCALE, p.Y / SCALE])
    const light = Float64Array.from(flat), heavy = Float64Array.from(flat)
    for (let i = 0; i < flat.length; i += 2) { const [dx, dy] = moved(flat[i], flat[i + 1]); heavy[i] += dx; heavy[i + 1] += dy }
    return { ...cut[0], ops: [['M', 1], ...Array.from({ length: path.length - 1 }, () => ['L', 1])], light, heavy }
  })
  if (!made.length && !stays.length && !bare) return null
  return /** @type {P} */ (derived(glyph, [...stays, ...made], glyph.box))
}

/** The signed area of the largest path, whose sign is that of every outline round ink. @param {Paths} paths */
const windingOfPaths = paths => paths.map(path => clipper.Clipper.Area(path)).reduce((most, area) => Math.abs(area) > Math.abs(most) ? area : most, 0)

/** How far the outline nearest a point moves toward the heavy master. @param {any[]} contours */
function displacement(contours) {
  const light = rings(contours, contours.map(c => c.light), STEPS), heavy = rings(contours, contours.map(c => c.heavy), STEPS)
  return (/** @type {number} */ x, /** @type {number} */ y) => {
    let best = Infinity, move = [0, 0]
    light.forEach((ring, r) => {
      const other = heavy[r], n = ring.length
      if (other?.length !== n) return
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n, ex = ring[j] - ring[i], ey = ring[j + 1] - ring[i + 1], long = ex * ex + ey * ey
        const t = long ? Math.max(0, Math.min(1, ((x - ring[i]) * ex + (y - ring[i + 1]) * ey) / long)) : 0
        const away = (ring[i] + t * ex - x) ** 2 + (ring[i + 1] + t * ey - y) ** 2
        if (away >= best) continue
        best = away
        move = [0, 1].map(axis => (other[i + axis] - ring[i + axis]) * (1 - t) + (other[j + axis] - ring[j + axis]) * t)
      }
    })
    return move
  }
}

/** @param {Paths} paths */
function boxOf(paths) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const path of paths) for (const { X, Y } of path) {
    box[0] = Math.min(box[0], X / SCALE); box[1] = Math.min(box[1], Y / SCALE)
    box[2] = Math.max(box[2], X / SCALE); box[3] = Math.max(box[3], Y / SCALE)
  }
  return box
}

/** What a glyph's record (`G`) takes out for a name: contours by index (`ls`), or the glyph as cut
 *  before (`lo`). @param {any} record @param {number} count How many contours the glyph has. @param {(cut: any) => any[]} outlines */
export function listing(record, count, outlines) {
  const { ls = {}, lo = {} } = record ?? {}
  const every = Array.from({ length: count }, (_, k) => k)
  /** @param {string} name @returns {{ name: string, touches: number[], cut: any[] | null } | null} */
  const at = name => {
    if (ls[name]) return { name, touches: ls[name], cut: null }
    const key = typeof lo[name] === 'string' ? lo[name] : name, cut = lo[key]
    if (!cut || typeof cut !== 'object') return null
    // A stroke drawn in contours of its own leaves nothing of them, and goes as whole contours.
    const rest = Array.isArray(cut.p) ? outlines(cut) : []
    return { name: key, touches: every.filter(k => !cut.u?.includes(k)), cut: rest.length ? rest : null }
  }
  /** Every place a name stands in, in writing order. @param {string} name */
  const all = name => {
    const one = at(name)
    if (one) return [one]
    const out = []
    for (let k = 1; k <= 24; k++) { const held = at(`${name}@${k}`); if (held) out.push(held) }
    // One listed of several: the others could not be cut. The second or later is still the last known.
    return out.length > 1 || (out.length && !lo[`${name}@1`]) ? out : []
  }
  /** The middle of what goes with an entry. @param {{ touches: number[], cut: any[] | null }} entry @param {any[]} contours */
  const middle = (entry, contours) => {
    const whole = entry.touches.map(k => contours[k]), gone = entry.cut ? lost(whole, entry.cut) : []
    // A stroke thinner than the cut's own error leaves no outline: its contours tell where it is.
    const box = boxOf(gone.length ? gone : pathsOf(whole))
    return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
  }
  return { at, all, middle }
}

/**
 * The strokes `wanted` (last first) as a glyph's record names them, each a different one: the one of
 * that name, else the last of several, else a near one. Null where one of them is not named.
 * Of several strokes, the later ones are those nearest the one found first: a part stands together.
 * @param {ReturnType<typeof listing>} names @param {string[]} wanted @param {any[]} contours The glyph's.
 * @param {{ allowed?: (touches: number[]) => boolean, first?: boolean, index?: number }} [options] `first` takes the first of several, `index` the one so numbered or none.
 */
export function namedStrokes(names, wanted, contours, { allowed = () => true, first = false, index = 0 } = {}) {
  const used = new Set(), out = []
  /** One stroke has several names: it is known by its contours, or by the entry that holds its cut. */
  const idOf = (/** @type {{ name: string, touches: number[], cut: any[] | null }} */ at) => at.cut ? at.name : at.touches.join()
  /** @type {number[] | null} */
  let near = null
  /** @template {{ touches: number[], cut: any[] | null }} T @param {T[]} found @returns {T} */
  const chosen = found => {
    if (index) return found[index - 1]
    if (found.length < 2 || !near) return first ? found[0] : found[found.length - 1]
    const [x, y] = near, away = found.map(at => { const [a, b] = names.middle(at, contours); return Math.hypot(a - x, b - y) })
    return found[away.indexOf(Math.min(...away))]
  }
  for (const stroke of wanted) {
    const free = (/** @type {string} */ name) => names.all(name).filter(at => allowed(at.touches) && !used.has(idOf(at)))
    const pick = (/** @type {string[]} */ list, /** @type {boolean} */ like) => {
      for (const name of list) {
        const found = free(name)
        if (index && found.length < index) continue
        if (found.length) return { ...chosen(found), stroke: name, how: like || names.all(name).length > 1 ? 'similar' : 'exact', near: like }
      }
      return null
    }
    let found = pick(SAME[stroke] ?? [stroke], false)
    if (!found && index) return null
    if (!found && (stroke === '丶' || stroke === '㇔')) for (const [holder, list] of DOTS) {
      const inside = names.at(holder)?.touches
      const leg = inside && list.flatMap(name => names.all(name).filter(at => allowed(at.touches) && !used.has(idOf(at)) && at.touches.every(k => inside.includes(k))).map(at => ({ ...at, stroke: name, how: 'similar', near: true })))[0]
      if (leg) { found = leg; break }
    }
    found ??= pick(NEAR[stroke] ?? [], true)
    // The second dot of 舟 is named a stem, and stands by the first.
    if (!found && near && (stroke === '丶' || stroke === '㇔')) found = pick(['㇑', '㇏'], true)
    if (!found) return null
    near ??= wanted.length > 1 ? names.middle(found, contours) : null
    used.add(idOf(found))
    out.push(found)
  }
  return out
}

/** A contour's direction in degrees (0 level, 90 upright, over 0 rising to the right), length and
 *  thickness, from its ink's second moments. @param {number[]} ring */
function axisOf(ring) {
  let area = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n, x0 = ring[i], y0 = ring[i + 1], x1 = ring[j], y1 = ring[j + 1], c = x0 * y1 - x1 * y0
    area += c / 2; sx += (x0 + x1) * c / 6; sy += (y0 + y1) * c / 6
    xx += (x0 * x0 + x0 * x1 + x1 * x1) * c / 12; yy += (y0 * y0 + y0 * y1 + y1 * y1) * c / 12
    xy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c / 24
  }
  const cx = sx / area, cy = sy / area, a = xx / area - cx * cx, b = xy / area - cx * cy, d = yy / area - cy * cy
  const root = Math.hypot((a - d) / 2, b), wide = Math.sqrt(12 * Math.max((a + d) / 2 + root, 1e-6)), narrow = Math.sqrt(12 * Math.max((a + d) / 2 - root, 1e-6))
  let round = 0
  for (let i = 0, n = ring.length; i < n; i += 2) round += Math.hypot(ring[(i + 2) % n] - ring[i], ring[(i + 3) % n] - ring[i + 1])
  return { round, angle: Math.atan2(2 * b, a - d) * 90 / Math.PI, long: wide, thick: narrow, area: Math.abs(area), cx, cy }
}

/** Whether a mark of this direction and size is drawn as the stroke is, `em` the glyph's larger side. */
const SHAPES = /** @type {Record<string, (at: { angle: number, long: number, thick: number }, em: number) => boolean>} */ ({
  一: ({ angle, long, thick }, em) => Math.abs(angle) < 14 && long > 2.6 * thick && long > em * 0.14,
  丨: ({ angle, long, thick }, em) => Math.abs(angle) > 76 && long > 2.2 * thick && long > em * 0.14,
  丿: ({ angle, long, thick }, em) => angle > 14 && angle < 84 && long > 1.7 * thick && long > em * 0.1,
  乀: ({ angle, long, thick }, em) => angle < -14 && angle > -80 && long > 2 * thick && long > em * 0.2,
  丶: ({ angle, long, thick }, em) => long < em * 0.34 && long < 4.5 * thick && angle < -8 && angle > -76,
})
/** @type {Record<string, string>} */
const CLASS = { '㇂': '乀', '㇀': '丿', 一: '一', '㇐': '一', 丨: '丨', '㇑': '丨', 亅: '丨', '㇚': '丨', 丿: '丿', '㇒': '丿', 乀: '乀', '㇏': '乀', 丶: '丶', '㇔': '丶' }
/** Of several alike, the one to take: the lowest, which is written last, or the highest where the `first` is asked for;
 *  a stem only among the longest. @template {{ cy: number, long: number }} T @param {string} kind @param {T[]} alike @param {boolean} [first] */
const lastOf = (kind, alike, first = false) => {
  const most = Math.max(...alike.map(at => at.long)), left = kind === '丨' ? alike.filter(at => at.long > most * 0.8) : alike
  return left.reduce((best, at) => (first ? at.cy > best.cy : at.cy < best.cy) ? at : best)
}

/** The strokes `wanted` among the contours a glyph draws apart, by their shape. Null where one is not there.
 *  @param {Part} glyph @param {string[]} wanted @param {boolean} [first] @returns {Found[] | null} */
export function shapedStrokes(glyph, wanted, first = false) {
  const em = Math.max(glyph.box[2] - glyph.box[0], glyph.box[3] - glyph.box[1])
  const flat = glyph.contours.map(contour => rings([contour], [contour.light], STEPS)[0] ?? [])
  const sign = windingOf(glyph.contours.map(c => c.light))
  const free = glyph.contours.flatMap((contour, k) => windingOf([contour.light]) === sign && flat[k].length >= 6 ? [{ k, ...axisOf(flat[k]) }] : [])
  if (free.length < 2) return null
  // An outline round a counter is no single stroke.
  const holes = glyph.contours.flatMap((contour, k) => windingOf([contour.light]) === sign || flat[k].length < 6 ? [] : [axisOf(flat[k])])
  const boxes = flat.map(ring => {
    const xs = /** @type {number[]} */ ([]), ys = /** @type {number[]} */ ([])
    for (let i = 0; i < ring.length; i += 2) { xs.push(ring[i]); ys.push(ring[i + 1]) }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  })
  const frames = (/** @type {number} */ k) => holes.some(({ cx, cy }) => cx > boxes[k][0] && cx < boxes[k][2] && cy > boxes[k][1] && cy < boxes[k][3])
  /** Whether a contour is an upright that ends in a hook to the left, as 亅 does. @param {typeof free[number]} at */
  const hooked = at => {
    const ring = flat[at.k], [x, y, right, top] = boxes[at.k], w = right - x, h = top - y
    if (h < em * 0.14 || w < h * 0.2 || w > h * 1.3 || frames(at.k)) return false
    // Its upper half is the stem alone, which stands over the right of the hook; ㇒ leaves the right as it falls.
    const upper = ring.filter((/** @type {number} */ _, /** @type {number} */ i) => i % 2 === 0 && ring[i + 1] > y + h * 0.5), low = ring.filter((/** @type {number} */ _, /** @type {number} */ i) => i % 2 === 0 && ring[i + 1] < y + h * 0.4)
    return upper.length > 1 && low.length > 1 && Math.min(...low) < x + w * 0.1 && Math.max(...low) > right - w * 0.2 && Math.max(...upper) - Math.min(...upper) < w * 0.75 && Math.min(...upper) > x + w * 0.2
  }
  const used = new Set(), out = []
  for (const stroke of wanted) {
    const kind = CLASS[stroke], hooks = stroke === '亅' || stroke === '㇚' ? free.filter(at => !used.has(at.k) && hooked(at)) : []
    const fits = hooks.length ? hooks : free.filter(at => !used.has(at.k) && SHAPES[kind]?.(at, em)
      // A bent or branching outline measures like a stroke; one stroke fills its box and has no longer an edge.
      && at.area > at.long * at.thick * 0.6 && at.round < 2.5 * (at.long + at.thick) && !frames(at.k))
    // The dot of 亠 stands upright in some faces, over everything else.
    const top = kind === '丶' && !fits.length ? free.reduce((best, at) => at.cy > best.cy ? at : best) : null
    if (top && !used.has(top.k) && Math.abs(top.angle) > 60 && top.long < em * 0.25 && !frames(top.k)) fits.push(top)
    if (!fits.length) return null
    const at = lastOf(kind, fits, first)
    used.add(at.k)
    out.push({ took: stroke, how: /** @type {const} */ ('similar'), at: at.k })
  }
  return out
}

const GRID = 256
/** Directions a stroke's ink may run in, in degrees. @type {Record<string, [number, number]>} */
const RUNS = { 一: [-10, 16], 丨: [80, 100], 丿: [28, 78], 乀: [102, 160], 丶: [100, 165] }

/**
 * The strokes `wanted` in ink drawn as one contour. The ink that a line of a few stem widths fits in, in
 * the directions the stroke runs, is that stroke; where it crosses strokes that run otherwise, the
 * crossing stays with them. `stem` is the width of a stroke.
 * @param {Part} glyph @param {string[]} wanted @param {number} stem @param {boolean} [first] @returns {Found[] | null}
 */
export function inkStrokes(glyph, wanted, stem, first = false) {
  return inkRuns(glyph, wanted, stem, first, false) ?? inkRuns(glyph, wanted, stem, first, true)
}

/** `inkStrokes`; `loose` also takes a stroke most of whose edge joins others, a bar that slants (久 in Kaisho),
 *  and the short stem over everything else for a dot (髙).
 *  @param {Part} glyph @param {string[]} wanted @param {number} stem @param {boolean} first @param {boolean} loose @returns {Found[] | null} */
function inkRuns(glyph, wanted, stem, first, loose) {
  const [x0, y0, x1, y1] = glyph.box, side = Math.max(x1 - x0, y1 - y0) * 1.06
  const frame = [(x0 + x1 - side) / 2, (y0 + y1 - side) / 2, (x0 + x1 + side) / 2, (y0 + y1 + side) / 2]
  const unit = side / GRID, ink = fill(rings(glyph.contours, glyph.contours.map(c => c.light), STEPS), GRID, frame)
  /** @param {string} kind */
  const runs = kind => {
    const out = new Uint8Array(GRID * GRID), [from, high] = RUNS[kind], to = loose && kind === '一' ? 30 : high
    const long = Math.round((kind === '丶' ? 1.5 : 2.5) * Math.max(stem, side * 0.05) / unit)
    for (let angle = from; angle <= to; angle += 6) {
      const dx = Math.cos(angle * Math.PI / 180), dy = -Math.sin(angle * Math.PI / 180)
      const line = Array.from({ length: long }, (_, i) => [Math.round((i - long / 2) * dx), Math.round((i - long / 2) * dy)])
      for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
        if (!ink[y * GRID + x]) continue
        if (line.every(([a, b]) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < GRID && v < GRID && ink[v * GRID + u] })) for (const [a, b] of line) out[(y + b) * GRID + x + a] = 1
      }
    }
    return out
  }
  /** @type {Record<string, Uint8Array>} */
  const lines = {}
  const lineOf = (/** @type {string} */ kind) => lines[kind] ??= runs(kind)
  /** The strokes that run as `kind`: a slanting line also fits across a crossing of bar and stem, where no
   *  stroke slants, so each stroke needs ink that no other direction fits. A wide stem fits slanting lines
   *  all over, and is known by its length. @param {string} kind */
  const strokesRunning = kind => {
    const mine = lineOf(kind), rest = ['一', '丨', '丿', '乀'].filter(k => k !== kind).map(lineOf), out = new Uint8Array(GRID * GRID)
    const runsOn = (/** @type {number[]} */ cells) => {
      if (kind !== '一' && kind !== '丨') return false
      const at = cells.map(i => kind === '一' ? i % GRID : (i / GRID) | 0)
      return (at.reduce((a, b) => Math.max(a, b)) - at.reduce((a, b) => Math.min(a, b))) * unit > 4 * Math.max(stem, side * 0.05)
    }
    for (const cells of islands(mine)) if (runsOn(cells) || cells.filter(i => !rest.some(other => other[i])).length * unit * unit > stem * stem * 0.8) for (const i of cells) out[i] = 1
    return out
  }
  const outline = pathsOf(glyph.contours)
  /** The ink of a dot that stands on another stroke, ending in the straight line between where that one's edge is
   *  bare on either side: a cell of the grid is too coarse for an edge. @param {Paths} gone @param {number[]} cells @returns {Paths} */
  const level = (gone, cells) => {
    const wide = Math.round(stem / unit), foot = cells.reduce((low, i) => Math.max(low, (i / GRID) | 0), 0)
    const across = cells.filter(i => ((i / GRID) | 0) > foot - 3).map(i => i % GRID)
    const ends = [Math.min(...across) - 4, Math.max(...across) + 4].map(x => {
      if (x < 0 || x >= GRID) return null
      let y = foot + 1
      while (y <= foot + wide && !ink[y * GRID + x]) y++
      while (y > foot - wide && ink[(y - 1) * GRID + x]) y--
      if (Math.abs(y - foot) >= wide) return null
      const X = (frame[0] + (x + 0.5) * unit) * SCALE, Y = (frame[3] - y * unit) * SCALE, near = /** @type {number[]} */ ([])
      for (const path of outline) path.forEach((a, k) => {
        const b = path[(k + 1) % path.length]
        if ((a.X <= X) !== (b.X <= X)) near.push(a.Y + (b.Y - a.Y) * (X - a.X) / (b.X - a.X))
      })
      const edge = near.sort((a, b) => Math.abs(a - Y) - Math.abs(b - Y))[0]
      return edge !== undefined && Math.abs(edge - Y) < 2 * unit * SCALE ? { X, Y: edge } : null
    })
    const [a, b] = ends
    if (!a || !b || Math.abs(a.Y - b.Y) > (b.X - a.X) * 0.6) return gone
    const band = (/** @type {number} */ from, /** @type {number} */ to) => [/** @type {[{ X: number, Y: number }, number][]} */ ([[a, from], [b, from], [b, to], [a, to]]).map(([at, by]) => ({ X: Math.round(at.X), Y: Math.round(at.Y + by * SCALE) }))]
    return combined(combined(gone, band(-2 * stem, 0), ctDifference), band(0, stem * 0.5), ctUnion)
  }
  const taken = new Uint8Array(GRID * GRID), out = []
  /** @type {{ cx: number, cy: number } | null} */
  let seat = null
  for (const stroke of wanted) {
    const kind = CLASS[stroke], own = lineOf(kind), rest = ['一', '丨', '丿', '乀'].filter(k => k !== kind && !(kind === '丶' && k === '乀'))
    const others = rest.map(kind === '丿' || kind === '乀' ? lineOf : strokesRunning)
    const apart = (/** @type {Uint8Array[]} */ lines) => own.map((v, i) => v && !taken[i] && !lines.some(other => other[i]) ? 1 : 0)
    let alone = apart(kind === '丶' ? rest.map(lineOf) : others)
    const piecesIn = (/** @type {Uint8Array} */ mask) => islands(mask).map(cells => {
      let cx = 0, cy = 0, lo = [GRID, GRID], hi = [0, 0]
      for (const i of cells) { const x = i % GRID, y = (i / GRID) | 0; cx += x; cy += y; lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)] }
      // How much of its edge runs into other ink: a corner or a join does, a stroke stands clear.
      const mine = new Set(cells)
      let bare = 0, held = 0, foot = 0
      for (const i of cells) for (const next of [i - 1, i + 1, i - GRID, i + GRID]) if (!mine.has(next)) {
        if (!ink[next]) { bare++; continue }
        held++
        if (kind === '丶' && !lineOf('一')[next] && next % GRID > (lo[0] + hi[0] * 2) / 3) foot++
      }
      return { cells, cx: cx / cells.length, cy: -cy / cells.length, long: Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) * unit, held: held / (held + bare), hook: held > 0 && foot > held * 0.5 }
    })
    const marksIn = (/** @type {Uint8Array} */ mask, most = loose ? 0.7 : kind === '丶' ? 0.3 : 0.45, hooks = false) => piecesIn(mask).filter(mark => mark.cells.length * unit * unit > stem * stem * 0.6 && mark.held < most && (kind !== '丶' || mark.long < side * (loose ? 0.5 : 0.36) && (hooks || !mark.hook)))
    let marks = marksIn(alone)
    // A small piece of ink drawn apart that slants as a dot does is one (the legs of 灬).
    if (!marks.length && kind === '丶') {
      marks = piecesIn(ink.map((v, i) => v && !taken[i] ? 1 : 0)).filter(at => at.held === 0 && at.long < side * 0.36 && at.cells.filter(i => own[i]).length > at.cells.length * 0.6)
      if (marks.length) alone = new Uint8Array(ink.length)
    }
    if (!marks.length && kind === '丶') {
      // The dot of 亠 stands over everything else and ends in the bar under it (髙); a wedge runs in no direction.
      const bars = lineOf('一'), stems = marksIn(ink.map((v, i) => v && !taken[i] && !bars[i] ? 1 : 0), 0.7, true), top = (ink.indexOf(1) / GRID) | 0
      const ends = (/** @type {{ cells: number[], cx: number }} */ at) => {
        const x = Math.round(at.cx), foot = Math.max(...at.cells.map(i => (i / GRID) | 0)), wide = Math.round(stem / unit)
        if (foot - Math.min(...at.cells.map(i => (i / GRID) | 0)) < wide * 0.75) return false
        // The bar goes on to either side of it: the tip of a stroke has nothing beyond it (瓜).
        const across = at.cells.filter(i => ((i / GRID) | 0) > foot - 3).map(i => i % GRID)
        if (![Math.min(...across) - 4, Math.max(...across) + 4].every(side => side >= 0 && side < GRID && Array.from({ length: wide }, (_, k) => bars[(foot + k) * GRID + side]).some(Boolean))) return false
        for (let y = foot + 1; y < GRID; y++) if (!ink[y * GRID + x]) return (y - foot) * unit < stem * 2
        return false
      }
      marks = stems.filter(at => ((at.cells.reduce((a, b) => Math.min(a, b)) / GRID) | 0) <= top + 3 && ends(at))
      if (marks.length) alone = new Uint8Array(ink.length)
    }
    if (!marks.length && kind === '丶') { alone = apart(others); marks = marksIn(alone, undefined, true) }
    if (!marks.length) return null
    /** Whether ink runs all the way from one mark to another. @param {typeof marks[number]} from @param {typeof marks[number]} to */
    const linked = (from, to) => {
      const steps = Math.ceil(Math.hypot(from.cx - to.cx, from.cy - to.cy))
      let on = 0
      for (let k = 0; k <= steps; k++) on += ink[Math.round(-(from.cy + (to.cy - from.cy) * k / (steps || 1))) * GRID + Math.round(from.cx + (to.cx - from.cx) * k / (steps || 1))]
      return on >= steps
    }
    // A bar broken by a crossing goes on past it: its pieces in line are one stroke, the dot over a stem is another.
    const inLine = (/** @type {typeof marks[number]} */ at, /** @type {typeof marks[number]} */ mark) => at === mark || (kind === '一' ? Math.abs(at.cy - mark.cy) * unit < stem * 0.9 + Math.abs(at.cx - mark.cx) * unit * 0.12 : kind === '丨' ? Math.abs(at.cx - mark.cx) * unit < stem * 0.6
      : kind === '丶' && (at.cx - mark.cx) * (at.cy - mark.cy) < 0 && Math.hypot(at.cx - mark.cx, at.cy - mark.cy) * unit < side * 0.25) && linked(at, mark)
    // A piece that reaches far across the line is the tip of another stroke (the ends of 冖).
    const flat = (/** @type {number[]} */ cells) => {
      const across = cells.map(i => kind === '一' ? (i / GRID) | 0 : i % GRID)
      return kind === '丶' || across.reduce((a, b) => Math.max(a, b)) - across.reduce((a, b) => Math.min(a, b)) < Math.max(stem / unit * 1.7, cells.length ** 0.5)
    }
    const pieces = kind === '丿' || kind === '乀' ? [] : piecesIn(alone).filter(at => flat(at.cells))
    const strokes = marks.map(mark => {
      const same = [mark, ...pieces.filter(at => at.cells[0] !== mark.cells[0] && inLine(at, mark))], cells = same.flatMap(at => at.cells)
      if (same.length === 1) return mark
      const along = cells.map(i => kind === '一' ? i % GRID : (i / GRID) | 0)
      return { ...mark, cells, cx: same.reduce((sum, at) => sum + at.cx * at.cells.length, 0) / cells.length, cy: same.reduce((sum, at) => sum + at.cy * at.cells.length, 0) / cells.length,
        long: kind === '丶' ? Math.max(...same.map(at => at.long)) : (along.reduce((a, b) => Math.max(a, b)) - along.reduce((a, b) => Math.min(a, b))) * unit }
    })
    // The clearest stroke of its kind; of several about as long, the one written last.
    const most = Math.max(...strokes.map(mark => mark.long)), clear = strokes.filter(at => at.long > most * 0.5)
    // The strokes of one part stand together.
    const near = /** @type {{ cx: number, cy: number } | null} */ (seat)
    /** @type {typeof clear[number]} */
    const mark = near ? clear.reduce((best, at) => Math.hypot(at.cx - near.cx, at.cy - near.cy) < Math.hypot(best.cx - near.cx, best.cy - near.cy) ? at : best) : lastOf(kind, clear, first)
    seat ??= mark
    const field = new Float64Array(GRID * GRID)
    // What is about as small as a dot is a piece of it, and no stroke that stays.
    const stays = kind !== '丶' ? others : others.map(line => {
      const out = new Uint8Array(GRID * GRID)
      for (const cells of islands(line)) if (cells.length > mark.cells.length * 1.5) for (const i of cells) out[i] = 1
      return out
    })
    for (const i of mark.cells) { field[i] = 1; taken[i] = 1 }
    for (const i of edgesOf(ink, taken, mark.cells, own, stays, kind, stem / unit)) { field[i] = 1; taken[i] = 1 }
    if (stroke === '亅' || stroke === '㇚') for (const i of hookOf(ink, mark.cells, Math.round(stem / unit))) { field[i] = 1; taken[i] = 1 }
    const [shape] = isolines().size([GRID, GRID]).thresholds([0.5])(/** @type {any} */ (field))
    const gone = shape.coordinates.flatMap(polygon => polygon.map(ring => ring.slice(0, -1).map(([x, y]) => ({ X: Math.round((frame[0] + x * unit) * SCALE), Y: Math.round((frame[3] - y * unit) * SCALE) }))))
    // A pixel's edge lies inside the ink's: the ink within a pixel or two of the stroke is the stroke's.
    out.push({ took: stroke, how: /** @type {const} */ ('cut'), gone: kind === '丶' ? level(combined(grown(gone, unit * 1.6), [], ctUnion), mark.cells) : combined(grown(gone, unit * 1.6), [], ctUnion) })
  }
  return out
}

/** What goes with a stroke besides its core: where a stroke that stays ends in it, the joint, so that the one
 *  that stays ends at its edge; and the ink beside it that runs as no other stroke does, where that is little.
 *  @param {Uint8Array} ink @param {Uint8Array} taken @param {number[]} core @param {Uint8Array} own The ink that runs as the stroke does.
 *  @param {Uint8Array[]} stays The ink that runs as each other stroke does.
 *  @param {string} kind @param {number} wide A stroke's width in cells. @returns {number[]} */
function edgesOf(ink, taken, core, own, stays, kind, wide) {
  /** Whether a piece reaches no further across the stroke than a joint or a serif. @param {number[]} cells */
  const flat = cells => {
    if (kind !== '一' && kind !== '丨') return cells.length <= (kind === '丶' ? core.length * 1.5 : 2 * wide * wide)
    const across = cells.map(i => kind === '一' ? (i / GRID) | 0 : i % GRID)
    return across.reduce((a, b) => Math.max(a, b)) - across.reduce((a, b) => Math.min(a, b)) < 1.7 * wide
  }
  const held = new Set(core), out = /** @type {number[]} */ ([])
  const around = (/** @type {number} */ i) => [i - 1, i + 1, i - GRID, i + GRID].filter(next => next >= 0 && next < ink.length && ink[next])
  /** @param {(i: number) => boolean} belongs @param {(cells: number[]) => boolean} goes */
  const spread = (belongs, goes) => {
    const mask = new Uint8Array(ink.length)
    for (let i = 0; i < ink.length; i++) if (ink[i] && !taken[i] && !held.has(i) && belongs(i)) mask[i] = 1
    for (const cells of islands(mask)) if (cells.some(i => around(i).some(next => held.has(next))) && goes(cells)) for (const i of cells) out.push(i)
    for (const i of out) held.add(i)
  }
  // A joint has ink on one side of the stroke only; a crossing has it on both.
  spread(i => Boolean(own[i]) && stays.some(line => line[i]), cells => {
    if (cells.length > core.length * 0.6 || !flat(cells)) return false
    const joint = new Set(cells), beyond = new Uint8Array(ink.length)
    for (const i of cells) for (const next of around(i)) for (const far of [next, ...around(next)]) if (!joint.has(far) && !held.has(far) && !taken[far] && !own[far]) beyond[far] = 1
    if (islands(beyond).length > 1) return false
    // The corner stays with a stroke that is little without it (the hook of 冖).
    const seen = new Set(Array.from(beyond.keys()).filter(i => beyond[i])), queue = [...seen]
    for (let at = 0; at < queue.length && queue.length < 4 * wide * wide; at++) for (const next of around(queue[at])) if (!seen.has(next) && !joint.has(next) && !held.has(next) && !taken[next]) { seen.add(next); queue.push(next) }
    return !queue.length || queue.length >= 4 * wide * wide
  })
  spread(i => !own[i] && !stays.some(line => line[i]), cells => {
    if (!flat(cells)) return false
    const mine = new Set(cells)
    let with_ = 0, away = 0
    for (const i of cells) for (const next of around(i)) if (!mine.has(next)) { if (held.has(next)) with_++; else away++ }
    return with_ >= away * 0.5
  })
  return out
}

/** The hook at the foot of a stem: the ink left of its lowest part, unless that goes on as a bar does.
 *  @param {Uint8Array} ink @param {number[]} stem @param {number} wide A stroke's width in cells. @returns {number[]} */
function hookOf(ink, stem, wide) {
  const foot = Math.max(...stem.map(i => (i / GRID) | 0)), left = Math.min(...stem.map(i => i % GRID)), right = Math.max(...stem.map(i => i % GRID))
  const seen = new Set(stem), queue = stem.filter(i => ((i / GRID) | 0) > foot - 2 * wide), out = []
  for (let at = 0; at < queue.length; at++) for (const next of [queue[at] - 1, queue[at] + 1, queue[at] - GRID, queue[at] + GRID]) {
    const x = next % GRID, y = (next / GRID) | 0
    if (next < 0 || next >= ink.length || !ink[next] || seen.has(next) || y <= foot - 2 * wide) continue
    if (x < left - 6 * wide || x > right + 1.5 * wide) return []
    seen.add(next); queue.push(next); out.push(next)
  }
  return out
}

/** Groups of set cells that touch. @param {Uint8Array} mask @returns {number[][]} */
function islands(mask) {
  const seen = new Uint8Array(mask.length), out = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    const cells = [start]
    seen[start] = 1
    for (let at = 0; at < cells.length; at++) {
      const i = cells[at], x = i % GRID
      for (const next of [x ? i - 1 : -1, x < GRID - 1 ? i + 1 : -1, i - GRID, i + GRID]) if (next >= 0 && next < mask.length && mask[next] && !seen[next]) { seen[next] = 1; cells.push(next) }
    }
    out.push(cells)
  }
  return out
}

/**
 * Where a part no stroke of the glyph answers to would sit: its outline at the size and place that lies
 * most on the glyph's ink. @param {Part} glyph @param {Part} part @returns {Paths}
 */
export function seated(glyph, part) {
  const size = 48, shares = [0.3, 0.4, 0.5, 0.6, 0.75, 0.9]
  const [x0, y0, x1, y1] = glyph.box, w = x1 - x0, h = y1 - y0
  const ink = fill(rings(glyph.contours, glyph.contours.map(c => c.light), STEPS), size, glyph.box), shape = rings(part.contours, part.contours.map(c => c.light), STEPS)
  const [a, b, c, d] = part.box
  let best = -1, room = glyph.box
  for (const sx of shares) for (const sy of shares) {
    const wide = Math.max(2, Math.round(size * sx)), tall = Math.max(2, Math.round(size * sy))
    /** @type {number[][]} */
    const cells = []
    const small = fill(shape.map(ring => ring.map((/** @type {number} */ v, /** @type {number} */ i) => i % 2 ? (v - b) / Math.max(d - b, 1) * tall : (v - a) / Math.max(c - a, 1) * wide)), size, [0, tall - size, size, tall])
    small.forEach((v, i) => { if (v) cells.push([i % size, (i / size) | 0]) })
    if (!cells.length) continue
    for (let top = 0; top + tall <= size; top += 2) for (let left = 0; left + wide <= size; left += 2) {
      let on = 0
      for (const [x, y] of cells) on += ink[(y + top) * size + x + left]
      const score = on / cells.length * Math.sqrt(sx * sy) ** 0.5
      if (score > best) { best = score; room = [x0 + left / size * w, y1 - (top + tall) / size * h, x0 + (left + wide) / size * w, y1 - top / size * h] }
    }
  }
  const sx = (room[2] - room[0]) / Math.max(c - a, 1), sy = (room[3] - room[1]) / Math.max(d - b, 1)
  return shape.map(ring => Array.from({ length: ring.length / 2 }, (_, i) => ({ X: Math.round((room[0] + (ring[2 * i] - a) * sx) * SCALE), Y: Math.round((room[1] + (ring[2 * i + 1] - b) * sy) * SCALE) })))
}

/**
 * The contours of a glyph that together are drawn as a part is, or null: a part of several strokes
 * drawn apart from the rest (舀 in 𠚡) goes as it is. A counter goes with the outline around it.
 * @param {Part} glyph @param {Part} part @returns {number[] | null}
 */
export function likeContours(glyph, part) {
  const size = 96, small = 24, paths = glyph.contours.map(contour => pathsOf([contour])), boxes = paths.map(boxOf)
  const sign = windingOf(glyph.contours.map(c => c.light)), outer = paths.map(path => Math.sign(clipper.Clipper.Area(path[0] ?? [])) === sign)
  const groups = new Map(paths.flatMap((_, k) => outer[k] ? [[k, [k]]] : []))
  const area = (/** @type {number[]} */ b) => (b[2] - b[0]) * (b[3] - b[1])
  paths.forEach((_, k) => {
    if (outer[k]) return
    const [x0, y0, x1, y1] = boxes[k]
    const home = [...groups.keys()].filter(o => boxes[o][0] <= x0 && boxes[o][1] <= y0 && boxes[o][2] >= x1 && boxes[o][3] >= y1).sort((a, b) => area(boxes[a]) - area(boxes[b]))[0]
    if (home !== undefined) groups.get(home)?.push(k)
  })
  const all = [...groups.values()]
  if (all.length < 2 || all.length > 12) return null
  const inks = all.map(members => fill(rings(members.map(k => glyph.contours[k]), members.map(k => glyph.contours[k].light), STEPS), size, glyph.box))
  const wanted = fill(rings(part.contours, part.contours.map(c => c.light), STEPS), small, part.box), [gx, gy, hx, hy] = glyph.box
  const shape = (part.box[2] - part.box[0]) / Math.max(part.box[3] - part.box[1], 1)
  const near = (/** @type {ArrayLike<number | boolean>} */ mask) => {
    const out = new Uint8Array(small * small)
    for (let y = 0; y < small; y++) for (let x = 0; x < small; x++) if (mask[y * small + x]) {
      for (let v = Math.max(0, y - 1); v <= Math.min(small - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(small - 1, x + 1); u++) out[v * small + u] = 1
    }
    return out
  }
  const wide = near(wanted), many = wanted.reduce((sum, v) => sum + (v ? 1 : 0), 0)
  // How much of each lies on or beside the other, strokes being a little apart in another place.
  /** @type {{ score: number, chosen: number[] }[]} */
  const sets = []
  for (let set = 1; set < 2 ** all.length - 1; set++) {
    const chosen = all.flatMap((_, g) => set >> g & 1 ? [g] : []), box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const g of chosen) { const b = boxes[all[g][0]]; box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]) }
    const turn = (box[2] - box[0]) / Math.max(box[3] - box[1], 1) / shape
    if (turn > 1.8 || turn < 0.55) continue
    const drawn = new Uint8Array(small * small)
    for (let y = 0; y < small; y++) for (let x = 0; x < small; x++) {
      const u = Math.floor((box[0] + (x + 0.5) / small * (box[2] - box[0]) - gx) / (hx - gx) * size), v = Math.floor((hy - box[3] + (y + 0.5) / small * (box[3] - box[1])) / (hy - gy) * size)
      const at = Math.min(size - 1, Math.max(0, v)) * size + Math.min(size - 1, Math.max(0, u))
      if (chosen.some(g => inks[g][at])) drawn[y * small + x] = 1
    }
    let count = 0, onPart = 0, onDrawn = 0
    const wideDrawn = near(drawn)
    for (let i = 0; i < drawn.length; i++) { if (drawn[i]) { count++; if (wide[i]) onPart++ } if (wanted[i] && wideDrawn[i]) onDrawn++ }
    const score = Math.min(onPart / Math.max(count, 1), onDrawn / Math.max(many, 1))
    if (score > 0.57) sets.push({ score, chosen })
  }
  const best = sets.reduce((a, b) => b.score > a.score ? b : a, { score: 0, chosen: /** @type {number[]} */ ([]) })
  if (best.score < 0.65) return null
  // A stroke more that fits about as well is of the part too.
  const { chosen } = sets.filter(at => at.score > best.score - 0.08 && best.chosen.every(g => at.chosen.includes(g))).reduce((a, b) => b.chosen.length > a.chosen.length ? b : a, best)
  const found = chosen.flatMap(g => all[g])
  return found.length < glyph.contours.length ? found : null
}

/** Several finds as one. @param {Paths[]} each @returns {Paths} */
export const joined = each => combined(each.flat(), [], ctUnion)

/**
 * The outlines of `part` among those `glyph` draws apart, looked for together: each runs as the part's own
 * does and stands to the others as it does there (the dots of 小 in 东). One of three or more may be missing,
 * being drawn as one contour with other strokes; `missing` names it and `room` is where it would stand.
 * @param {Part} glyph @param {Part} part
 * @returns {{ at: number[], missing: number | null, room: number[] | null } | null}
 */
export function groupedStrokes(glyph, part) {
  const em = Math.max(glyph.box[2] - glyph.box[0], glyph.box[3] - glyph.box[1])
  // A counter is no stroke, nor is an outline round one.
  const marks = (/** @type {Part} */ from) => {
    const sign = windingOf(from.contours.map(c => c.light)), turns = from.contours.map(contour => windingOf([contour.light]))
    const boxes = from.contours.map(contour => boxOf(pathsOf([contour])))
    return from.contours.map((contour, k) => {
      const [ring] = rings([contour], [contour.light], STEPS), [x0, y0, x1, y1] = boxes[k]
      const round = boxes.some((box, o) => turns[o] === -sign && box[0] >= x0 && box[1] >= y0 && box[2] <= x1 && box[3] <= y1)
      return turns[k] === sign && !round && ring?.length >= 6 ? { box: boxes[k], ...axisOf(ring) } : null
    })
  }
  const wanted = marks(part), drawn = marks(glyph), n = wanted.length
  if (n < 2 || n > 4 || !wanted.every(Boolean)) return null
  /** The scale and shift along one axis that carry the part's edges onto the glyph's, and how far they miss.
   *  @param {number[]} at @param {number} axis */
  const fit = (at, axis) => {
    const pairs = at.flatMap((k, i) => k < 0 ? [] : [axis, axis + 2].map(side => [/** @type {any} */ (wanted[i]).box[side], /** @type {any} */ (drawn[k]).box[side]]))
    const mean = [0, 1].map(j => pairs.reduce((sum, pair) => sum + pair[j], 0) / pairs.length)
    const scale = pairs.reduce((sum, [u, v]) => sum + (u - mean[0]) * (v - mean[1]), 0) / Math.max(pairs.reduce((sum, [u]) => sum + (u - mean[0]) ** 2, 0), 1)
    const shift = mean[1] - scale * mean[0]
    return { scale, shift, miss: Math.max(...pairs.map(([u, v]) => Math.abs(scale * u + shift - v))) / em }
  }
  /** @type {{ at: number[], miss: number, fits: ReturnType<typeof fit>[] } | null} */
  let best = null
  /** @param {number[]} at */
  const search = at => {
    if (at.length === n) {
      const fits = [fit(at, 0), fit(at, 1)], miss = Math.max(fits[0].miss, fits[1].miss), held = at.filter(k => k >= 0).length
      if (miss > 0.1 || fits.some(({ scale }) => scale < 0.3 || scale > 1.4)
        || Math.max(fits[0].scale / fits[1].scale, fits[1].scale / fits[0].scale) > 2) return
      const most = best?.at.filter(k => k >= 0).length ?? 0
      if (!best || held > most || (held === most && miss < best.miss)) best = { at, miss, fits }
      return
    }
    const mark = /** @type {any} */ (wanted[at.length])
    drawn.forEach((other, k) => {
      if (!other || at.includes(k)) return
      const turn = Math.abs(((other.angle - mark.angle + 270) % 180) - 90)
      if (turn < 25 && other.long < mark.long * 1.4 && other.long > mark.long * 0.3) search([...at, k])
    })
    if (n > 2 && !at.includes(-1)) search([...at, -1])
  }
  search([])
  const found = /** @type {{ at: number[], fits: ReturnType<typeof fit>[] } | null} */ (best)
  if (!found) return null
  const missing = found.at.indexOf(-1)
  return { at: found.at.filter(k => k >= 0), missing: missing < 0 ? null : missing,
    room: missing < 0 ? null : /** @type {any} */ (wanted[missing]).box.map((/** @type {number} */ v, /** @type {number} */ i) => found.fits[i % 2].scale * v + found.fits[i % 2].shift) }
}

/** The box of the ink of `whole` that `kept` no longer holds, or null. @param {any[]} whole @param {any[]} kept */
export function lostBox(whole, kept) {
  const box = boxOf(lost(whole, kept))
  return box[2] > box[0] ? box : null
}

/** Where ink starts and ends along the upright at `x`, in runs from the lowest. @param {Paths} paths @param {number} x @returns {number[][]} */
function runsAt(paths, x) {
  const at = x * SCALE + 0.5, crossings = /** @type {number[][]} */ ([]), runs = []
  for (const path of paths) path.forEach((p, i) => {
    const q = path[(i + 1) % path.length]
    if ((p.X <= at) !== (q.X <= at)) crossings.push([(p.Y + (at - p.X) / (q.X - p.X) * (q.Y - p.Y)) / SCALE, q.X > p.X ? 1 : -1])
  })
  crossings.sort((a, b) => a[0] - b[0])
  let winding = 0, foot = 0
  for (const [y, turn] of crossings) {
    if (!winding) foot = y
    winding += turn
    if (!winding) runs.push([foot, y])
  }
  return runs
}

/**
 * The place of an upright taken out of `glyph`, with the bars it crosses given back their own edges: each goes
 * straight on from one side of the stem to the other. @param {Part} glyph @param {Paths} gone @returns {Paths}
 */
export function besideBars(glyph, gone) {
  const [x0, y0, x1, y1] = boxOf(gone), tall = y1 - y0, columns = []
  for (let x = Math.ceil(x0); x < x1; x += 2) if (runsAt(gone, x).reduce((sum, [a, b]) => sum + b - a, 0) > tall * 0.5) columns.push(x)
  if (!columns.length) return gone
  const ink = combined(pathsOf(glyph.contours), [], ctUnion), left = columns[0] - 6, right = columns[columns.length - 1] + 6
  const beside = [left, right].map(x => runsAt(ink, x).filter(([a, b]) => b - a < tall * 0.3 && a > y0 && b < y1))
  const bars = beside[0].flatMap(([a, b]) => {
    const on = beside[1].find(([c, d]) => Math.abs(a + b - c - d) < (right - left) * 0.8 && Math.abs(b - a - d + c) < (b - a) * 0.6)
    return on ? [[[left, a], [right, on[0]], [right, on[1]], [left, b]]] : []
  })
  if (!bars.length) return gone
  const path = (/** @type {number[][]} */ points) => points.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }))
  // What the search left of the stem stands right beside the bar.
  const strips = bars.map(points => {
    const ys = points.map(([, y]) => y), low = Math.min(...ys) - tall * 0.06, high = Math.max(...ys) + tall * 0.06
    return path([[left, low], [right, low], [right, high], [left, high]])
  })
  return combined(combined([...gone, ...combined(strips, ink, ctIntersection)], [], ctUnion), bars.map(path), ctDifference)
}
