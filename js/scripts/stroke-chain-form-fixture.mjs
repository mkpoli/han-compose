// Writes tests/fixtures/stroke_chain_form.json: synthetic stroke glyphs and what chainForm draws from them.
import { writeFileSync, mkdirSync } from 'node:fs'
import { chainForm, solveChain } from '../src/stroke-chain.js'
import { makePart } from '../src/geometry.js'
import catalogue from '../src/historical-chains.json' with { type: 'json' }

const OUT = new URL('../../tests/fixtures/stroke_chain_form.json', import.meta.url)
const graphs = Object.keys(catalogue.graphs)
const CHAINS = [...new Set([
  '#(一-𠃍丨b𠃌)', '#(-一丨b𠃌)', '#(-𠃌㇉)', '#(丿𠃊)', '#(-一𠃊)', '#(𠃍-一㇉)', '#(-乀x1㇇)', '#(◟◜◝◞z)',
  '#(-丨𠃍-一z)', '#(丿丿)', '#(㇇乀)', '#(一-𠃍丨b一-𠃍)', '#(-丶𠃍𠄎)',
  '#(丨x4◞◟◜◝◞◝◞◝)', '#(-丿𠃍乙)', '#(-丨㇝)', '#(J)', '#(丶丿)', '#(DP)', '#(丨㇎一^v,0>2)',
  ...graphs.slice(0, 6), '#(㇛)', '#(Z)',
])]

const HALF = 36 // pen half-width, font units
const SHIFT = [4, -3] // the heavy master's offset of each point from the glyph centre, signed
const STEP = { H: [1, 0], S: [0, -1], P: [-1, -1], N: [1, -1], T: [1, 1], L: [-1, 0], a: [1, -1], b: [-1, -1], c: [-1, 1], d: [1, 1] }
const ARC = { a: 'xy', b: 'yx', c: 'xy', d: 'yx' } // which axis an arc leaves along

/** A closed contour made of points, wound clockwise (y up). */
const clockwise = pts => {
  let a = 0
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1] })
  return a > 0 ? [...pts].reverse() : pts
}
const polygon = pts => {
  const p = clockwise(pts)
  return { ops: [['M', 1, false], ...p.slice(1).map(() => ['L', 1, false])], pts: p }
}
const unit = v => { const n = Math.hypot(...v); return [v[0] / n, v[1] / n] }

/** The outline of a stroke written with `kinds`: a bar per segment, an arc band per arc, a dot of
 *  implied points at its start and a short hook with two off-curve points at its end. */
function outline(kinds, seed) {
  // Centreline in unit steps, then stretched to the glyph's box.
  const path = [[0, 0]]
  for (const k of kinds) { const s = STEP[k]; const p = path.at(-1); path.push([p[0] + s[0], p[1] + s[1]]) }
  const xs = path.map(p => p[0]), ys = path.map(p => p[1])
  const lox = Math.min(...xs), hix = Math.max(...xs), loy = Math.min(...ys), hiy = Math.max(...ys)
  const W = 640 + 12 * (seed % 5), H = 560 + 10 * (seed % 3)
  const at = ([x, y]) => [150 + (hix === lox ? W / 2 : (x - lox) / (hix - lox) * W), 80 + (hiy === loy ? H / 2 : (y - loy) / (hiy - loy) * H)]
  const pts = path.map(at)
  const contours = []
  kinds.forEach((kind, i) => {
    const p = pts[i], q = pts[i + 1]
    if (ARC[kind]) {
      const c = ARC[kind] === 'xy' ? [q[0], p[1]] : [p[0], q[1]]
      const n1 = unit([-(c[1] - p[1]), c[0] - p[0]]), n2 = unit([-(q[1] - c[1]), q[0] - c[0]])
      const band = s => [[p[0] + s * HALF * n1[0], p[1] + s * HALF * n1[1]], [c[0] + s * HALF * (n1[0] + n2[0]), c[1] + s * HALF * (n1[1] + n2[1])], [q[0] + s * HALF * n2[0], q[1] + s * HALF * n2[1]]]
      const o = band(1), n = band(-1)
      const area = [o[0], o[1], o[2], n[2], n[1], n[0]].reduce((a, pt, j, all) => { const r = all[(j + 1) % all.length]; return a + pt[0] * r[1] - r[0] * pt[1] }, 0)
      const [outer, inner] = area > 0 ? [n, o] : [o, n]
      contours.push({ ops: [['M', 1, false], ['Q', 2, false], ['L', 1, false], ['Q', 2, false]], pts: [outer[0], outer[1], outer[2], inner[2], inner[1], inner[0]] })
      return
    }
    const d = unit([q[0] - p[0], q[1] - p[1]]), n = [-d[1] * HALF, d[0] * HALF]
    contours.push(polygon([[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]))
  })
  // A dot of implied points at the start, clockwise.
  const [sx, sy] = pts[0], r = 22 + (seed % 3) * 4
  contours.push({ ops: [['Q', 4, true]], pts: [[sx - r, sy + r], [sx + r, sy + r], [sx + r, sy - r], [sx - r, sy - r]] })
  // A hook at the end: a blob with two off-curve points before its last point.
  const [ex, ey] = pts.at(-1)
  contours.push({ ops: [['M', 1, false], ['Q', 3, false], ['L', 1, false]], pts: [[ex - 20, ey], [ex - 20, ey - 40], [ex + 20, ey - 40], [ex + 30, ey], [ex, ey + 20]] })
  return contours
}

function glyph(kinds, seed) {
  const contours = outline(kinds, seed).map(({ ops, pts }) => {
    const light = pts.flat()
    const heavy = pts.flatMap(([x, y]) => [x + Math.sign(x - 450) * SHIFT[0], y + Math.sign(y - 400) * SHIFT[1]])
    return { ops, light, heavy }
  })
  return contours
}
const toPart = def => makePart(def.map(c => ({ ops: c.ops, light: Float64Array.from(c.light), heavy: Float64Array.from(c.heavy), width: null })))

const glyphs = {}
const wanted = new Set()
for (const text of CHAINS) {
  const solved = solveChain(text)
  if (!solved) continue
  solved.strokes.forEach((s, i) => {
    if (glyphs[s.char]) return
    const kinds = solved.segments.filter(g => g.stroke === i).map(g => g.kind)
    glyphs[s.char] = glyph(kinds, [...s.char].reduce((n, c) => n + c.codePointAt(0), 0))
  })
}
const parts = Object.fromEntries(Object.entries(glyphs).map(([c, d]) => [c, toPart(d)]))
const dump = part => ({ contours: part.contours.map(c => ({ ops: c.ops, light: Array.from(c.light), heavy: Array.from(c.heavy) })) })
const cases = CHAINS.map(text => {
  const form = chainForm(text, ch => parts[ch])
  return { text, result: form && { parts: form.parts.map(dump), frame: form.frame, ink: form.ink } }
})
mkdirSync(new URL('.', OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify({ glyphs: Object.fromEntries(Object.entries(glyphs).map(([c, d]) => [c, d])), cases }))
for (const c of cases) console.log(c.text, c.result ? `${c.result.parts.length} parts ink=${c.result.ink.toFixed(1)}` : 'null')
