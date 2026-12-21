// @ts-nocheck
import { drawnBox, fill, groupRings, mapped, pointsBox, targetFor, union } from './geometry.js'

const boxOf = parts => union(parts.map(drawnBox))
const move = (parts, from, to) => {
  for (const part of parts) part.target = targetFor(part, mapped(drawnBox(part), from, to))
}

/** A small knife head above 冖 shares the canopy's centre without spanning its roof. */
export function fitCanopyHead(composer, children, groups, region) {
  if (children.length !== 3 || children[0] !== '⺈' || children[1] !== '冖' ||
      ['⺈', '冖'].some(ch => composer.excluded(ch) || composer.forced(ch)) ||
      groups[0].length !== 1 || groups.some(g => !g.length || g.some(p => p.cut || p.flips || p.empty !== undefined)) ||
      !composer.ruleOn('canopy-head')) return
  const head = boxOf(groups[0])
  const body = boxOf(groups[2])
  const width = body[2] - body[0], height = region[3] - region[1], cx = (body[0] + body[2]) / 2
  const w = Math.min(width * 0.46, Math.max(width * 0.38, head[2] - head[0]))
  const h = Math.max(head[3] - head[1], height * 0.20)
  move(groups[0], head, [cx - w / 2, head[3] - h, cx + w / 2, head[3]])
  groups[0][0].sharedFrame = 'canopy-head'
  if (groups[2].some(p => p.sharedFrame === 'bare-hook-row')) {
    const group = Symbol()
    for (const part of groups.flat()) part.canopyGroup = group
  }
}

/** Reserve a readable column for a repeated stack beside the open bay of a bare hook. */
export function fitBareHookRow(composer, node, parts) {
  if (!Array.isArray(node) || node.note || node[0] !== '⿰' || !Array.isArray(node[2]) ||
      node[2].note || node[2][0] !== '⿺' || node[2][1] !== '乚' ||
      !parts.some(p => p.sharedFrame === 'bare-hook-layout')) return
  let stack = node[1]
  if (typeof stack === 'string') {
    if (composer.excluded(stack) || composer.forced(stack)) return
    const sequence = composer.sequenceOf(stack)
    if (!sequence) return
    stack = composer.parse(sequence)
  }
  if (!Array.isArray(stack) || stack.note || stack[0] !== '⿱' ||
      typeof stack[1] !== 'string' || stack[1] !== stack[2] ||
      composer.excluded(stack[1]) || composer.forced(stack[1]) ||
      parts.some(p => p.cut || p.flips || p.empty !== undefined) || !composer.ruleOn('bare-hook-row')) return
  const left = parts.filter(p => p.branch?.[0] === 0), right = parts.filter(p => p.branch?.[0] === 1)
  if (!left.length || !right.length) return
  const a = boxOf(left), b = boxOf(right), all = union([a, b]), width = all[2] - all[0]
  // Three eighths for the repeated column, with the remaining five eighths
  // carrying the stem, its counter and the inter-column breathing room.
  const l = [all[0], a[1], all[0] + width * 0.375, a[3]]
  const r = [all[0] + width * 0.44, b[1], all[2], b[3]]
  move(left, a, l)
  move(right, b, r)
  if (left.length === 2) {
    // Identical operands share one donor so contextual cuts from unrelated
    // hosts cannot give the two halves different stroke weights or terminals.
    const donor = left[0]
    Object.assign(left[1], { part: donor.part, source: donor.source, native: donor.native, origin: donor.origin })
    const mid = (l[1] + l[3]) / 2, gap = (l[3] - l[1]) * 0.035
    move([left[0]], drawnBox(left[0]), [l[0], mid + gap, l[2], l[3]])
    move([left[1]], drawnBox(left[1]), [l[0], l[1], l[2], mid - gap])
  }
  for (const part of left) part.sharedFrame = 'bare-hook-row'
  const group = Symbol()
  for (const part of parts) part.hookRow = group
}

// Median transverse ink runs avoid relying on the direction of a synthetic
// heavy master, which varies between the pen face's native and borrowed cuts.
function strokeWidth(part, axis) {
  const outlines = groupRings([part], 24), box = union(outlines.map(pointsBox)), n = 192
  const mask = fill(outlines, n, box), unit = (box[axis + 2] - box[axis]) / n
  const limit = Math.max(box[2] - box[0], box[3] - box[1]) * 0.28, widths = []
  for (let row = 0; row < n; row++) {
    let start = -1
    for (let column = 0; column <= n; column++) {
      const ink = column < n && mask[axis === 0 ? row * n + column : column * n + row]
      if (ink && start < 0) start = column
      else if (!ink && start >= 0) {
        const width = (column - start) * unit
        if (column - start >= 2 && width < limit) widths.push(width)
        start = -1
      }
    }
  }
  widths.sort((a, b) => a - b)
  return widths[Math.floor(widths.length / 2)] ?? 0
}

function setStrokeWidth(composer, part, axis, goal) {
  const initial = part.weight[axis], width = strokeWidth(part, axis)
  part.weight[axis] = initial + 0.25
  const slope = (strokeWidth(part, axis) - width) / 0.25
  part.weight[axis] = initial
  if (Math.abs(slope) < 1) return
  part.weight[axis] = Math.max(-0.6, Math.min(part.weightLimit?.[axis] ?? composer.C.WEIGHT_GROWTH ?? 1,
    initial + (goal - width) / slope))
}

/** A repeated column and its boxed neighbour retain comparable transverse stems. */
export function balanceHookRows(composer, parts) {
  if (composer.partial) return
  const groups = new Set(parts.map(p => p.hookRow).filter(Boolean))
  for (const group of groups) {
    // The returning hook floor has its own swelling stroke; compare the two
    // upright bodies without flattening that calligraphic contrast.
    const body = parts.filter(p => p.hookRow === group && p.sharedFrame !== 'bare-hook-layout')
    for (const axis of [0, 1]) {
      const widths = body.map(p => strokeWidth(p, axis))
      const low = Math.min(...widths), high = Math.max(...widths)
      if (!(low > 0) || high / low <= 1.2) continue
      const goal = Math.sqrt(low * high)
      for (const part of body) setStrokeWidth(composer, part, axis, goal)
    }
  }
}

/** Bring pen strokes in a canopy and its repeated hook body to a common nib width. */
export function balancePenCanopy(composer, parts) {
  if (composer.partial || composer.fontStyle !== 'pen-writing') return
  const groups = new Set(parts.map(p => p.canopyGroup).filter(Boolean))
  for (const group of groups) balancePenGroup(composer, parts.filter(p => p.canopyGroup === group))
}

function balancePenGroup(composer, parts) {
  const head = parts.find(p => p.sharedFrame === 'canopy-head')
  const frame = parts.find(p => p.sharedFrame === 'bare-hook-layout')
  const inner = frame && parts.find(p => p !== frame && p.hookPair === frame.hookPair)
  if (!head || !inner || !parts.some(p => p.sharedFrame === 'bare-hook-row') ||
      !composer.ruleOn('pen-canopy-weight')) return
  // The compact head and inner leaf bracket the useful nib size. Dense host
  // cuts in the repeated column must not dictate the whole character's weight.
  const goal = Math.sqrt(strokeWidth(head, 1) * strokeWidth(inner, 1))
  if (!(goal > 0)) return
  for (const part of parts) {
    if (part.cut || part.flips || part.empty !== undefined) continue
    for (const axis of [0, 1]) {
      if (axis === 0 && part !== frame && part !== inner && part.sharedFrame !== 'bare-hook-row') continue
      setStrokeWidth(composer, part, axis, goal)
    }
  }
}
