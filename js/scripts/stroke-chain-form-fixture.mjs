// Writes tests/fixtures/stroke_chain_form.json: synthetic stroke glyphs and what chainForm draws from them.
import { writeFileSync, mkdirSync } from 'node:fs'
import { chainForm, solveChain } from '../src/stroke-chain.js'
import { glyph, toPart } from './synthetic-strokes.mjs'
import catalogue from '../src/historical-chains.json' with { type: 'json' }

const OUT = new URL('../../tests/fixtures/stroke_chain_form.json', import.meta.url)
const graphs = Object.keys(catalogue.graphs)
const CHAINS = [...new Set([
  '#(一-𠃍丨b𠃌)', '#(-一丨b𠃌)', '#(-𠃌㇉)', '#(丿𠃊)', '#(-一𠃊)', '#(𠃍-一㇉)', '#(-乀x1㇇)', '#(◟◜◝◞z)',
  '#(-丨𠃍-一z)', '#(丿丿)', '#(㇇乀)', '#(一-𠃍丨b一-𠃍)', '#(-丶𠃍𠄎)',
  '#(丨x4◞◟◜◝◞◝◞◝)', '#(-丿𠃍乙)', '#(-丨㇝)', '#(J)', '#(丶丿)', '#(DP)', '#(丨㇎一^v,0>2)',
  ...graphs.slice(0, 6), '#(㇛)', '#(Z)',
])]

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
