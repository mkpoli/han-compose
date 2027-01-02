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
  const crown = derived(host, fields)
  if ([crown, slash, bar, stop].some(g =>
    g.contours.some(/** @param {any} c */ c => c.foreign || c.kindred))) return
  const fit = outlines[/** @type {keyof typeof outlines} */ (composer.fontStyle)]
  if (!fit || ['疊', '止'].some((ch, i) => outlineDigest(composer.glyphRecord(ch).p) !== fit.digests[i])) return
  // The prints centre the slash over the stack. Standalone 止 carries its
  // upright to the right, especially in Woodblock.
  const { fieldWidth: width, stemShift: shift, barHeight: h, shaft: cap, shoulder } = fit
  const [left, base, right, top] = stop.box

  const body = derived(stop, stop.contours.map(/** @param {any} c */ c => {
    const light = c.light.slice(), heavy = c.heavy.slice()
    for (let i = 1; i < light.length; i += 2) {
      const x = (light[i - 1] - left) / (right - left)
      // Carry the short arm with its stem. Fade the shift out along the
      // baseline so the two terminals keep their original contours.
      const y = (light[i] - base) / (top - base)
      const alongFoot = Math.min((x - shoulder) / 0.08, (0.84 - x) / 0.16)
      const inset = Math.max(0, Math.min(1, Math.max(alongFoot, (y - 0.18) / 0.22)))
      let dx = -shift * inset
      // Trim the exposed brush tip to the width of its own shaft under ㇒.
      if (cap && y > 0.75) {
        const trim = Math.max(cap[0], Math.min(cap[1], x)) - x
        dx += trim * Math.min(1, (y - 0.75) / 0.1)
      }
      light[i - 1] += dx * (right - left)
      heavy[i - 1] += dx * (right - left)
      if (x <= 0.4) continue
      // The steep Fangsong tip tapers into the slant without flattening.
      const limit = 0.52 + fit.headTaper * (1 - y)
      const lift = Math.min(limit, Math.max(0, y - 0.65) * 3.5) * (top - base)
      light[i] += lift
      heavy[i] += lift
    }
    return { ...c, light, heavy }
  }))
  const glyphs = [crown, slash, bar, body]
  const frame = ink(parts)
  const { slashStart: start, slashHeight: depth } = fit
  const seats = [[500 - width / 2, 449, 500 + width / 2, 1000], [start, 431 - depth, start + 306, 431],
    [0, 266 - h / 2, 1000, 266 + h / 2], [135, 0, 865, 382]]
  const weights = [[0, 0], [0, 0.35], [0, 0], [0, fit.stopWeight]]
  const drawn = glyphs.map((g, i) => {
    const p = placed(g, g.box, g.box, partInk(g), ['host 疊', 'host 采', 'glyph 一', 'glyph 止'][i], composer.weighted ? weights[i] : [0, 0])
    p.target = mapped(p.target, ink([p]), mapped(seats[i], [0, 0, 1000, 1000], frame))
    return { ...p, leaf: i }
  })
  parts.splice(0, parts.length, ...drawn)
}
