import { derived, groupRings, mapped, partInk, placed, pointsBox, union } from './geometry.js'
import { FALLING_TOP } from './falling-top.js'
import outlines from '../data/lei-outlines.json' with { type: 'json' }
import { outlineDigest } from './sha256.js'

export const LEI_CROSSING = /^⿱畾⿱[㇒丿]⿻[一㇐]止$/u

/** @param {any[]} parts */
const ink = parts => union(groupRings(parts, 32).map(pointsBox))

/** The wide crossing in 《篇海》 row 70. Read the three fields from 疊, already drawn
 * for a shallow space, and the short slant from 采. The bar spans the full drawing.
 * @param {import('./compose.js').Composer} composer @param {any[]} parts */
export function fitLeiCrossing(composer, parts) {
  if (!parts.length || !composer.hosted || !composer.ruleOn('designed-cuts') || !composer.ruleOn('component-fixes')) return
  if ([...'畾疊采㇒丿一㇐止'].some(ch => composer.excluded(ch) || composer.forced(ch))) return
  if (![...'疊采一止'].every(ch => composer.own(ch))) return
  const host = composer.glyph('疊'), slash = composer.cutStroke(FALLING_TOP)
  const bar = composer.glyph('一'), stop = composer.glyph('止')
  if (!host || !slash || !bar || !stop) return
  const floor = host.box[3] - 0.6 * (host.box[3] - host.box[1])
  const fields = host.contours.filter(/** @param {any} c */ c => pointsBox(c.light)[1] > floor)
  if (!fields.length) return
  // Lift only the head of the stem, leaving the two shorter strokes below the crossing.
  const [left, base, right, top] = stop.box
  const hinge = base + 0.65 * (top - base)
  const body = derived(stop, stop.contours.map(/** @param {any} c */ c => {
    const light = c.light.slice(), heavy = c.heavy.slice()
    for (let i = 1; i < light.length; i += 2) {
      if (light[i - 1] <= left + 0.4 * (right - left)) continue
      const lift = Math.min(0.52 * (top - base), Math.max(0, light[i] - hinge) * 3.5)
      light[i] += lift
      heavy[i] += lift
    }
    return { ...c, light, heavy }
  }))
  const glyphs = [derived(host, fields), slash, bar, body]
  if (glyphs.some(g => g.contours.some(/** @param {any} c */ c => c.foreign || c.kindred))) return
  const expected = /** @type {Record<string, string[]>} */ (outlines)[composer.fontStyle]
  if (!expected || ['疊', '止'].some((ch, i) => outlineDigest(composer.glyphRecord(ch).p) !== expected[i])) return
  const frame = ink(parts)
  const x = composer.fontStyle === 'woodblock' ? 355 : 302
  const h = composer.fontStyle === 'sans' ? 55 : 74
  const seats = [[87, 460, 913, 1000], [x, 337, x + 323, 439],
    [0, 258 - h / 2, 1000, 258 + h / 2], [135, 0, 865, 387]]
  const weights = [[0, 0], [0, 0.22], [0, 0], [0, 1.15]]
  const drawn = glyphs.map((g, i) => {
    const p = placed(g, g.box, g.box, partInk(g), ['host 疊', 'host 采', 'glyph 一', 'glyph 止'][i], composer.weighted ? weights[i] : [0, 0])
    p.target = mapped(p.target, ink([p]), mapped(seats[i], [0, 0, 1000, 1000], frame))
    return { ...p, leaf: i }
  })
  parts.splice(0, parts.length, ...drawn)
}
