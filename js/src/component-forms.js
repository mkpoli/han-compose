// @ts-nocheck
// Shape-specific font-derived forms. Keep the caller's IDS; encoded counterparts can vary by region.
import { containsRateForm } from './rate-forms.js'
import generated from './component-forms.json' with { type: 'json' }
import overrides from './component-forms-overrides.json' with { type: 'json' }
import inwardGrass from './inward-grass-forms.json' with { type: 'json' }
import splitGrass from './split-grass-forms.json' with { type: 'json' }
import { tianFamily } from './variants.js'
import tianForms from './tian-forms.json' with { type: 'json' }
import dotForms from './ucv-dot-forms.json' with { type: 'json' }
import feiForms from './fei-forms.json' with { type: 'json' }
import muNet from './mu-net-forms.json' with { type: 'json' }
import yaoNumbered from './yao-numbered.json' with { type: 'json' }
import waterStrokeRow from './water-stroke-row.json' with { type: 'json' }
import numbered from '../data/numbered-forms.json' with { type: 'json' }
import { joinedComponentForm } from './constructs.js'
import waterEnclosure from './water-enclosure.json' with { type: 'json' }
import yeMinusYi from './ye-minus-yi-forms.json' with { type: 'json' }
import kouPieForms from './kou-pie-forms.json' with { type: 'json' }
import hookedCliffForms from './hooked-cliff-forms.json' with { type: 'json' }
import shuBottomForms from './shu-bottom-forms.json' with { type: 'json' }
import jiuOpenForms from './jiu-open-forms.json' with { type: 'json' }
import pieNetForms from './pie-net-forms.json' with { type: 'json' }
import dingTopForms from './ding-top-forms.json' with { type: 'json' }
import u26222Fangsong from './u26222-fangsong.json' with { type: 'json' }
import u322c4Forms from './u322c4-forms.json' with { type: 'json' }
import wuMinusGunForms from './wu-minus-gun-forms.json' with { type: 'json' }
import openKouChongForms from './open-kou-chong-forms.json' with { type: 'json' }
import slantedShanForms from './slanted-shan-forms.json' with { type: 'json' }
import gateJambForms from './gate-jamb-forms.json' with { type: 'json' }
import shiSurroundForms from './shi-surround-forms.json' with { type: 'json' }
import constants from './constants.json' with { type: 'json' }
import { EM_BOX, WINDING, commands, derived, makePart, mapped, partInk, placed, pointsBox, raster, svgPath, union, windingOf, wound } from './geometry.js'
import { isCustom } from './tree.js'

const mergeByStyle = (a = {}, b = {}) => Object.fromEntries(
  [...new Set([...Object.keys(a), ...Object.keys(b)])].map(style => [style,
    Array.isArray(a[style]) || Array.isArray(b[style])
      ? [...(a[style] ?? []), ...(b[style] ?? [])]
      : { ...a[style], ...b[style] }]))

// Forms cut by hand from TW-Kai and the components every face draws from them, outside the
// generated Noto and brush forms.
const data = {
  ...generated,
  forms: mergeByStyle(generated.forms, overrides.forms),
  native: mergeByStyle(generated.native, overrides.native),
  sources: { ...generated.sources, ...overrides.sources },
  donors: mergeByStyle(generated.donors, overrides.donors),
  force: mergeByStyle(generated.force, overrides.force),
  replace: mergeByStyle(generated.replace, overrides.replace),
}
const formOf = groups => {
  const parts = groups.map(group => makePart(group.map(([ops, points, heavy]) => ({ ops: commands(ops), light: points, heavy: heavy ?? points }))))
  // A form's groups were cut from one glyph: its outermost contour winds them all alike, and a
  // group that is a counter stays opposite the groups it sits in.
  const back = windingOf(parts.flatMap(part => part.contours.map(c => c.light)))
  if (back && back !== WINDING) for (const part of parts) part.reverse = true
  return { parts, frame: union(parts.map(p => p.box)), ink: parts.reduce((n, p) => n + partInk(p), 0) }
}
// A `native` form gives a description its parts and nothing else: an encoded character that holds it
// keeps its own glyph, and the layout reads what the export records of the description.
const styles = Object.fromEntries(Object.entries(data.forms).map(([style, forms]) => [style,
  new Map(Object.entries(forms).map(([text, groups]) => {
    const raw = data.donors?.[style]?.[text]
    const donors = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : undefined
    return [text, { ...formOf(groups), native: data.native?.[style]?.includes(text) ?? false, ...(donors ? { donors } : {}) }]
  }))]))
for (const [style, groups] of Object.entries(splitGrass)) (styles[style] ??= new Map()).set('⺿', formOf(groups))
for (const [style, groups] of Object.entries(inwardGrass)) (styles[style] ??= new Map()).set('⻀', formOf(groups))
// In 𭑈 the second 天 reaches under the first by 14% of a half-cell. Its
// placement includes that overhang, so the editor can select the entire sweep.
const tianOverhang = 0.14

function pairedTian(part, frame, left, longer) {
  const [x0, y0, x1, y1] = frame
  const w = x1 - x0, h = y1 - y0
  // Across the six faces the two inner horizontal ends lie above these guides.
  // Measure each terminal before extending the bar, keeping its serif intact.
  const join = 0.49, top = 0.78
  const inset = [1, 1]
  for (const { light } of part.contours) {
    for (let i = 0; i < light.length; i += 2) {
      const y = (light[i + 1] - y0) / h
      if (y < join) continue
      const bar = y > top ? 0 : 1
      const distance = left ? x1 - light[i] : light[i] - x0
      inset[bar] = Math.min(inset[bar], distance / w)
    }
  }
  // Clearances from the centre line in half-cell units, top then middle.
  const shifts = [longer ? 0.022 : 0.07, 0.032].map((gap, bar) =>
    left ? inset[bar] - gap : (gap + tianOverhang) / (1 + tianOverhang) - inset[bar])
  const contours = part.contours.map(contour => {
    const points = contour.light.slice()
    for (let i = 0; i < points.length; i += 2) {
      const x = (points[i] - x0) / w, y = (points[i + 1] - y0) / h
      if (y >= join) {
        const reach = left ? x - 0.55 : 0.34 - x
        points[i] += shifts[y > top ? 0 : 1] * Math.max(0, Math.min(1, reach / 0.13)) * w
      }
    }
    return { ...contour, light: points, heavy: points }
  })
  return derived(part, contours, frame)
}

// Each 天 is a single operand, including when the two lengths occur side by side.
for (const [style, lengths] of Object.entries(tianForms)) {
  for (const { id, text, aliases = [] } of tianFamily.forms) {
    const donors = style === 'regular' && id === 'longer' ? ['天', '不'] : ['天']
    const form = { ...formOf([lengths[id]]), atomic: true, donors }
    const left = formOf([lengths.beforeTian[id]]).parts[0]
    form.beforeTian = pairedTian(left, form.frame, true, id === 'longer')
    form.afterTian = pairedTian(form.parts[0], form.frame, false, id === 'longer')
    for (const key of [text, ...aliases]) styles[style].set(key, form)
  }
}
// Adobe-Japan1 and Hanyo-Denshi register each of the two dot orientations.
for (const [style, characters] of Object.entries(dotForms.dots)) {
  for (const [char, pair] of Object.entries(characters)) {
    pair.forEach((contours, i) => {
      const form = { ...formOf([contours]), atomic: true }
      for (const selector of [0xE0100 + i, 0xE0102 + i]) {
        (styles[style] ??= new Map()).set(char + String.fromCodePoint(selector), form)
      }
    })
  }
}
// Whole-character fits for composed IDS. Leave operand-based layouts to the normal renderer.
for (const [style, sequences] of Object.entries(dotForms.ids)) {
  for (const [sequence, contours] of Object.entries(sequences)) {
    styles[style].set(sequence, formOf([contours]))
  }
}
// Move the start of the bar to the right edge of 丿, preserving the bend and marks.
function flightRow(wing, join) {
  const [start, , end] = union(wing.map(([, points]) => pointsBox(points)))
  const middle = (start + end) / 2
  return wing.map(([ops, points]) => [ops, points.map((v, i) =>
    i % 2 || v >= middle ? v : v + (join - start) * (middle - v) / (middle - start))])
}
// Fit the shared outlines before grouping them by IDS leaf. All three
// readings beside 番 share the same positions for 番, 于 and the wing.
function fitFlightStroke(contours, [l, b, r, t]) {
  const [x0, y0, x1, y1] = union(contours.map(([, points]) => pointsBox(points)))
  const sx = (r - l) / (x1 - x0)
  const sy = (t - b) / (y1 - y0)
  return contours.map(([ops, points]) => [ops, points.map((v, i) =>
    i % 2 ? b + (v - y0) * sy : l + (v - x0) * sx)])
}
for (const [style, { single, row, bare }] of Object.entries(feiForms.forms)) {
  const map = styles[style] ??= new Map()
  map.set('⿰丿飞', {
    ...formOf([bare.lower, flightRow(bare.wing, bare.join)]), rootBox: bare.box, donors: ['九', '飞'],
  })
  for (const [prefix, form] of [['', single], ['⿰番', row]]) {
    const { boxes, strokeBoxes } = form
    const strokes = strokeBoxes
      ? form.strokes.map((group, i) => fitFlightStroke(group, strokeBoxes[i]))
      : form.strokes
    const fan = prefix ? [strokes[0]] : []
    const [ding, bar, sweep, bend, slash, dot] = strokes.slice(fan.length)
    const yu = [...ding, ...bar]
    const wing = [...bend, ...slash, ...dot]
    const donors = ['丁', style === 'regular' ? '于' : '二', '飞']
    if (prefix) donors.push(style === 'fangsong' ? '番' : '飜')
    // Beside 番 both sweeps follow the same lower curve, cut from 飜 or 九.
    const lowerDonors = prefix && (style === 'sans' || style === 'serif') ? donors : [...donors, '九']
    map.set(prefix + '⿻于⿰丿飞', {
      ...formOf([...fan, yu, form.lower, flightRow(wing, form.join)]),
      rootBox: boxes[0], donors: lowerDonors,
    })
    // In the connected spellings of 飛 the longer sweep reaches the middle bar.
    const connected = (groups, rootBox) => ({
      ...formOf([...fan, ...groups]), donors: prefix ? lowerDonors : [...donors, '丿'], rootBox,
    })
    map.set(prefix + '⿻丁⿻丆飞', connected([ding, [...bar, ...sweep], wing], boxes[1]))
    const jiu = connected([yu, [...sweep, ...bend], slash, dot], boxes[2])
    map.set(prefix + '⿻于⿷九⿱丿丶', jiu)
    map.set(prefix + '⿻于⿺九⿱丿丶', jiu)
  }
}
// The manuscript's water, enclosing 木 and net. Both descriptions share the same outlines.
for (const [style, groups] of Object.entries(muNet)) {
  const form = formOf(groups)
  const map = styles[style] ??= new Map()
  map.set('⿰氵⿺木罒', form)
  const [water, wood, net] = groups
  map.set('⿺沐罒', formOf([[...water, ...wood], net]))
}
// 潮語十五音: the bends sit above the sweeping foot of 水. Zhuque supplies both bends from 巛.
for (const [style, groups] of Object.entries(waterEnclosure)) (styles[style] ??= new Map()).set('⿺水巜', { ...formOf(groups), donors: ['水', style === 'fangsong' ? '巛' : '巜'] })
// 业 less its bottom 一, cut from each face's own 业 so ㇯业一 and ⿱㇯业一冖 keep 丶丨丨丶.
for (const [style, groups] of Object.entries(yeMinusYi)) (styles[style] ??= new Map()).set('㇯业一', { ...formOf(groups), donors: ['业'] })
// ⿻口丿 (史 less 乀) and ⿸⿻口丿乚 (免 less ⺈), cut from each face's native glyphs.
for (const [style, groups] of Object.entries(kouPieForms['⿻口丿'])) {
  const form = { ...formOf(groups), donors: ['史'] }
  ;(styles[style] ??= new Map()).set('⿻口丿', form)
  styles[style].set('⿻丿口', form)
}
for (const [style, groups] of Object.entries(kouPieForms['⿸⿻口丿乚'])) {
  const form = { ...formOf(groups), donors: ['免'] }
  ;(styles[style] ??= new Map()).set('⿸⿻口丿乚', form)
  styles[style].set('⿸⿻丿口乚', form)
}
// {84} (厂 with hooked stroke: ㇯㇯虍⺊七) and {13} (outside of 虍: ㇯虍七 / ⿱⺊{84}), cut from each face's 虍.
for (const [style, groups] of Object.entries(hookedCliffForms['{84}'])) {
  const form = { ...formOf(groups), donors: ['虍', '皮'] }
  const map = styles[style] ??= new Map()
  for (const key of ['{84}', '&CDP-88E2;', '&X-00083;', '#(-乛丿)']) map.set(key, form)
}
for (const [style, groups] of Object.entries(hookedCliffForms['{13}'])) {
  const form = { ...formOf(groups), donors: ['虍'] }
  const map = styles[style] ??= new Map()
  for (const key of ['{13}', '&GT-K00880;', '&X-00013;']) map.set(key, form)
}
for (const [style, groups] of Object.entries(hookedCliffForms['⿱⺊{84}'])) {
  const form = { ...formOf(groups), donors: ['虍'] }
  const map = styles[style] ??= new Map()
  for (const key of ['⿱⺊{84}', '⿱⺊&CDP-88E2;', '⿱⺊&X-00083;', '⿱⺊#(-乛丿)']) map.set(key, form)
}
// {16} (bottom of 鼠: ⿲𠄌⺀⿲𠄌⺀㇂ / &CDP-8D46; / &X-00016; / ㇯鼠臼), cut from each face's 鼠.
for (const [style, groups] of Object.entries(shuBottomForms)) {
  const form = { ...formOf(groups), donors: ['鼠'] }
  const map = styles[style] ??= new Map()
  for (const key of ['{16}', '&CDP-8D46;', '&X-00016;', '⿲𠄌⺀⿲𠄌⺀㇂', '㇯鼠臼']) map.set(key, form)
}
// Open-bottom 𦥑 (U+26951) for the four non-Noto faces, avoiding foreign fallbacks and closed-bottom hosts.
for (const [style, groups] of Object.entries(jiuOpenForms)) {
  const donors = style === 'woodblock' ? ['鼠'] : style === 'fangsong' ? ['臼'] : ['𦥑']
  const rootBox = style === 'woodblock' ? [140, -60, 860, 820] : undefined
  ;(styles[style] ??= new Map()).set('𦥑', { ...formOf(groups), donors, ...(rootBox ? { rootBox } : {}) })
}
// 2-part grouped crown ⿱丿罒 / ⿱㇒罒 (top of 衆/𫤘/𤉱/𦭾), built from each face's native 眾 罒 and 自/白 丿.
for (const [style, groups] of Object.entries(pieNetForms)) {
  const donors = style === 'sans' || style === 'serif' ? ['眾', '自'] : ['眾', '白']
  const form = { ...formOf(groups), donors, rootBox: [140, 140, 860, 760] }
  const map = styles[style] ??= new Map()
  map.set('⿱丿罒', form)
  map.set('⿱㇒罒', form)
}
// ⿱丆X for the parts X with a level bar at the top (𮕜 is ⿱丆皿): 丆 with the short sweep of each face's 百,
// standing on X (`scripts/build-ding-top.mjs`).
const KEPT = new Set('百面頁而靣')
for (const [style, entries] of Object.entries(dingTopForms)) for (const [text, { box, parts, donors, name, glyph }] of Object.entries(entries)) {
  // These keep the glyph a face draws them with; the form draws the two parts where they are told apart.
  const form = { ...formOf(parts), donors, yields: true, rootBox: box, native: KEPT.has(glyph), kept: KEPT.has(glyph) ? glyph : null }, map = styles[style] ??= new Map()
  map.set(text, form)
  if (name) map.set(name, form)
}
// Fangsong 𦈢 (U+26222) lifted from native 卸 (c0), avoiding scattered 午+一+𠃊 decomposition (#872).
for (const [style, groups] of Object.entries(u26222Fangsong)) {
  ;(styles[style] ??= new Map()).set('𦈢', { ...formOf(groups), atomic: true, donors: ['卸'], rootBox: [140, -60, 860, 820] })
}
// Regular and Fangsong 𲋄 (U+322C4, normalized from {35} / &X-00035;) lifted from native 𠖵 right contour,
// replacing Regular's missing glyph and Fangsong's non-crossing 几+二 glyph.
for (const [style, groups] of Object.entries(u322c4Forms)) {
  ;(styles[style] ??= new Map()).set('𲋄', { ...formOf(groups), atomic: true, donors: ['𠖵'], rootBox: [140, -60, 860, 820] })
}
// ㇯巫丨: 巫 without its central vertical across all six faces.
for (const [style, groups] of Object.entries(wuMinusGunForms)) {
  ;(styles[style] ??= new Map()).set('㇯巫丨', { ...formOf(groups), atomic: true, donors: ['巫'], rootBox: constants.face })
}
// Slanted 山 (斜山): left-side rising-base 山 cut from native 屿 (sans/serif) or 岐 (brush/woodblock).
for (const [style, groups] of Object.entries(slantedShanForms)) {
  const donor = style === 'sans' || style === 'serif' ? '屿' : '岐'
  const entry = { ...formOf(groups), atomic: true, donors: [donor], rootBox: [220, -40, 780, 820] }
  const map = styles[style] ??= new Map()
  map.set('㇯屿与', entry)
  map.set('㇯岐支', entry)
}
// 𭕿: 䖝 without the upper bar of its 口, for the faces whose font has no 𭕿.
for (const [style, { donor, contours }] of Object.entries(openKouChongForms)) {
  ;(styles[style] ??= new Map()).set('𭕿', { ...formOf([contours]), atomic: true, native: true, donors: [donor], rootBox: constants.face })
}
// Gate jambs from native 門: standalone non-encoded halves plus all 3×3 free ⿰<left><right> combinations.
const GATE_LEFT_SPECS = [
  ['open_l', ['⿸厂コ'], ['門', '言']],
  ['two_l', ['尸'], ['門']],
  ['det_l', ['戸', '户', '⿱一尸'], ['門', '言']],
]
const GATE_RIGHT_SPECS = [
  ['open_r', ['⿹𠃌匚'], ['門', '司']],
  ['two_r', ['⿾尸', '#(-𠃌丨b一)'], ['門']],
  ['det_r', ['⿾戸', '⿾户', '⿱一⿾尸', '⿱一#(-𠃌丨b一)'], ['門', '言']],
]
const GATE_STANDALONE_HALVES = [
  ['open_l', ['⿸厂コ'], ['門', '言']],
  ['open_r', ['⿹𠃌匚'], ['門', '司']],
  ['two_r', ['⿾尸', '#(-𠃌丨b一)'], ['門']],
  ['det_r', ['⿾戸', '⿾户', '⿱一⿾尸', '⿱一#(-𠃌丨b一)'], ['門', '言']],
]
for (const style of Object.keys(gateJambForms.open_l)) {
  const map = styles[style] ??= new Map()
  for (const [slot, keys, donors] of GATE_STANDALONE_HALVES) {
    const form = { ...formOf(gateJambForms[slot][style]), atomic: true, donors }
    for (const key of keys) map.set(key, form)
  }
  for (const [lSlot, lKeys, lDonors] of GATE_LEFT_SPECS) {
    for (const [rSlot, rKeys, rDonors] of GATE_RIGHT_SPECS) {
      const merged = [gateJambForms[lSlot][style][0], gateJambForms[rSlot][style][0]]
      const donors = [...new Set([...lDonors, ...rDonors])]
      const form = { ...formOf(merged), donors }
      for (const lk of lKeys) {
        for (const rk of rKeys) map.set(`⿰${lk}${rk}`, form)
      }
    }
  }
}
// ⿴尸一 (&X-00094; / {95} / &CDP-89CE;) and ⿴尸⿰丨丨 (⿴尸〢) across all six faces.
for (const [style, groups] of Object.entries(shiSurroundForms['⿴尸一'])) {
  const form = { ...formOf(groups), donors: ['尸'] }
  const map = styles[style] ??= new Map()
  for (const key of ['⿴尸一', '&X-00094;', '{95}', '&CDP-89CE;']) map.set(key, form)
}
for (const [style, groups] of Object.entries(shiSurroundForms['⿴尸⿰丨丨'])) {
  const donors = style === 'sans' || style === 'serif' ? ['尸', '罒'] : ['尸']
  const form = { ...formOf(groups), donors }
  const map = styles[style] ??= new Map()
  for (const key of ['⿴尸⿰丨丨', '⿴尸〢']) map.set(key, form)
}
// Numbered components draw in the palette tile only. Keeping their forms out of `styles` leaves the
// composer's glyph records reachable for separated and cell layouts; the sequence itself draws from
// `numbered-sans-outlines.json.gz` in the surface source.
const numberedStyles = Object.fromEntries(Object.entries(numbered.forms).map(([style, entries]) => [style,
  new Map(Object.entries(entries).map(([text, groups]) => [text, formOf(groups)]))]))
// 潮語十五音: a short 丨 stands between the bend and hooked body cut from the same 水.
for (const [style, groups] of Object.entries(waterStrokeRow)) (styles[style] ??= new Map()).set('⿲㇇丨𰛅', { ...formOf(groups), donors: ['水', '丨'] })
const numberedDrawing = (text, style) => numberedStyles[style]?.get(text) ?? null
const numberedRefs = new Set()
export const isNumberedReference = (text, style) => numberedRefs.has(text) && isComponentForm(text, style)
// An expanded 幺 ancestor may expose a numbered sibling (notably {86} in 糹).
// Keep the saved IDS spelling and draw the numbered component as one operand.
// Numbered components drawn natively from each face's own glyphs instead of BabelStone Han PUA's
// Serif-only fallback ({88} cuts 合's top; {42}→彐; {43}→⺕ or 雪's bottom; {20} cuts 執's right).
const NATIVE_NUMBERED = new Set(['{88}', '{42}', '{43}', '{20}'])
for (const [text, {pua, contours}] of Object.entries(yaoNumbered.forms)) {
  if (NATIVE_NUMBERED.has(text)) continue
  const fallback = formOf([contours])
  const alias = '&X-' + text.slice(1, -1).padStart(5, '0') + ';'
  numberedRefs.add(text)
  numberedRefs.add(alias)
  for (const [style, entries] of Object.entries(styles)) {
    const own = numberedDrawing(pua, style)
    if (!own && style !== 'serif' && style !== 'sans') continue
    const form = own ? { ...own, origin: style + ': ' + text } :
      { ...fallback, origin: yaoNumbered.source.font + ': ' + text }
    entries.set(text, form)
    entries.set(alias, form)
  }
}
const positions = Object.fromEntries(Object.entries(data.positions ?? {}).map(([style, entries]) => [style,
  new Map(Object.entries(entries).map(([name, group]) => [name,
    wound(makePart(group.map(([ops, points]) => ({ ops: commands(ops), light: points, heavy: points }))))]))]))
const editorialForms = new Map(Object.entries(data.editorial ?? {}).flatMap(([id, entry]) => entry.forms.map(text => [text, id])))
/** Faces drawn with a brush or a pen, whose strokes the brush-specific seats and cuts are measured on. @param {string} style */
export const brushFace = style => style === 'regular' || style === 'pen-writing' || style === 'fangsong'
/** Faces whose bundled forms come only from their own font: Noto's must not stand in for them. @param {string} style */
export const ownFormsOnly = style => brushFace(style) || style === 'woodblock'
const forms = style => styles[style] ?? (ownFormsOnly(style) ? null : styles.sans)
export const containsComponentForm = (text, style = 'sans') => containsRateForm(text) || [...(forms(style)?.entries() ?? [])].some(([key, form]) => !form.native && text.includes(key))
const tianLengths = new Map(tianFamily.forms.flatMap(({ id, text, aliases = [] }) => [text, ...aliases].map(key => [key, id])))
const tianKeys = [...tianLengths.keys()].sort((a, b) => b.length - a.length)
const tianPaired = new RegExp(`[⿰⿱](?:${tianKeys.join('|')})(?:${tianKeys.join('|')})`, 'u')
/** The first stroke a spelling of 天 asks for, `longer` or `shorter`; undefined for anything else. */
export const tianLength = text => tianLengths.get(text)
/** Whether 天 is the only component form in `text`, with no two of them set as a pair. Its layout and
 *  the cuts of its neighbours are then the ones the face gives 天. */
export function onlyTianForms(text, style = 'sans') {
  if (!text.includes('天') && !text.includes('&GW-u5929-g;') || tianPaired.test(text)) return false
  return !containsComponentForm(tianKeys.reduce((rest, key) => rest.replaceAll(key, ''), text), style)
}
/** The run of ink in a raster row that lies nearest `at`, as [left, right]. */
function runNearest(row, at) {
  let best = null, start = -1
  for (let x = 0; x <= row.length; x++) {
    if (row[x]) { if (start < 0) start = x; continue }
    if (start < 0) continue
    const off = Math.max(start - at, at - x, 0)
    if (!best || off < best[2]) best = [start, x, off]
    start = -1
  }
  return best
}
/** The two horizontals of a drawn 天 as [left, right] in its box, a height between them, and its stem at
 *  that height; null where they are joined to other ink and cannot be told apart, or where the stem
 *  stands above the first. */
function tianBars(piece) {
  const size = 400, mask = raster([placed(piece, piece.box, EM_BOX, 1, '')], size)
  const [x0, , x1, y1] = piece.box, w = x1 - x0, h = y1 - piece.box[1]
  const bars = []
  let bar = null, below = 0, above = 0
  for (let y = 0; y < size && bars.length < 2; y++) {
    const row = mask.subarray(y * size, (y + 1) * size), left = row.indexOf(1), right = row.lastIndexOf(1) + 1
    if (left >= 0 && right - left > size * 0.323) {
      // The serif of a brushed stroke hangs a little below its bar.
      if (!bar && bars.length) below -= (below - (y1 - y / size * h)) / 2
      bar = bar ? [Math.min(bar[0], left), Math.max(bar[1], right)] : [left, right]
    } else if (bar) {
      if (!bars.length) below = y1 - y / size * h
      bars.push(bar.map(x => x0 + x / size * w))
      bar = null
    } else if (left >= 0 && !bars.length && left > size * 0.336 && right < size * 0.659 && ++above > size * 0.043) return null
  }
  if (bars.length < 2) return null
  const middle = ((bars[1][0] + bars[1][1]) / 2 - x0) / w * size
  const y = Math.min(size - 1, Math.floor((y1 - below) / h * size)), run = runNearest(mask.subarray(y * size, (y + 1) * size), middle)
  // Ink that spans most of the first stroke is no stem; nothing is then held back as one.
  const narrow = run && (run[1] - run[0]) / size * w < (bars[0][1] - bars[0][0]) / 2
  const stem = narrow ? [run[0], run[1]].map(x => x0 + x / size * w) : [Infinity, -Infinity]
  // The top of the ink standing at `x`, and how deep it runs.
  const depth = x => {
    const column = Math.max(0, Math.min(size - 1, Math.floor((x - x0) / w * size)))
    let top = 0
    while (top < size && !mask[top * size + column]) top++
    let foot = top
    while (foot < size && mask[foot * size + column]) foot++
    return [y1 - top / size * h, (foot - top) / size * h]
  }
  const beside = narrow ? [stem[0] - w / 40, stem[1] + w / 40].map(x => depth(x)[1]) : [0, 0]
  // Whether a point lies on the upper edge of the first stroke, nearer its top than its underside.
  const upper = (x, y) => y > depth(x)[0] - Math.min(...beside) / 2
  return { first: bars[0], second: bars[1], stem, below, upper }
}
const tianRatios = new Map()
/** A neighbour's cut of 天 with its first stroke the length `text` asks for. The ends of the stroke move
 *  whole, keeping their serifs, to the share of the second stroke the face's own form has. */
export function tianCut(piece, text, style) {
  const length = tianLength(text), bars = tianBars(piece)
  if (!bars) return null
  const { first, second, stem } = bars
  const id = `${style} ${length}`
  if (!tianRatios.has(id)) {
    const own = tianBars(forms(style).get(text).parts[0])
    tianRatios.set(id, own && (own.first[1] - own.first[0]) / (own.second[1] - own.second[0]))
  }
  const ratio = tianRatios.get(id), drawn = (first[1] - first[0]) / (second[1] - second[0])
  if (!ratio) return null
  if (length === 'longer' ? drawn >= ratio : drawn <= ratio) return tian(piece)
  const middle = (second[0] + second[1]) / 2
  const shift = first.map((x, i) => middle + (second[i] - middle) * ratio - x)
  const reach = [stem[0] - first[0], first[1] - stem[1]]
  if (shift[0] < 0 && shift[1] > 0 && reach.every(x => x > 0 && Number.isFinite(x))) return tian(drawnOut(piece, bars, reach, shift))
  return tian(withFirst(piece, bars, (x, side) => Math.abs(x - middle) > Math.abs(first[side] - middle) * 0.3 ? shift[side] : 0))
}
/** The pieces known to draw 天, which a bar count alone cannot tell from 豕. */
const tianPieces = new WeakSet()
const tian = piece => (tianPieces.add(piece), piece)
/** How far the shoulder of the stem may stand out from the stem and still stay with it. */
const shoulder = piece => (piece.box[2] - piece.box[0]) / 50
/** `piece` with the points of its first stroke moved across by what `by(contour)` gives for (x, y, index).
 *  A point moves alike in both masters, so the weight between them stays as drawn. */
function acrossFirst(piece, { below }, by) {
  return derived(piece, piece.contours.map(contour => {
    const { light } = contour, offset = by(contour)
    const moved = points => points.map((v, i) => i % 2 || light[i + 1] < below ? v : v + offset(light[i], light[i + 1], i / 2))
    return { ...contour, light: moved(light), heavy: moved(contour.heavy) }
  }), piece.box)
}
/** `piece` with the points of its first stroke moved across by `by(x, side)`, side 0 left of the stem. The
 *  shoulder of the stem stays on the stem, however far a short first stroke lets it reach. */
function withFirst(piece, bars, by) {
  const { second, stem } = bars, middle = (second[0] + second[1]) / 2, slack = shoulder(piece)
  return acrossFirst(piece, bars, () => x => x > stem[0] - slack && x < stem[1] + slack ? 0 : by(x, x < middle ? 0 : 1))
}
/** `piece` with its first stroke drawn out evenly between its two ends, which move by `shift`, so its edges
 *  stay straight: the upper one from end to end, the lower one from each end to the stem. */
function drawnOut(piece, bars, reach, shift) {
  const { stem, below, upper } = bars, slack = shoulder(piece)
  const ends = [stem[0] - reach[0] * 0.35, stem[1] + reach[1] * 0.35]
  // The points of an outline on the stroke's upper edge, which runs on from one side of the stem to the
  // other. The head of a stem drawn up into the stroke breaks off at the stem, and stays.
  const edgeOf = ({ light }) => {
    const n = light.length / 2, on = Array.from({ length: n }, (_, i) => light[2 * i + 1] >= below && upper(light[2 * i], light[2 * i + 1]))
    const from = on.indexOf(false), edge = new Set()
    if (from < 0) return edge
    for (let i = 1, run = []; i <= n; i++) {
      const at = (from + i) % n
      if (on[at]) { run.push(at); continue }
      const across = run.map(k => light[2 * k])
      if (Math.min(...across) < stem[0] - slack && Math.max(...across) > stem[1] + slack) for (const k of run) edge.add(k)
      run = []
    }
    return edge
  }
  return acrossFirst(piece, bars, contour => {
    const edge = edgeOf(contour)
    return (x, y, i) => {
      if (x <= ends[0]) return shift[0]
      if (x >= ends[1]) return shift[1]
      if (edge.has(i)) return shift[0] + (shift[1] - shift[0]) * (x - ends[0]) / (ends[1] - ends[0])
      if (x > stem[0] - slack && x < stem[1] + slack || upper(x, y)) return 0
      return x < stem[0] ? shift[0] * (stem[0] - x) / (stem[0] - ends[0]) : shift[1] * (x - stem[1]) / (ends[1] - stem[1])
    }
  })
}
/** The share of its reach from the stem that an end of the first stroke keeps whole when trimmed. */
const TRIM_END = 0.35
/** The trims of the first stroke of a piece drawing 天: called with the share of its reach from the stem
 *  each end gives up. The ends move whole and the stroke between closes up. Null for any other piece. */
export function firstStrokeTrims(piece) {
  const bars = tianPieces.has(piece) ? tianBars(piece) : null
  if (!bars) return null
  const { first, stem } = bars, reach = [stem[0] - first[0], first[1] - stem[1]]
  if (!reach.every(x => x > 0 && Number.isFinite(x))) return null
  return shares => withFirst(piece, bars, (x, side) => {
    const out = side ? x - stem[1] : stem[0] - x, inner = reach[side] * (1 - TRIM_END)
    return (side ? -1 : 1) * shares[side] * reach[side] * Math.min(1, Math.max(0, out / inner))
  })
}
export const isAtomicForm = (text, style) => forms(style)?.get(text)?.atomic === true
export const isGroupedForm = (text, style = 'sans') => (forms(style)?.get(text)?.parts.length ?? 0) > 1
export const isComponentForm = (text, style = 'sans') => forms(style)?.has(text) ?? false
/** Whether a form gives way to what the export records, a character it is cut from being excluded. */
export const yieldsForm = (text, style, excluded) => { const form = forms(style)?.get(text); return Boolean(form?.yields && form.donors.some(excluded)) }
/** The character `text` describes, where the face's own glyph draws it unless its parts are told apart. */
export const keptGlyph = (text, style = 'sans') => forms(style)?.get(text)?.kept ?? null
/** Whether `text` has a native form in `style`: one that keeps what the export knows of it. */
export const isNativeForm = (text, style = 'sans') => forms(style)?.get(text)?.native ?? false
/** Whether `text` holds a component whose form replaces the encoded character's own outline. */
export const hasForcedForms = style => Boolean(data.force?.[style]?.length || data.replace?.[style]?.length)
export const containsForcedForm = (text, style = 'sans') =>
  (data.force?.[style] ?? []).some(form => text.includes(form))
/** A character whose own glyph is kept, with only a component replaced. */
export const isForcedCharacter = (text, style = 'sans') => (data.replace?.[style] ?? []).includes(text)
export function componentRecord(text, style = 'sans') {
  const form = forms(style)?.get(text)
  // A cut form carries what the layout reads of its component: usual boxes by place and shape features.
  return form ? { ink: form.ink, o: form.parts.reduce((n, p) => n + p.contours.length, 0), ...form.record } : null
}
const cutKeys = new Map()
/**
 * Forms cut from characters for components no code point names (`&X-NNNNN;`, a zi.tools stroke
 * chain, a CHISE entity), loaded with `custom-forms.json.gz` once a sequence names one. A form
 * written above stays where both have one; every face loads only entries explicitly cut for it.
 * @param {{ forms?: Record<string, Record<string, { g: any[], from: string, face: string, record?: object }>>, aliases?: Record<string, string> }} data
 */
export function addCutForms(data) {
  const aliases = data?.aliases ?? {}
  for (const [style, entries] of Object.entries(data?.forms ?? {})) {
    const map = styles[style] ?? (styles[style] = new Map())
    let added = cutKeys.get(style)
    if (!added) { added = new Set(); cutKeys.set(style, added) }
    for (const [text, entry] of Object.entries(entries)) {
      if (!map.has(text)) {
        map.set(text, { ...formOf(entry.g), origin: `${entry.face}: ${text}, cut from ${entry.from}`, record: entry.record })
        added.add(text)
      }
    }
    for (const [alias, target] of Object.entries(aliases)) {
      if (!isCustom(alias)) continue
      const form = map.get(target)
      if (form && !map.has(alias)) {
        map.set(alias, form)
        added.add(alias)
      }
    }
  }
}
/** Whether `text` is drawn from a cut `addCutForms` registered: a static outline, whose strokes widen
 *  as far as its cell stretches it. */
export const isCutForm = (text, style = 'sans') => cutKeys.get(style)?.has(text) ?? false
/** Remove every form previously registered by `addCutForms`, leaving built-in forms untouched. */
export function resetCutForms() {
  for (const [style, keys] of cutKeys) {
    const map = styles[style]
    if (map) for (const key of keys) map.delete(key)
  }
  cutKeys.clear()
}
export function componentParts(text, region = constants.face, style = 'sans', atRoot = true, exclude = undefined) {
  const form = forms(style)?.get(text)
  if (!form || form.donors?.some(char => exclude?.has(char))) return null
  const { frame, ink } = form
  const parts = joinedComponentForm(text, style, form.parts)
  // Preserve the source font's em and placement for standalone forms. A crop
  // stays floating in that character space;
  // complete native glyphs retain their designed proportions and side bearings.
  // Nested forms use the description's contextual row/column allocation.
  const target = atRoot ? mapped(form.rootBox ?? frame, constants.face, region) : region
  const font = style === 'regular' ? 'TW-Kai' : style === 'pen-writing' ? 'Kureedo' : style === 'fangsong' ? 'Zhuque Fangsong' : style === 'woodblock' ? 'Nôm Na Tống' : `Noto ${style === 'serif' ? 'Serif' : 'Sans'} CJK`
  const editorial = editorialForms.get(text)
  const origin = form.origin ?? (editorial ? `${editorial} editorial (${font}): ${text}`
    : text === '⿰冫⿱丿丶' || text === '⿰冫⿾冫' ? 'four-dot repetition' : `${font}: ${text}`)
  if (tianLength(text) && parts.length === 1) tian(parts[0])
  return parts.map(part => ({ ...placed(part, part.box, mapped(part.box, frame, target), ink, origin), fixed: true }))
}
// Placement is independent of the two first-stroke lengths.
export function tianPair(op, children, region, style, exclude) {
  if ((op !== '⿰' && op !== '⿱') || children.length !== 2) return null
  const [a, b] = children
  const catalogue = forms(style)
  const left = catalogue?.get(a)?.beforeTian
  const right = catalogue?.get(b)?.afterTian
  if (!left || !right || exclude?.has(a) || exclude?.has(b)) return null
  const first = region.slice(), second = region.slice()
  if (op === '⿰') {
    if (exclude?.has('規')) return null
    const half = (region[2] - region[0]) / 2
    first[2] = region[0] + half
    second[0] = first[2] - half * tianOverhang
  } else {
    const cell = (region[3] - region[1]) * 0.485
    first[1] = region[3] - cell
    second[3] = region[1] + cell
  }
  const one = componentParts(a, first, style, false, exclude)
  const two = componentParts(b, second, style, false, exclude)
  if (!one || !two) return null
  if (op === '⿰') {
    one[0].part = left
    two[0].part = right
  }
  return [one, two]
}

export function componentDrawing(text, style = 'sans') {
  const form = numberedDrawing(text, style)
  if (form) {
    const parts = form.parts.map(part => placed(part, part.box, mapped(part.box, form.frame, constants.face), form.ink, `${style}: ${text}`))
    return { d: svgPath(parts), approximate: [] }
  }
  const parts = componentParts(text, constants.face, style)
  return parts ? { d: svgPath(parts), approximate: [] } : null
}

/** A native contextual cut fitted to a caller's placement, with its own stroke weights. */
export function componentPosition(name, target, style = 'sans', designHeight = null) {
  let part = positions[style]?.get(name)
  const originalInk = part && partInk(part)
  if (part && name === '儿:under-bar' && designHeight !== null) part = weightedLegs(part, style, designHeight)
  return part ? { ...placed(part, part.box, target, originalInk, style === 'pen-writing' ? `Kureedo ${name}` : `Noto ${style} ${name}`), fixed: true, inkLength: originalInk } : null
}

/** Add weight above the original strokes, retaining the native outer edges and tapered sweep. */
function weightedLegs(part, style, height) {
  const sourceHeight = part.box[3] - part.box[1]
  const [native, desired] = style === 'serif' ? [62, 42] : [71, 60]
  const amount = Math.max(0, desired - native * height / sourceHeight) * sourceHeight / height
  if (!amount) return part
  // Keep the original contour intact; overlapping copies add weight on its inner side.
  const contours = [...part.contours]
  for (const contour of part.contours) {
    const pts = contour.light, n = pts.length / 2
    const left = Math.max(...Array.from({ length: n }, (_, i) => pts[i * 2])) < 500
    for (let step = 1; step <= 8; step++) {
      const points = Array.from(pts)
      for (let i = 0; i < n; i++) {
        const x = pts[i * 2], y = pts[i * 2 + 1], room = Math.max(0, part.box[3] - y)
        const taper = left ? Math.max(0, Math.min(1, (x - 85) / 170)) : 1
        const shift = amount * taper * step / 8
        points[i * 2 + 1] = y + (room ? room * shift / (room + shift) : 0)
      }
      contours.push({ ...contour, light: points, heavy: points })
    }
  }
  return derived(part, contours, part.box.slice())
}

export const componentPositionBox = (name, style = 'sans') => positions[style]?.get(name)?.box ?? null
