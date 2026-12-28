import { fill, groupRings, pointsBox, union } from './geometry.js'

// calibrate-columns: upper quartile of the tenth-percentile clearance, and lower
// quartile of the nearest clearance, as fractions of a native pair's visible width.
/** @type {Record<string, number[]>} */
export const columnClearance = {
  sans: [0.084, 0.016],
  serif: [0.088, 0.011],
  fangsong: [0.080, 0.016],
  regular: [0.104, 0.024],
  'pen-writing': [0.096, 0.028],
  woodblock: [0.120, 0.027],
}
const size = 250, maxStretch = 1.06

/** Settle independently placed columns after their final stroke weights are known.
 * @param {any[][][]} rows @param {any[]} parts @param {string} style @param {number} [least] */
export function settleColumns(rows, parts, style, least = 0) {
  if (!rows.length || parts.some(p => p.cut)) return
  const widths = new Map(parts.map(p => [p, p.target[2] - p.target[0]]))
  for (const groups of rows) {
    let run = []
    for (let i = 1; i <= groups.length; i++) {
      const pair = i < groups.length && columnPair(groups[i - 1], groups[i], widths, columnClearance[style], least)
      if (pair) run.push(pair)
      else if (run.length) {
        fitRun(groups.slice(i - run.length - 1, i), run, widths)
        run = []
      }
    }
  }
}

/** @param {any[]} left @param {any[]} right @param {Map<any, number>} widths @param {number[]} clearance @param {number} least */
function columnPair(left, right, widths, [broad, nearest], least) {
  const parts = [...left, ...right]
  /** @param {any[]} group */
  // A bar measured only for its length (`lengthOnly`) is spaced like any stroke.
  const unsharedBalance = group => {
    const counts = new Map()
    for (const p of group) if (p.balanceBox && !p.lengthOnly) counts.set(p.balanceBox, (counts.get(p.balanceBox) ?? 0) + 1)
    return group.some(p => p.balanceBox && !p.lengthOnly && (counts.get(p.balanceBox) ?? 0) < 2)
  }
  if (!left.length || !right.length || unsharedBalance(left) || unsharedBalance(right) || parts.some(p => !widths.has(p) || p.fixed || p.cut || p.flips ||
    p.nativeAspect || p.weightLimit || p.finishOutline || p.empty !== undefined || p.operandOnly)) return
  // Two cuts from one native character already share its designed spacing.
  if (/^(learned|host|teacher) /.test(parts[0].origin) && parts.every(p => p.origin === parts[0].origin)) return
  const rings = [left, right].map(group => groupRings(group, 24))
  if (!rings.every(group => group.length)) return
  const boxes = rings.map(group => union(group.map(pointsBox)))
  const [l, r] = boxes, frame = union(boxes), width = frame[2] - frame[0]
  if (!(width > 0 && frame[3] > frame[1] && l[0] < r[0] && l[2] < r[2])) return
  const [a, b] = rings.map(group => fill(group, size, frame)), gaps = []
  const occupied = [0, 0], split = [0, 0]
  for (let y = 0; y < size; y++) {
    const base = y * size, end = base + size
    const fa = a.indexOf(1, base), la = fa >= 0 && fa < end ? a.lastIndexOf(1, end - 1) : -1
    if (la >= base) {
      occupied[0]++
      const white = a.indexOf(0, fa)
      if (white >= 0 && white < la) split[0]++
    }
    const fb = b.indexOf(1, base), lb = fb >= 0 && fb < end ? b.lastIndexOf(1, end - 1) : -1
    if (lb >= base) {
      occupied[1]++
      const white = b.indexOf(0, fb)
      if (white >= 0 && white < lb) split[1]++
    }
    if (la >= base && fb >= base && fb < end) gaps.push((fb - la) / size)
  }
  // A lone upright or diagonal would spend the added width on its stroke. Track
  // which columns have white space between strokes on at least 1/4 of their rows,
  // and only expand those columns (translating single-stroke columns unchanged).
  const counters = split.map((n, i) => 4 * n >= occupied[i])
  if (gaps.length < 5 || !counters.some(Boolean)) return
  gaps.sort((a, b) => a - b)
  const floor = least > 0 ? Math.max(width * nearest, least + width / size) : width * nearest
  const distance = Math.min(width * (gaps[Math.floor(gaps.length / 10)] - broad), width * gaps[0] - floor)
  if (distance > 0) return { boxes, distance, counters }
}

/** Remove the excess at adjacent seams together, then restore the row's original
 * ink width. Columns without internal counters translate unchanged while counter-bearing
 * columns absorb the expansion within `maxStretch`.
 * @param {any[][]} groups @param {any[]} seams @param {Map<any, number>} widths */
function fitRun(groups, seams, widths) {
  const boxes = [seams[0].boxes[0], ...seams.map(s => s.boxes[1])]
  const stretchable = [seams[0].counters[0], ...seams.map(s => s.counters[1])]
  for (let i = 0; i < seams.length; i++) {
    stretchable[i] = stretchable[i] && seams[i].counters[0]
    stretchable[i + 1] = stretchable[i + 1] && seams[i].counters[1]
  }
  const left = boxes[0][0], right = boxes.at(-1)[2], width = right - left
  const total = seams.reduce((sum, seam) => sum + seam.distance, 0)
  if (stretchable.every(Boolean)) {
    let scale = 1, offset = 0
    for (const [i, group] of groups.entries()) {
      // An overhang may reach beyond the last shared scanline. Keep it within both edges.
      if (offset > 0) scale = Math.min(scale, (boxes[i][0] - left) / offset)
      if (total > offset) scale = Math.min(scale, (right - boxes[i][2]) / (total - offset))
      for (const p of group) {
        const current = p.target[2] - p.target[0], original = widths.get(p) ?? 0
        if (!(original > 0)) return
        scale = Math.min(scale, width / total * (1 - current / (original * maxStretch)))
      }
      offset += seams[i]?.distance ?? 0
    }
    if (!(scale > 0)) return
    const stretch = width / (width - scale * total)
    offset = 0
    for (const [i, group] of groups.entries()) {
      for (const p of group) {
        const [x0, y0, x1, y1] = p.target
        p.target = [left + (x0 - left - offset) * stretch, y0, left + (x1 - left - offset) * stretch, y1]
      }
      offset += scale * (seams[i]?.distance ?? 0)
    }
    return
  }
  const colWidths = boxes.map(b => b[2] - b[0])
  const flexSpan = colWidths.reduce((sum, w, i) => sum + (stretchable[i] ? w : 0), 0)
  if (!(flexSpan > 0 && total > 0)) return
  let scale = 1, flexBefore = 0, distBefore = 0
  for (const [i, group] of groups.entries()) {
    const w = colWidths[i], flexAfter = flexBefore + (stretchable[i] ? w : 0)
    const dLeft = total * (flexBefore / flexSpan) - distBefore
    const dRight = total * (flexAfter / flexSpan) - distBefore
    if (dLeft < 0) scale = Math.min(scale, (boxes[i][0] - left) / (-dLeft))
    if (dRight > 0) scale = Math.min(scale, (right - boxes[i][2]) / dRight)
    if (stretchable[i]) {
      for (const p of group) {
        const current = p.target[2] - p.target[0], original = widths.get(p) ?? 0
        if (!(original > 0 && current > 0)) return
        scale = Math.min(scale, flexSpan / total * (original * maxStretch / current - 1))
      }
    }
    flexBefore = flexAfter
    distBefore += seams[i]?.distance ?? 0
  }
  if (!(scale > 0)) return
  const stretch = 1 + scale * total / flexSpan
  let newLeft = left, prevRight = left
  for (const [i, group] of groups.entries()) {
    const box = boxes[i], w = colWidths[i]
    if (i > 0) newLeft = prevRight + (box[0] - boxes[i - 1][2]) - scale * seams[i - 1].distance
    const factor = stretchable[i] ? stretch : 1
    prevRight = newLeft + w * factor
    if (!stretchable[i] && newLeft === box[0]) continue
    for (const p of group) {
      const [x0, y0, x1, y1] = p.target
      p.target = [newLeft + (x0 - box[0]) * factor, y0, newLeft + (x1 - box[0]) * factor, y1]
    }
  }
}
