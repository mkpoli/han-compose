import { derived, groupRings, mapped, partInk, partOf, placed, pointsBox, union } from './geometry.js'
import { fitStrokeSpans } from './host-chain.js'
import { outlineDigest } from './sha256.js'
import { reconnectStroke } from './stroke-donors.js'
import cut from './di-contact.json' with { type: 'json' }

/** @param {string} key */
export function diContact(key) {
  const frame = key.startsWith('⿳亠丷') ? key.slice(3) : key
  if (frame === '⿵[@ct]冂古' || frame === '⿵[@c:1000]冂古') return true
  if (frame === '⿵[@c0]冂古' || frame === '⿵[@c:0000]冂古') return false
  return null
}

/** A verified enclosure can stand alone or occupy a complete set of leaves
 * in a larger character. A ligature or a transformation breaks that mapping.
 * @param {import('./compose.js').Composer} composer @param {any} tree @param {any[]} parts
 * @param {(node: any) => string} keyOf */
export function fitContactDonors(composer, tree, parts, keyOf) {
  if (composer.exclude.size || parts.some(p => p.cut || p.flips || p.empty !== undefined)) return
  /** @type {[number, string, number][]} */
  const matches = []
  let leaf = 0
  /** @param {any} node @returns {boolean} */
  function visit(node) {
    if (typeof node === 'string') { leaf++; return true }
    if (node[0] === '⿾' || node[0] === '⿿' || node[0] === '㇯') return false
    const key = node[0] === '⿵' || node[0] === '⿳' ? keyOf(node) : ''
    if (diContact(key) !== null) {
      const count = node[0] === '⿳' ? 4 : 2
      matches.push([leaf, key, count])
      leaf += count
      return true
    }
    return node.slice(1).every(visit)
  }
  if (!visit(tree) || leaf !== parts.length) return
  for (const [first, key, count] of matches) {
    const group = parts.slice(first, first + count)
    fitDiContact(composer, key, group)
    parts.splice(first, count, ...group)
  }
}

/** Zhuque has 啇 only inside compounds. Its lower two leaves also supply
 * 冂 and 古 under other crowns.
 * @param {import('./compose.js').Composer} composer @param {string} key @param {any[]} parts */
export function fitDiContact(composer, key, parts) {
  const attached = diContact(key)
  if (attached === null || composer.exclude.size || parts.length !== (key.startsWith('⿳') ? 4 : 2)) return
  /** @param {'滴' | '古'} ch */
  const native = ch => {
    const r = composer.glyphRecord(ch)
    return r?.v === 1 && !r.f && !r.k && !r.bundled && outlineDigest(r.p) === cut[ch] ? partOf(r) : null
  }
  const di = native('滴')
  if (!di) return
  const c = di.contours, runs = [c[0]]
  if (!attached) {
    const gu = native('古')
    if (!gu) return
    // Fit each master's brush entry to both ends of the open shaft.
    const shaft = reconnectStroke(c, [cut.detached[0]])
    const cap = reconnectStroke([c[0], gu.contours[0]], [cut.detached[1]])
    /** @param {'light'|'heavy'} master */
    const fit = master => {
      const points = cap[master], ends = shaft[master]
      const last = points.length - 2
      return points.map((v, i) => {
        const t = (points[i - i % 2] - points[0]) / (points[last] - points[0])
        if (i % 2 === 0) return ends[ends.length - 2] * (1 - t) + ends[0] * t
        const rise = v - points[1] * (1 - t) - points[last + 1] * t
        return ends[ends.length - 1] * (1 - t) + ends[1] * t + (master === 'heavy' ? 0.29 : 0.36) * rise
      })
    }
    runs.push({ ...cap, light: fit('light'), heavy: fit('heavy') })
  }
  const inner = attached ? reconnectStroke(c, cut.attached)
    : reconnectStroke(runs, [cut.detached[0], [1, 0, runs[1].ops.length - 1]])
  const glyph = derived(di, [reconnectStroke(c, cut.crown), c[6], reconnectStroke(c, cut.right), c[5],
    reconnectStroke(c, cut.frame), inner, c[3]])
  // Keep the tip, 口 and both ends of 一 intact. Lengthen only the shaft
  // above the crossbar, moving its adjacent curve control with the join.
  if (!attached) {
    for (const master of /** @type {const} */ (['light', 'heavy'])) {
      const pts = inner[master], drop = cut.crossbar[master]
      for (const [start, end] of cut.crossbar.ranges) {
        for (let i = start; i < end; i++) pts[i * 2 + 1] -= drop
      }
      pts[cut.crossbar.control * 2 + 1] -= drop / 2
    }
  }
  const before = union(groupRings(parts, 32).map(pointsBox))
  const height = glyph.box[3] - glyph.box[1]
  const source = parts.length === 4 ? glyph : derived(glyph, glyph.contours.slice(4))
  const width = (source.box[3] - source.box[1]) * (before[2] - before[0]) / (before[3] - before[1])
  // The loose dots follow the same limit as their supports in fitStrokeSpans.
  const spread = Math.max((width - (glyph.box[2] - glyph.box[0])) / cut.spans[0].length,
    ...cut.spans[0].map(([lo, hi]) => lo - hi))
  const wide = fitStrokeSpans(glyph, cut.spans, [0, 0, width, height]).contours.slice()
  // Keep the loose dots intact. The slant links two bars which grew by
  // different amounts at its endpoints. Carry its two edges together.
  for (const [i, dx] of [[1, 2 * spread], [2, 2 * spread], [3, spread]]) {
    const dot = glyph.contours[i]
    /** @param {Float64Array} points */
    const move = points => points.map((v, k) => {
      if (i !== 2) return k % 2 ? v : v + dx
      return k % 2 ? v - Math.max(0, (610 - v) * 0.02) : v + dx + (points[k + 1] - 451) * spread / 160
    })
    wide[i] = { ...dot, light: move(dot.light), heavy: move(dot.heavy) }
  }
  const layers = [[0, 1], [2, 3], [4], [5, 6]].slice(-parts.length).map(indices => {
    const piece = derived(glyph, indices.map(i => wide[i]))
    return placed(piece, piece.box, piece.box, partInk(piece), 'cut 滴')
  })
  const after = union(groupRings(layers, 32).map(pointsBox))
  // Leave a narrow column alone if mapping would thin the uprights by over an eighth.
  if (width < (after[2] - after[0]) * 0.875) return
  layers.forEach((p, i) => {
    p.target = mapped(p.target, after, before)
    for (const key of ['leaf', 'leafSpan', 'owner']) if (key in parts[i]) Object.assign(p, { [key]: parts[i][key] })
    parts[i] = p
  })
}
