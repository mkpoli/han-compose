// @ts-nocheck
import { derived, segments } from './geometry.js'

const caches = [new WeakMap(), new WeakMap()]

// Subdivide both masters at the same parameter on the light master's curve.
function split(points, t) {
  let row = points
  const first = [row[0]], second = [row.at(-1)]
  while (row.length > 1) {
    row = row.slice(1).map(([x, y], i) => [
      row[i][0] + t * (x - row[i][0]), row[i][1] + t * (y - row[i][1]),
    ])
    first.push(row[0])
    second.push(row.at(-1))
  }
  return [first, second.reverse()]
}

function divide(edge, t) {
  const [lo, hi] = split(edge.light, t), [loHeavy, hiHeavy] = split(edge.heavy, t)
  return [{ light: lo, heavy: loHeavy }, { light: hi, heavy: hiHeavy }]
}

// Between coordinate extrema, every vertical scanline crosses a curve at most
// once, and its ink bounds are given by its endpoints.
function extrema(coords) {
  if (coords.length < 3) return []
  const differences = coords.slice(1).map((v, i) => v - coords[i])
  const [c, d, e] = differences
  const a = differences.length === 3 ? c - 2 * d + e : 0
  const b = (d - c) * (differences.length === 3 ? 2 : 1)
  const disc = b * b - 4 * a * c
  if (Math.abs(a) < 1e-10) return b ? [-c / b] : []
  if (disc < 0) return []
  const root = Math.sqrt(disc)
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)]
}

function monotoneEdges(contour) {
  const light = segments(contour.ops, contour.light), heavy = segments(contour.ops, contour.heavy)
  const edges = []
  for (let i = 1; i <= light.length; i++) {
    const from = i - 1, to = i % light.length
    const close = i === light.length
    let edge = { light: [light[from][1].at(-1), ...light[to][1]],
      heavy: [heavy[from][1].at(-1), ...heavy[to][1]] }
    if (close && edge.light[0].every((v, axis) => v === edge.light[1][axis]) &&
        edge.heavy[0].every((v, axis) => v === edge.heavy[1][axis])) continue
    const stops = [0, 1].flatMap(axis => extrema(edge.light.map(p => p[axis])))
      .filter(t => t > 0 && t < 1).sort((a, b) => a - b)
    let previous = 0
    for (const t of stops) {
      if (t - previous < 1e-9) continue
      const [first, rest] = divide(edge, (t - previous) / (1 - previous))
      edges.push(first)
      edge = rest
      previous = t
    }
    edges.push(edge)
  }
  return edges
}

function crossing(edge, x, axis = 0) {
  const points = edge.light, start = points[0][axis], end = points.at(-1)[axis]
  if (!(Math.min(start, end) < x && x < Math.max(start, end))) return null
  if (points.length === 2) return (x - start) / (end - start)
  let a = 0, b = 1
  for (let i = 0; i < 32; i++) {
    const t = (a + b) / 2
    const at = split(points, t)[0].at(-1)[axis]
    if ((at < x) === (start < end)) a = t
    else b = t
  }
  return (a + b) / 2
}

function lowestCrossing(edges, x) {
  let bottom = Infinity
  for (const edge of edges) {
    const point = edge.light[0]
    if (Math.abs(point[0] - x) < 1e-7) bottom = Math.min(bottom, point[1])
    const t = crossing(edge, x)
    if (t !== null) bottom = Math.min(bottom, split(edge.light, t)[0].at(-1)[1])
  }
  return bottom
}

function floorTerminal(outlines, [left, bottom, right, top]) {
  const width = right - left, height = top - bottom
  for (const fraction of [0.78, 0.84, 0.72, 0.88]) {
    const cut = left + fraction * width
    for (const { contour, edges, level } of outlines) {
      if (!level) continue
      const pieces = edges.flatMap(edge => {
        const t = crossing(edge, cut)
        return t === null ? [edge] : divide(edge, t)
      })
      const beyond = pieces.map(({ light }) => (light[0][0] + light.at(-1)[0]) / 2 > cut + 1e-7)
      for (let start = 0; start < pieces.length; start++) {
        if (!beyond[start] || beyond[(start + pieces.length - 1) % pieces.length]) continue
        let end = start, low = Infinity, high = -Infinity, reach = cut
        do {
          const [x, y] = pieces[end].light.at(-1)
          reach = Math.max(reach, x)
          low = Math.min(low, y)
          high = Math.max(high, y)
          end = (end + 1) % pieces.length
        } while (beyond[end])
        const floor = Math.max(pieces[start].light[0][1], pieces[end].light[0][1])
        if (low <= bottom + 0.12 * height && floor <= bottom + 0.23 * height &&
            high <= bottom + 0.50 * height && high >= floor + 0.045 * height && reach >= left + 0.88 * width) {
          return { contour, pieces, start, end, reach, high, floor }
        }
      }
    }
  }
  return null
}

function fitHook(glyph, tip, [left, bottom, right, top], bodyShare = 0.52) {
  const width = right - left, height = top - bottom
  const pressed = x => left + bodyShare * (x - left)
  const shift = right - tip.reach
  const contours = glyph.contours.map(contour => {
    if (contour !== tip.contour) {
      const body = points => points.map((v, i) => i % 2 ? v : pressed(v))
      return { ...contour, light: body(contour.light), heavy: body(contour.heavy) }
    }
    const ops = [], light = [], heavy = []
    // Start where the inner and outer lips of the existing floor separate.
    // A straight extension at each cut joins the unchanged tip to the body.
    for (let j = 0; j < tip.pieces.length; j++) {
      const i = (tip.start + j) % tip.pieces.length, edge = tip.pieces[i]
      const distal = tip.start < tip.end ? i >= tip.start && i < tip.end : i >= tip.start || i < tip.end
      const move = ([x, y]) => [distal ? x + shift : pressed(x), y]
      if (!j || i === tip.end) {
        ops.push([j ? 'L' : 'M', 1, false])
        light.push(...move(edge.light[0]))
        heavy.push(...move(edge.heavy[0]))
      }
      const n = edge.light.length - 1
      ops.push(['LQC'[n - 1], n, false])
      for (let k = 1; k <= n; k++) {
        light.push(...move(edge.light[k]))
        heavy.push(...move(edge.heavy[k]))
      }
    }
    return { ...contour, ops, light: Float64Array.from(light), heavy: Float64Array.from(heavy) }
  })
  return { part: derived(glyph, contours), floor: tip.floor, room: [
    left + width * (bodyShare + 0.035), Math.max(tip.high + 0.025 * height, tip.floor + 0.05 * height),
    right - 0.025 * width, top - 0.035 * height,
  ] }
}

// A bare 乚 already has an open bay. Preserve its stem and bend instead of
// compressing a multi-stroke body into the left half of the frame.
function stemHook(glyph, outlines, tip, [left, bottom, right, top]) {
  const width = right - left, height = top - bottom
  const base = tip.high + 0.025 * height
  const stem = outlines.flatMap(({ edges }) => edges.flatMap(edge => {
    const t = crossing(edge, base, 1)
    const points = [edge.light[0], edge.light.at(-1)]
    const xs = points.filter(p => p[1] >= base).map(p => p[0])
    if (t !== null) xs.push(split(edge.light, t)[0].at(-1)[0])
    return xs
  }))
  const edge = Math.max(left, ...stem)
  if (edge + 0.06 * width >= right || base >= top - 0.035 * height) return null
  return { part: glyph, floor: tip.floor, room: [
    edge + 0.035 * width, base, right - 0.025 * width, top - 0.035 * height,
  ] }
}

export function hookFloor(glyph, stemOnly = false, bodyShare = 0.52) {
  const share = stemOnly ? 0 : Math.round(bodyShare * 100)
  let byShare = caches[Number(stemOnly)].get(glyph)
  if (byShare?.has(share)) return byShare.get(share)
  const outlines = glyph.contours.map(contour => ({ contour, edges: monotoneEdges(contour) }))
  const extrema = outlines.flatMap(({ edges }) => edges.map(edge => edge.light[0]))
  const xs = extrema.map(p => p[0]), ys = extrema.map(p => p[1])
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const [left, bottom, right, top] = box
  for (const outline of outlines) {
    // The baseline of 戈 slopes to the right across this span, whereas the
    // returning floor of 見, 元 and 光 is approximately level in all five faces.
    const y0 = lowestCrossing(outline.edges, left + 0.68 * (right - left))
    const y1 = lowestCrossing(outline.edges, left + 0.81 * (right - left))
    outline.level = Math.abs(y0 - y1) <= 0.028 * (top - bottom)
  }
  const tip = floorTerminal(outlines, box)
  const result = tip && (stemOnly ? stemHook(glyph, outlines, tip, box) : fitHook(glyph, tip, box, share / 100))
  if (!byShare) { byShare = new Map(); caches[Number(stemOnly)].set(glyph, byShare) }
  byShare.set(share, result)
  return result
}

/**
 * `hook` with the stems its body was pressed out of drawn `lift` of the way to the heavy master
 * across x, inside the footprint it had. The bay gives up what the stem beside it grows by.
 * @param {{ part: any, room: number[] }} hook
 * @param {number} lift
 * @param {number} share The share of its width the body was pressed to.
 * @param {number} growth How far the stem beside the bay moves into it.
 */
export function liftHookStems(hook, lift, share, growth) {
  const { part, room } = hook
  // The tip keeps its own width, so its outline is moved no further than the pressed stems'.
  const reach = room[0]
  const moves = part.contours.map(({ light, heavy }) => light.map((x, i) =>
    i % 2 ? 0 : lift * (heavy[i] - x) * (x > reach ? share : 1)))
  const spans = move => {
    let low = Infinity, high = -Infinity
    part.contours.forEach(({ light }, k) => {
      for (let i = 0; i < light.length; i += 2) {
        const x = light[i] + (move ? moves[k][i] : 0)
        low = Math.min(low, x); high = Math.max(high, x)
      }
    })
    return [low, high]
  }
  const [left, right] = spans(false), [low, high] = spans(true)
  const kept = x => left + (x - low) * (right - left) / (high - low)
  const contours = part.contours.map((contour, k) => {
    const light = contour.light.map((x, i) => i % 2 ? x : kept(x + moves[k][i]))
    const heavy = contour.heavy.map((x, i) => i % 2 ? x : light[i] + x - contour.light[i])
    return { ...contour, light, heavy }
  })
  return { ...hook, part: derived(part, contours), room: [room[0] + growth, ...room.slice(1)] }
}
