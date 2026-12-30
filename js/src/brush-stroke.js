// @ts-nocheck
// A ㇏ drawn out under the part its glyph holds, as one brush stroke. The face joins it to the strokes it
// crosses in one outline: it is cut out of them from its head to its tip, the strokes it crossed are closed
// behind it, and the whole stroke is laid out by one even scaling.
import { segments } from './geometry.js'
import { against, measured, pointAt } from './foot-line.js'

/** The turn that makes a corner between two strokes, in degrees (`corner`), the turn a bend of one stroke
 *  stays below (`gentle`), and the longest piece that nicks a corner (`nick`). Past a crossing: how far the far side's corner may stand, in widths of the crossing (`cross`),
 *  how far off the line of its edge (`off`), how far that edge may turn there (`bent`), and how far from
 *  level the two sides may stand (`level`). How much of an edge beside a crossing is its rounding (`round`),
 *  and how much shows which way it runs (`reach`). The share of the glyph's width about the tip whose corners
 *  are the ㇏'s own (`toe`), the widest a ㇏ is (`widest`), and the least across it a cut runs (`square`).
 *  How much longer than a straight line an edge of its head may be (`straight`). How far a cut end runs in
 *  under the stroke it left (`under`), and a stem that stood on it (`rest`). Where the heel of a
 *  drawn-out ㇏ stands (`heel`), as in the faces' own 处, 翅, 赵 and 是, and the stretch by which it has moved
 *  there (`moved`). The longest piece its outline is bent by (`step`); the columns its edge is read at
 *  (`columns`) and smoothed over (`smooth`), and those either side its slope is read over (`slope`);
 *  the share of it its end is looked for in (`end`) and of its thickness the cut there begins below (`full`); the columns its bend is read in, and
 *  the degrees it may turn down over them (`look`, `bulge`);
 *  the slopes between which its thickness turns from hanging from that edge to standing square to it (`steep`),
 *  and the share of a stroke of even weight round which it turns so (`even`);
 *  how late along its way a face that ends level comes round to that (`settle`). */
const BRUSH = {
  corner: 25, gentle: 40, nick: 9,
  cross: 2.6, off: 0.4, bent: 40, level: 22,
  round: 0.55, reach: 0.6,
  toe: 0.15, widest: 0.25, square: 0.5, straight: 1.3,
  under: 0.4, rest: 0.1,
  heel: 0.72, moved: 0.3,
  step: 12, columns: 160, smooth: 3, slope: 16, end: 0.2, full: 0.9, look: 20, bulge: 20, steep: [1.5, 3], even: 0.4, settle: 1.3, flat: 0.4, sheer: 8,
}

const lerp = (a, b, t) => a + (b - a) * t
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]]
const size = v => Math.hypot(v[0], v[1])
const unit = v => { const by = size(v) || 1; return [v[0] / by, v[1] / by] }
const cosine = (a, b) => (a[0] * b[0] + a[1] * b[1]) / (size(a) * size(b) || 1)

/** A contour as closed segments, each with the points it adds in the light master, in the heavy one and as
 *  drawn (`stand`). */
function loopOf(c, stand) {
  const [light, heavy] = [c.light, c.heavy].map(points => segments(c.ops, points))
  const loop = []
  let last = null
  light.forEach(([kind, l], i) => {
    const h = heavy[i][1]
    if (kind === 'M') { last = [l[0], h[0]]; return }
    const seg = { kind, l, h, d: l.map((q, k) => stand(q, h[k])) }
    // A segment that goes nowhere has no direction to turn from.
    if (kind === 'L' && last && size(minus(l[0], last[0])) < 1e-6 && size(minus(h[0], last[1])) < 1e-6) return
    loop.push(seg)
    last = [l.at(-1), h.at(-1)]
  })
  const first = light[0][0] === 'M' ? [light[0][1][0], heavy[0][1][0]] : null
  if (first && first.some((q, m) => size(minus(q, last[m])) > 1e-6)) loop.push({ kind: 'L', l: [first[0]], h: [first[1]], d: [stand(...first)] })
  // A corner between two strokes can be nicked by a short piece: it is the point their edges meet in.
  for (let i = 0; i < loop.length && loop.length > 4; i++) {
    const seg = loop[i], before = loop.at(i - 1), after = loop[(i + 1) % loop.length], from = before.d.at(-1), to = seg.d.at(-1)
    if (size(minus(to, from)) > BRUSH.nick) continue
    const ends = m => [before[m].length > 1 ? before[m].at(-2) : loop.at(i - 2)[m].at(-1), before[m].at(-1), seg[m].at(-1), after[m][0]]
    const [p0, p1, p2, p3] = ends('d'), into = minus(p1, p0), out = minus(p3, p2), nick = minus(p2, p1)
    const one = into[0] * nick[1] - into[1] * nick[0], two = nick[0] * out[1] - nick[1] * out[0]
    if (one * two <= 0 || cosine(into, out) > Math.cos(BRUSH.corner * Math.PI / 180)) continue
    for (const m of ['l', 'h', 'd']) {
      const [a, b, c, e] = ends(m), u = minus(b, a), v = minus(e, c), cross = u[0] * v[1] - u[1] * v[0], w = minus(c, b)
      const t = Math.abs(cross) < 1e-9 ? 0 : (w[0] * v[1] - w[1] * v[0]) / cross, far = t * size(u)
      const meet = Math.abs(far) < 3 * BRUSH.nick ? [b[0] + t * u[0], b[1] + t * u[1]] : [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]
      before[m] = [...before[m].slice(0, -1), meet]
    }
    loop.splice(i, 1); i--
  }
  return loop
}

const endOf = seg => ({ l: seg.l.at(-1), h: seg.h.at(-1), d: seg.d.at(-1) })
const lineTo = at => ({ kind: 'L', l: [at.l], h: [at.h], d: [at.d] })

/** The ㇏ of a glyph as a loop of its own (`stroke`), and the loops the other strokes make without it
 *  (`rest`), and whether it was joined to nothing but a stroke it crosses, a stem or one it hangs from
 *  (`whole`). Null where its edges are not found on both sides of a stroke it crosses. */
export function cutStroke(contours, stand) {
  // An outline of a single point draws nothing.
  const loops = contours.map(c => loopOf(c, stand)).filter(loop => loop.length)
  if (!loops.length) return null
  const nodes = loops.map((loop, k) => loop.map((seg, i) => {
    const at = seg.d.at(-1), from = seg.d.length > 1 ? seg.d.at(-2) : loop.at(i - 1).d.at(-1), to = loop[(i + 1) % loop.length].d[0]
    const into = minus(at, from), out = minus(to, at)
    return { k, i, at, into, out, turn: Math.atan2(into[0] * out[1] - into[1] * out[0], into[0] * out[0] + into[1] * out[1]) * 180 / Math.PI }
  }))
  // The ink lies on one side of every outline, which the largest one tells.
  const areas = nodes.map(ring => ring.reduce((sum, { at }, i) => sum + ring.at(i - 1).at[0] * at[1] - at[0] * ring.at(i - 1).at[1], 0))
  const largest = areas.reduce((most, area) => Math.abs(area) > Math.abs(most) ? area : most, 0)
  if (Math.abs(largest) < 1) return null
  const side = Math.sign(largest)
  const joint = n => n.turn * side < -BRUSH.corner
  const step = (n, by) => nodes[n.k][(n.i + by + nodes[n.k].length) % nodes[n.k].length]
  // The next corner between two strokes along the outline, either way.
  const corner = (from, by) => {
    let at = step(from, by)
    while (at !== from && !joint(at)) at = step(at, by)
    return at === from ? null : at
  }
  const all = nodes.flat(), ys = all.map(n => n.at[1]), low = Math.min(...ys), high = Math.max(...ys)
  const tip = all.filter(n => n.at[1] < lerp(low, high, 0.4)).reduce((far, n) => n.at[0] > far.at[0] ? n : far)
  // The outline comes down to the tip from `a` and goes back up to `b`.
  const xs = all.map(n => n.at[0]), across = Math.max(...xs) - Math.min(...xs), foot = BRUSH.toe * across
  const leaves = by => {
    let n = step(tip, by)
    while (n !== tip && !(joint(n) && size(minus(n.at, tip.at)) >= foot)) n = step(n, by)
    return n === tip ? null : n
  }
  let a = leaves(-1), b = leaves(1)
  if (!a && !b) return { stroke: loops[tip.k], rest: loops.filter((_, k) => k !== tip.k), whole: true }
  if (!a || !b) return null
  // At some widths the bend of its own underside passes for a corner (麥): where the two stand too far apart
  // to be one crossing, a gentle one gives way to the next.
  const sharper = (n, by, other) => {
    let at = n
    while (at !== tip && (!joint(at) || Math.abs(at.turn) < BRUSH.gentle)) at = step(at, by)
    return at !== tip && size(minus(at.at, other.at)) < size(minus(n.at, other.at)) ? at : n
  }
  if (size(minus(a.at, b.at)) > BRUSH.widest * across) {
    b = sharper(b, 1, a)
    a = sharper(a, -1, b)
  }
  if (a === b) return null
  const wide = size(minus(a.at, b.at))
  // The corner on the far side of the crossing, on the same edge of the ㇏.
  const beyond = (from, way, along) => all.reduce((best, n) => {
    const v = minus(n.at, from.at), s = -(v[0] * way[0] + v[1] * way[1])
    const found = n !== a && n !== b && joint(n) && s > 0 && s <= BRUSH.cross * wide && s < (best?.s ?? Infinity)
      && Math.abs(v[0] * way[1] - v[1] * way[0]) <= BRUSH.off * s && cosine(along(n), way) >= Math.cos(BRUSH.bent * Math.PI / 180)
    return found ? { n, s } : best
  }, null)?.n
  const back = ([x, y]) => [-x, -y]
  const c = beyond(a, unit(a.out), n => n.into), d = beyond(b, unit(back(b.into)), n => back(n.out))
  // The sections of outline that are the ㇏'s, each from a corner to the next; the corners the other strokes
  // go on from where their outline runs into one; and the cut ends that run in under a stroke.
  const own = [[a, b]], leaps = new Map([[a, b]]), under = new Map()
  let thick = wide * Math.abs(Math.sin(Math.acos(Math.max(-1, Math.min(1, cosine(minus(a.at, b.at), a.out))))))
  const near = (m, n) => m && n && m !== n && size(minus(m.at, n.at)) <= BRUSH.cross * thick
  const up = d && corner(d, 1), down = c && corner(c, -1)
  // An edge of its head is one line, on the way the ㇏ runs.
  const along = (from, to) => {
    if (!from || !to) return false
    let long = 0, at = from
    do { const next = step(at, 1); long += size(minus(next.at, at.at)); at = next } while (at !== to && at !== from)
    return at === to && long <= BRUSH.straight * size(minus(to.at, from.at)) && Math.abs(cosine(minus(to.at, from.at), a.out)) >= Math.cos(BRUSH.bent * Math.PI / 180)
  }
  // A whole head keeps to the line of the ㇏; a stem and a bar above the crossing (大) do not.
  const headed = (from, to) => {
    const way = unit(a.out), mid = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2]
    for (let at = step(from, 1); at !== to; at = step(at, 1)) {
      const v = minus(at.at, mid), s = -(v[0] * way[0] + v[1] * way[1])
      if (Math.abs(v[0] * way[1] - v[1] * way[0]) > thick + BRUSH.off * Math.max(0, s)) return false
    }
    return true
  }
  // The stroke it crosses has its two edges on one way; a bar over a stem (大, 木) turns into the ㇒ there.
  const through = (n, m) => cosine(n.out, back(m.into)) >= Math.cos(BRUSH.bent * Math.PI / 180)
  let stem = null, whole = true
  const crossed = near(c, d) && through(b, d) && through(c, a) && cosine(minus(c.at, a.at), minus(d.at, b.at)) >= Math.cos(BRUSH.level * Math.PI / 180) && [a, b].every(n => n !== up && n !== down) && ((up === c && headed(d, c)) || (up !== c && near(up, down) && along(d, up) && along(down, c)))
  if (crossed) {
    leaps.set(d, c)
    if (up === c) own.push([d, c])
    // The head stands in another stroke: its edges run up to that one.
    else { own.push([d, up], [down, c]); leaps.set(down, up); under.set(up, down) }
  } else if (c && near(down, b) && along(down, c)) {
    // A stem that stands on the ㇏ (足, 是) parts its upper edge alone.
    leaps.set(a, c); own.push([down, c]); leaps.set(down, b)
    under.set(b, down); under.set(a, c); stem = a
  } else if (d && near(up, a) && along(d, up)) {
    // The same where the outline runs the other way round.
    leaps.set(d, b); own.push([d, up]); leaps.set(a, up)
    under.set(up, a); under.set(d, b); stem = d
  } else {
    if (wide > BRUSH.widest * across || thick < BRUSH.square * wide) {
      // One edge leaves the next stroke without a corner (之, 馱): the ㇏ is cut straight across there.
      const nearest = (from, to, by) => {
        let best = null
        for (let n = step(from, by); n !== tip && n !== from; n = step(n, by)) if (!best || size(minus(n.at, to.at)) < size(minus(best.at, to.at))) best = n
        return best
      }
      const one = nearest(a, b, 1), two = nearest(b, a, -1), far = (m, n) => m && n ? size(minus(m.at, n.at)) : Infinity
      if (far(one, b) < far(two, a)) a = one
      else b = two
      if (far(a, b) > BRUSH.widest * across) return null
      own[0] = [a, b]; leaps.clear(); leaps.set(a, b)
      thick = size(minus(a.at, b.at))
    }
    under.set(b, a)
    // It hangs from one stroke whose edge goes on past it (长, 人).
    whole = cosine(a.into, b.out) >= Math.cos(BRUSH.bent * Math.PI / 180)
  }

  const point = n => endOf(loops[n.k][n.i])
  // Where the edge that leaves a corner (1) or runs into it (-1) stands clear of the crossing's rounding,
  // which takes no more than a third of it.
  const clear = (n, by) => {
    let whole = 0
    for (let at = n, next; next !== n && !(next && joint(next)); at = next) { next = step(at, by); whole += size(minus(next.at, at.at)) }
    const most = Math.min(BRUSH.round * thick, whole / 3)
    let at = n
    for (let long = 0; ;) {
      const next = step(at, by)
      long += size(minus(next.at, at.at))
      if (long > most) return at
      at = next
    }
  }
  // The end of an edge there and the way it runs. A crossing's corner grows into both its strokes: cut
  // free, it grows straight out of the one edge.
  const end = (corner, by) => {
    const n = clear(corner, by), { l, h } = point(n)
    let far = n
    do far = step(far, by)
    while (!joint(far) && size(minus(far.at, n.at)) <= BRUSH.reach * thick)
    const to = point(far).l, way = unit(by > 0 ? minus(to, l) : minus(l, to))
    const grows = (h[0] - l[0]) * -way[1] + (h[1] - l[1]) * way[0], heavy = [l[0] - grows * way[1], l[1] + grows * way[0]]
    return { n, l, h: heavy, d: stand(l, heavy), way }
  }
  const section = (from, to) => {
    const start = end(from, 1), stop = end(to, -1), segs = []
    for (let n = step(start.n, 1); ; n = step(n, 1)) {
      segs.push(loops[n.k][n.i])
      if (n === stop.n) break
    }
    const last = segs.at(-1)
    segs[segs.length - 1] = { kind: last.kind, l: [...last.l.slice(0, -1), stop.l], h: [...last.h.slice(0, -1), stop.h], d: [...last.d.slice(0, -1), stop.d] }
    return { from, to, start, stop, segs }
  }
  // One edge goes on into the next over a crossing: a curve whose control point stands where they meet.
  const bridge = (one, two) => {
    const cross = one.way[0] * two.way[1] - one.way[1] * two.way[0], [x, y] = minus(two.l, one.l), long = Math.hypot(x, y)
    const t = (x * two.way[1] - y * two.way[0]) / cross, u = (y * one.way[0] - x * one.way[1]) / -cross
    if (!(Math.abs(cross) > 0.02 && t > 0.1 * long && -u > 0.1 * long)) return [lineTo(two)]
    const l = [one.l[0] + t * one.way[0], one.l[1] + t * one.way[1]]
    const h = l.map((v, i) => v + ((one.h[i] - one.l[i]) + (two.h[i] - two.l[i])) / 2)
    return [{ kind: 'Q', l: [l, two.l], h: [h, two.h], d: [stand(l, h), two.d] }]
  }
  // A cut end runs in under the stroke it left; a stem's ends within the ㇏ wherever that is drawn (`rests`).
  const tuck = (one, two, rests) => {
    // A stroke that stood on its side (之) opened the side, and no end.
    const over = minus(two.l, one.l)
    if (!rests && Math.max(cosine(one.way, over), cosine(two.way, over)) > Math.cos(BRUSH.bent * Math.PI / 180)) return [lineTo(two)]
    const by = (rests ? BRUSH.rest : BRUSH.under) * size(over)
    const run = (at, by) => { const l = [at.l[0] + by * at.way[0], at.l[1] + by * at.way[1]], h = [at.h[0] + by * at.way[0], at.h[1] + by * at.way[1]]; return { ...lineTo({ l, h, d: stand(l, h) }), rests } }
    return [run(one, by), run(two, -by), lineTo(two)]
  }
  const chain = pieces => pieces.flatMap((piece, i) => {
    const next = pieces[(i + 1) % pieces.length]
    return [...piece.segs, ...(under.get(piece.to) === next.from ? tuck : bridge)(piece.stop, next.start, piece.to === stem)]
  })
  const stroke = chain(own.map(([from, to]) => section(from, to)))
  const cuts = [...new Set(own.flat())], follows = n => { let at = step(n, 1); while (!cuts.includes(at)) at = step(at, 1); return at }
  const mine = new Set(own.map(([from]) => from)), rest = loops.filter((_, k) => !cuts.some(n => n.k === k)), left = new Set(cuts.filter(n => !mine.has(n)))
  while (left.size) {
    const pieces = []
    for (let from = [...left][0]; left.delete(from);) {
      const to = follows(from)
      pieces.push(section(from, to))
      from = leaps.get(to)
      if (!from) return null
    }
    rest.push(chain(pieces))
  }
  return { stroke, rest, whole }
}

/** A loop as a contour's ops and points, each point as drawn, and the ones that rest on the ㇏ (`rests`); `fine`
 *  cuts it into short pieces. */
export function contourOf(loop, base, fine = false) {
  const ops = [['M', 1, false]], from = endOf(loop.at(-1)), l = [...from.l], h = [...from.h], d = [from.d], rests = new Set()
  let last = from
  for (const seg of loop) {
    let rest = ['l', 'h', 'd'].map(m => [last[m], ...seg[m]])
    const long = rest[2].reduce((sum, q, i) => i ? sum + size(minus(q, rest[2][i - 1])) : 0, 0)
    for (let k = fine ? Math.max(1, Math.ceil(long / BRUSH.step)) : 1; k >= 1; k--) {
      const cut = rest.map(points => divided(points, 1 / k))
      ops.push([seg.kind, seg.l.length, false])
      cut[0][0].slice(1).forEach(q => l.push(...q)); cut[1][0].slice(1).forEach(q => h.push(...q)); d.push(...cut[2][0].slice(1))
      if (seg.rests) rests.add(d.length - 1)
      rest = cut.map(pair => pair[1])
    }
    last = endOf(seg)
  }
  return { ...base, ops, light: Float64Array.from(l), heavy: Float64Array.from(h), drawn: d, rests }
}

/** A Bézier curve cut in two at `t`. */
function divided(points, t) {
  const left = [points[0]], right = [points.at(-1)]
  while (points.length > 1) {
    points = points.slice(1).map((q, i) => [lerp(points[i][0], q[0], t), lerp(points[i][1], q[1], t)])
    left.push(points[0]); right.unshift(points.at(-1))
  }
  return [left, right]
}

/** The top and the bottom of an outline at `x`. */
export function edgesAt(points, x) {
  let top = -Infinity, bottom = Infinity
  points.forEach(([bx, by], j) => {
    const [ax, ay] = points.at(j - 1)
    if (!((ax <= x && x < bx) || (bx <= x && x < ax))) return
    const y = ay + (x - ax) / (bx - ax) * (by - ay)
    top = Math.max(top, y); bottom = Math.min(bottom, y)
  })
  return [top, bottom]
}

/** Whether the upper edge of a stroke turns down on its way, where a ㇏ only ever comes level. */
export function bulges(points) {
  const xs = points.map(q => q[0]), x0 = Math.min(...xs), wide = Math.max(...xs) - x0, n = BRUSH.look
  const edges = Array.from({ length: n }, (_, i) => edgesAt(points, x0 + (i + 0.5) / n * wide)), tops = edges.map(at => at[0])
  // Its cut ends, about as wide as it is thick, are no guide.
  const [top, bottom] = edges[Math.floor(0.75 * n)], cap = Math.ceil(1.2 * (top - bottom) / wide * n)
  let flattest = -Infinity
  return tops.slice(cap, n - 2).some((y, i, all) => {
    if (!i) return false
    const way = Math.atan((y - all[i - 1]) * n / wide) * 180 / Math.PI
    flattest = Math.max(flattest, way)
    return flattest - way > BRUSH.bulge
  })
}

/** The map that lays out a ㇏: its upper edge stretched evenly from where its head stands (`from`) to where
 *  its tip does (`right`), and its own thickness hung from that edge, the heel moved toward the tip as far as
 *  the faces have it. It comes down as low as it did. */
export function strokeMap(points, from, right, level = null, alone = false) {
  const xs = points.map(q => q[0]), x0 = Math.min(...xs), xr = Math.max(...xs), low = Math.min(...points.map(q => q[1]))
  const n = BRUSH.columns, cell = (xr - x0) / n
  const rows = Array.from({ length: n }, (_, i) => {
    const [top, bottom] = edgesAt(points, x0 + (i + 0.5) * cell)
    return [top, top - bottom]
  })
  // The rounded or cut ends are no guide to the edge.
  const skip = Math.round(0.02 * n)
  let capped = 0, first = rows.slice(0, n >> 2).reduce((best, row, i) => row[0] > rows[best][0] ? i : best, 0)
  // Nor is a flat head cut off square (瓜): the edge begins below its corner, and the head turns with that.
  const falls = i => (rows[i][0] - rows[i + 1][0]) / cell
  if (level === null && falls(first) < BRUSH.flat) for (let i = first + 1; i < n >> 2; i++) if (falls(i) > BRUSH.sheer) { first = i + 1; capped = (first + 0.5) * cell; break }
  const drawn = rows.slice(first, n - skip).map(row => row[0]).map((_, i, all) => {
    const near = Math.min(BRUSH.smooth, i, all.length - 1 - i)
    let sum = 0
    for (let k = i - near; k <= i + near; k++) sum += all[k]
    return sum / (2 * near + 1)
  })
  const count = drawn.length, at = i => x0 + (first + i + 0.5) * cell
  const slope = (x, near = 4, edge = drawn) => {
    const i = Math.min(count - 1, Math.max(0, Math.round((x - at(0)) / cell))), a = Math.max(0, i - near), b = Math.min(count - 1, i + near)
    return (edge[b] - edge[a]) / ((b - a) * cell)
  }
  const top = (x, edge = drawn) => {
    const u = (x - at(0)) / cell, i = Math.floor(u)
    if (u <= 0) return edge[0] + (x - at(0)) * slope(at(0), 4, edge)
    if (i >= count - 1) return edge.at(-1) + (x - at(count - 1)) * slope(at(count - 1), 4, edge)
    return lerp(edge[i], edge[i + 1], u - i)
  }
  const thick = rows.map((row, i) => row[1] / Math.hypot(1, slope(x0 + (i + 0.5) * cell)))
  const heel = x0 + (thick.reduce((best, t, i) => i >= n / 3 && t > thick[best] ? i : best, Math.ceil(n / 3)) + 0.5) * cell
  // A stroke that ends in a cut keeps the cut as wide as it was.
  const body = Math.max(...thick.slice(-Math.round(BRUSH.end * n)))
  let cut = 0
  if (level !== null) while (thick[n - 1 - cut] < BRUSH.full * body) cut++
  cut *= cell; right -= cut
  const span = right - from, wide = xr - cut - x0, stretch = span / wide, share = (heel - x0) / wide
  const to = Math.max(share, lerp(share, BRUSH.heel, Math.min(1, Math.max(0, (stretch - 1) / BRUSH.moved)))), late = (1 - to) / (1 - share)
  const across = x => {
    const u = (x - x0) / wide
    if (u >= 1) return right + x - x0 - wide
    if (u >= share) return right - (1 - u) / (1 - share) * (1 - to) * span
    const t = u / share
    return from + span * (t <= 0 ? u : share * t * (1 - t) * (1 - t) + to * t * t * (3 - 2 * t) - share * late * t * t * (1 - t))
  }
  const y0 = drawn[0]
  // A face whose ㇏ ends level comes round to that slope along its way.
  const goal = drawn.slice()
  if (level !== null) for (let i = 1; i < count; i++) goal[i] = goal[i - 1] + lerp(drawn[i] - drawn[i - 1], level * stretch * cell, (i / (count - 1)) ** BRUSH.settle)
  // A point hangs from the edge above it, or stands square to it where the edge comes down steeply. A stroke
  // of even weight comes round to standing square, and one no other is joined to (`alone`) does all along.
  const line = measured(drawn.map((y, i) => [at(i), y]))
  let fall = 1, map
  for (let i = 0; i < 12; i++) {
    map = (x, y) => {
      const laid = ([x, y]) => {
        const X = across(x), own = x0 + (X - from) / stretch, was = slope(x, BRUSH.slope), is = slope(own, BRUSH.slope, goal) * fall / stretch
        const turned = Math.atan(is) - Math.atan(was)
        return { X, Y: y0 + (top(own, goal) - y0) * fall, hung: (top(x) - y) * Math.hypot(1, is) / Math.hypot(1, was), was, ux: Math.cos(turned), uy: Math.sin(turned) }
      }
      const [ex, ey] = pointAt(line, Math.max(capped ? 0 : -Infinity, against(line, x, y)[0])), square = laid([ex, ey]), under = laid([x, y])
      const [flat, steep] = BRUSH.steep, eased = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
      const w = alone ? 1 : Math.max(eased((-square.was - flat) / (steep - flat)), capped && eased(2 - (x - x0) / capped), level === null ? 0 : eased((x - x0) / wide / BRUSH.even - 0.5))
      const dx = x - ex, dy = y - ey, to = [square.X + dx * square.ux - dy * square.uy, square.Y + dx * square.uy + dy * square.ux]
      const [ux, uy] = unit([lerp(under.ux, square.ux, w), lerp(under.uy, square.uy, w)])
      return [lerp(under.X, to[0], w), lerp(under.Y - under.hung, to[1], w), ux, uy]
    }
    const reached = Math.min(...points.map(([x, y]) => map(x, y)[1]))
    fall *= (y0 - low) / (y0 - reached)
  }
  if (level === null) return map
  // A head that starts within another stroke leans with the edge and still reaches as high.
  const short = Math.max(0, Math.max(...points.map(q => q[1])) - Math.max(...points.map(([x, y]) => map(x, y)[1])))
  return (x, y) => {
    const [X, Y, ux, uy] = map(x, y)
    return [X, Y + short * Math.min(1, Math.max(0, 1 - (X - from) / span)) ** 3, ux, uy]
  }
}
