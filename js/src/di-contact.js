import { derived, groupRings, mapped, partInk, partOf, placed, pointsBox, union } from './geometry.js'
import { fitStrokeSpans } from './host-chain.js'
import { outlineDigest } from './sha256.js'
import { reconnectStroke } from './stroke-donors.js'
import cut from './di-contact.json' with { type: 'json' }

/** @param {string} key */
export function diContact(key) {
  if (key === '⿳亠丷⿵[@ct]冂古' || key === '⿳亠丷⿵[@c:1000]冂古') return true
  if (key === '⿳亠丷⿵[@c0]冂古' || key === '⿳亠丷⿵[@c:0000]冂古') return false
  return null
}

/** Zhuque has 啇 only inside compounds. Cut the four leaves from 滴 and
 * open the spaces between uprights to let the right side stand alone.
 * @param {import('./compose.js').Composer} composer @param {string} key @param {any[]} parts */
export function fitDiContact(composer, key, parts) {
  const attached = diContact(key)
  if (attached === null || composer.exclude.size || parts.length !== 4) return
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
  const before = union(groupRings(parts, 32).map(pointsBox))
  const height = glyph.box[3] - glyph.box[1]
  const width = height * (before[2] - before[0]) / (before[3] - before[1])
  const spread = (width - (glyph.box[2] - glyph.box[0])) / 4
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
  const layers = [[0, 1], [2, 3], [4], [5, 6]].map(indices => {
    const piece = derived(glyph, indices.map(i => wide[i]))
    return placed(piece, piece.box, piece.box, partInk(piece), 'cut 滴')
  })
  const after = union(groupRings(layers, 32).map(pointsBox))
  layers.forEach((p, i) => { p.target = mapped(p.target, after, before); parts[i] = p })
}
