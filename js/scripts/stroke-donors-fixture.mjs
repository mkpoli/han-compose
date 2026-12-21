// Writes tests/fixtures/stroke_donors.json: what `nativeStroke`, `strokeDonor` and `reconstructStroke` give
// for the bundled records and quadrants of every style, for every stroke cut (on synthetic host glyphs
// whose digests the cut table is set to), for a digest mismatch, and for every reconstruction recipe and
// reflection (on synthetic stroke glyphs).
import { mkdirSync, writeFileSync } from 'node:fs'
import { nativeStroke, reconstructStroke, strokeDonor } from '../src/stroke-donors.js'
import { makePart, partOf } from '../src/geometry.js'
import { outlineDigest } from '../src/sha256.js'
import { solveChain } from '../src/stroke-chain.js'
import native from '../src/stroke-native-records.json' with { type: 'json' }
import cuts from '../src/stroke-donor-cuts.json' with { type: 'json' }
import { glyph, toPart } from './synthetic-strokes.mjs'

const OUT = new URL('../../tests/fixtures/stroke_donors.json', import.meta.url)
const QUADRANTS = ['◝', '◞', '◟', '◜']
const QUANT = 4

const dumpPart = part => part.contours.map(c => ({ ops: c.ops, light: Array.from(c.light), heavy: Array.from(c.heavy) }))
const dumpResult = result => result && {
  contours: dumpPart(result), box: result.box, reverse: Boolean(result.reverse), source: result.strokeSource,
}

// Records and quadrants.
const bundled = []
for (const [style, records] of Object.entries(native.records)) {
  for (const char of [...Object.keys(records), ...QUADRANTS]) {
    bundled.push({ style, char, donor: strokeDonor(char, style) ?? null, result: dumpResult(nativeStroke(char, style)) })
  }
}

// A host record whose contours are rings of line and quadratic segments: `needs[k]` segments at least
// in contour k. Points sit on a quarter-unit grid, so the int16 encoding keeps them exactly.
const quantised = v => Math.round(v * QUANT) / QUANT
const int16b64 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
function hostRecord(needs, clockwise) {
  const p = [], boxes = []
  needs.forEach((need, k) => {
    const count = Math.max(need + 3, 8)
    const ops = ['M']
    for (let i = 1; i < count; i++) ops.push(i % 2 ? 'L' : 'Q2')
    const centre = [450 + 30 * k, 400 - 20 * k], radius = 180 + 60 * k
    const points = []
    const at = (turn, r) => {
      const angle = (clockwise ? -1 : 1) * 2 * Math.PI * turn
      return [quantised(centre[0] + r * Math.cos(angle)), quantised(centre[1] + r * Math.sin(angle))]
    }
    for (let i = 0; i < count; i++) {
      if (i % 2 === 0 && i) points.push(...at((i - 0.5) / count, radius * 1.08))
      points.push(...at(i / count, radius))
    }
    const heavy = []
    for (let i = 0; i < points.length; i += 2) {
      const dx = points[i] - centre[0], dy = points[i + 1] - centre[1], d = Math.hypot(dx, dy)
      heavy.push(quantised(6 * dx / d), quantised(6 * dy / d))
    }
    p.push([ops.join(''), int16b64(points.map(v => v * QUANT)), int16b64(heavy.map(v => v * QUANT))])
    boxes.push(points)
  })
  const flat = boxes.flat()
  const xs = flat.filter((_, i) => i % 2 === 0), ys = flat.filter((_, i) => i % 2)
  return { v: 1, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], p }
}

// Every cut, on a host built for it. The table's digests are replaced by those of the hosts, and the
// table travels in the fixture.
const cutCases = []
let n = 0
for (const [style, table] of Object.entries(cuts.styles)) {
  for (const [char, cut] of Object.entries(table)) {
    const needs = []
    for (const index of cut.contours) needs[index] = Math.max(needs[index] ?? 0, 0)
    if (cut.ranges) {
      for (const [start, end, source = cut.ranges.index] of cut.ranges.segments) needs[source] = Math.max(needs[source] ?? 0, end + 1, start + 1)
    }
    const total = Math.max(needs.length, ...cut.contours.map(i => i + 1))
    const sized = Array.from({ length: total }, (_, i) => needs[i] ?? 0)
    const record = hostRecord(sized, n++ % 2 === 0)
    cut.digest = outlineDigest(record.p)
    const host = partOf(record)
    cutCases.push({ style, char, host: cut.host, hostPart: { contours: dumpPart(host), reverse: Boolean(host.reverse) }, record })
  }
}
for (const c of cutCases) {
  c.donor = strokeDonor(c.char, c.style) ?? null
  c.result = dumpResult(nativeStroke(c.char, c.style, key => (key === c.host ? c.record : null)))
  delete c.record
}
// A host whose outline is another's digest, and a host the face does not hold.
const [probe] = cutCases
const other = hostRecord([12, 12], true)
const mismatch = [
  { style: probe.style, char: probe.char, host: probe.host, hostPart: { contours: dumpPart(partOf(other)), reverse: Boolean(partOf(other).reverse) },
    result: dumpResult(nativeStroke(probe.char, probe.style, () => other)) },
  { style: probe.style, char: probe.char, host: probe.host, hostPart: null, result: dumpResult(nativeStroke(probe.char, probe.style, () => null)) },
  { style: 'sans', char: '一', host: null, hostPart: null, result: dumpResult(nativeStroke('一', 'sans', () => null)) },
]

// Reconstructions and reflections, on glyphs of the strokes they are made of.
const recipes = [['fangsong', '乁', '#(一乀)'], ['fangsong', '𠃋', '#(丿一)'], ['regular', '𠄎', '#(一㇉)']]
const reflections = [['fangsong', '㇘', '㇄'], ['fangsong', '㇢', '㇁'], ['woodblock', '㇘', '㇄']]
const glyphs = {}
for (const text of [...recipes.map(r => r[2]), '#(㇄)', '#(㇁)']) {
  const solved = solveChain(text)
  solved.strokes.forEach((s, i) => {
    if (glyphs[s.char]) return
    const kinds = solved.segments.filter(g => g.stroke === i).map(g => g.kind)
    glyphs[s.char] = glyph(kinds, [...s.char].reduce((sum, c) => sum + c.codePointAt(0), 0))
  })
}
const parts = Object.fromEntries(Object.entries(glyphs).map(([c, d]) => [c, toPart(d)]))
const reconstructed = []
const reconstruct = (char, style, without = null) => {
  const glyphOf = key => (key === without ? undefined : parts[key])
  reconstructed.push({ style, char, without, result: dumpResult(reconstructStroke(char, style, glyphOf)) })
}
for (const [style, char] of [...recipes, ...reflections]) reconstruct(char, style)
for (const [style, char, text] of recipes) reconstruct(char, style, [...text].find(c => parts[c]))
for (const [style, char, donor] of reflections) reconstruct(char, style, donor)
reconstruct('乁', 'sans') // no recipe in the style
reconstruct('㇘', 'sans') // no reflection in the style
reconstruct('㇘', 'regular')

mkdirSync(new URL('.', OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify({
  cuts: cuts.styles,
  glyphs: Object.fromEntries(Object.entries(parts).map(([c, p]) => [c, dumpPart(p)])),
  bundled, cut: cutCases, mismatch, reconstructed,
}))
const count = list => `${list.length} (${list.filter(c => c.result).length} drawn)`
console.log('bundled', count(bundled), 'cuts', count(cutCases), 'mismatch', count(mismatch), 'reconstructed', count(reconstructed))
