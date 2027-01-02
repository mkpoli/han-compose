import { derived, groupRings, mapped, partInk, partOf, placed, pointsBox, union } from './geometry.js'
import data from './hand-frames.json' with { type: 'json' }
import { outlineDigest } from './sha256.js'
import { reconnectStroke } from './stroke-donors.js'

/**
 * @typedef {(number | number[][])[]} Spans
 * @typedef {{digest: string, inside: Spans, stem?: Spans, hand: Spans}} Cut
 * @typedef {{hosts: Record<string, string>, cuts: Record<string, Record<string, Cut>>, fit: Record<string, Record<string, number[]>>}} Plan
 */
const plan = /** @type {Plan} */ (/** @type {unknown} */ (data))

// 冇 contains 冂 or ⺆. The curved 𠘨 is the outside of 風 (see CORNER_FRAMES).
/** @param {any} tree */
function interior(tree) {
  if (tree?.note || tree?.ga || !Array.isArray(tree) || tree[0] !== '⿸' || tree[1] !== '𠂇') return null
  const x = tree[2]
  if (typeof x === 'string') return Array.from(x).length === 1 ? x : null
  return !x?.note && !x?.ga && Array.isArray(x) && x[0] === '⿰' && x[1] === '丨' && x[2] === '子' ? '⿰丨子' : null
}

/** @param {any} tree @param {string} style */
export function handSources(tree, style) {
  const child = interior(tree)
  if (!child) return []
  if (Object.hasOwn(plan.hosts, child)) return [plan.hosts[child]]
  if (child === '𠘨') return ['冇', plan.cuts[style]?.風 ? '風' : child]
  return [['日', '田', '目'].includes(child) ? '右' : '有', child]
}

/** @param {any[]} group */
const visible = group => union(groupRings(group, 32).map(pointsBox))

/** Fit the two strokes of 𠂇 and the part they hold to the original ink bounds.
 * @param {import('./compose.js').Composer} composer @param {any} tree @param {any[]} parts */
export function fitHand(composer, tree, parts) {
  const style = composer.fontStyle
  const [host, donor] = handSources(tree, style)
  if (!host || composer.exclude.size || parts.length < 2 || parts.some(p => p.fixed || p.cut || p.flips ||
      p.empty !== undefined || p.rccGroup || p.leafParts || !p.part.contours.length)) return
  const cut = plan.cuts[style]?.[host], record = composer.glyphRecord(host)
  /** @param {any} r */
  const primary = r => r?.v === 1 && !r.f && !r.k && !r.bundled
  if (!cut || !primary(record) || outlineDigest(record.p) !== cut.digest) return
  const glyph = partOf(record)
  /** @param {any} part @param {string} source @returns {any} */
  const layer = (part, source) => placed(part, part.box, part.box, partInk(part), 'cut ' + source)
  /** @param {Spans} spans */
  const piece = (spans, from = glyph, name = host) => layer(derived(from, spans.map(c => Array.isArray(c)
    ? reconnectStroke(from.contours, c) : from.contours[c])), name)
  const layers = [piece(cut.hand)]
  if (cut.stem) layers.push(piece(cut.stem))
  let inside = piece(cut.inside)
  if (donor) {
    const r = composer.glyphRecord(donor)
    if (!primary(r) || !r.p?.length) return
    const seat = visible([inside])
    const wind = tree[2] === '𠘨' && donor === '風' && plan.cuts[style].風
    if (wind && outlineDigest(r.p) !== wind.digest) return
    inside = wind ? piece(wind.inside, partOf(r), donor) : layer(partOf(r), donor)
    // Insets from the original opening in font units and shares of the heavy master.
    const fit = plan.fit[tree[2]] ?? plan.fit.default
    const [left, top, right, wx, wy] = fit[style] ?? fit.default
    inside.weight = [wx, wy]
    const source = visible([inside])
    if (!(source[2] > source[0] && source[3] > source[1])) return
    const target = [seat[0] + left, seat[1], seat[2] + right, seat[3] + top]
    // One stroke or a long, narrow part should not stretch to fill the opening.
    if (fit === plan.fit.default) {
      const scale = Math.min(...[0, 1].map(i => (target[i + 2] - target[i]) / (source[i + 2] - source[i])))
      for (const i of [0, 1]) {
        const margin = Math.max(0, target[i + 2] - target[i] - 1.2 * scale * (source[i + 2] - source[i])) / 2
        target[i] += margin
        target[i + 2] -= margin
      }
    }
    inside.target = mapped(inside.target, source, target)
  }
  layers.push(inside)
  const before = visible(parts), after = visible(layers)
  for (const [i, p] of layers.entries()) {
    p.target = mapped(p.target, after, before)
    // Each new layer corresponds to one IDS leaf, even if the original used a ligature.
    p.leaf = i
  }
  parts.splice(0, parts.length, ...layers)
}
