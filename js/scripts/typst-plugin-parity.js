// Parity of the Typst plugin with the JS composer reading the same pack: the typst samples, or 300
// RCC sequences, drawn by both (the JS drawing written into Typst as `lib.typ` writes a glyph table's,
// the plugin's through `compose.typ`), rasterised at 96 px, compared by IoU. The full JS composer
// (the whole export) is drawn too, for scale.
//
//   bun scripts/typst-plugin-parity.js --pack ../typst/pack/sans [--rows samples|rcc] [--rcc export.json] [--reuse]
//
// --reuse keeps the JS drawings of the last run and redraws only the plugin's.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { cachedFetch } from '../bin/export-cache.js'
import { compose } from '../src/loader.js'
import { exportSource } from '../src/source.js'
import { PUBLIC_EXPORTS, eachLimited, glyphRecord, tableKey } from '../src/typst.js'
import { packFetch } from './typst-pack-source.js'

const args = process.argv.slice(2)
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }
const style = flag('--style', 'sans')
const packDir = resolve(flag('--pack', `../typst/pack/${style}`))
const rowSet = flag('--rows', 'samples')
const TYPST = resolve(import.meta.dirname, '..', '..', 'typst')
const work = join(TYPST, `.parity-${rowSet}`)

const samples = JSON.parse(readFileSync(join(TYPST, 'samples', 'samples.json'), 'utf8'))
let rows = [...new Map(samples.sets.flatMap(s => s.rows).map(r => [tableKey(r.ids, r.char), r])).values()]
if (rowSet === 'rcc') {
  // 300 RCC sequences, from the half of the export the pack's ranking was not trained on.
  const all = [...new Set(JSON.parse(readFileSync(resolve(flag('--rcc', '')), 'utf8')).entries.filter(e => !e.hidden_at)
    .flatMap(e => (e.claims ?? []).filter(c => c.kind === 'ids' && c.value).map(c => c.value)))].sort().filter((_, i) => i % 2 === 1)
  let seed = 4242
  const pick = new Set()
  while (pick.size < 300) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; pick.add(all[seed % all.length]) }
  rows = [...pick].map(ids => ({ ids }))
}

// The JS composer on the pack, leaves outside it expanded as the plugin expands them.
const pack = packFetch(packDir)
const ARITY = c => c === '⿲' || c === '⿳' ? 3 : c === '⿾' || c === '⿿' || c === '〾' ? 1 : (c >= '\u2ff0' && c <= '\u2fff') || c === '㇯' ? 2 : 0
const tokens = text => {
  const out = []
  for (const c of text) {
    if (/[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/u.test(c) && out.length) out[out.length - 1] += c
    else out.push(c)
  }
  return out
}
const expand = (text, depth = 0) => tokens(text).map(t => {
  if (ARITY(t) || pack.keys.has(t) || depth > 12) return t
  const s = pack.sequenceOf(t)
  return s && s !== t ? expand(s, depth + 1) : t
}).join('')
const sources = {
  pack: exportSource(pack.base, { fetch: pack.fetch }),
  full: exportSource(PUBLIC_EXPORTS[style], { fetch: cachedFetch([PUBLIC_EXPORTS[style]]) }),
}
const reuse = args.includes('--reuse') && existsSync(join(work, 'rows.json'))
const records = { pack: [], full: [] }
if (reuse) {
  for (const [i, r] of JSON.parse(readFileSync(join(work, 'rows.json'), 'utf8')).entries()) { records.pack[i] = r.pack; records.full[i] = r.full }
} else {
  for (const name of ['pack', 'full']) {
    await eachLimited(rows.map((row, i) => [row, i]), 8, async ([row, i]) => {
      const ids = name === 'pack' ? expand(row.ids) : row.ids
      try { records[name][i] = glyphRecord(await compose(sources[name], ids, { fontStyle: style, exclude: row.char ? [row.char] : [] })) } catch { records[name][i] = null }
    })
  }
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  writeFileSync(join(work, 'rows.json'), JSON.stringify(rows.map((row, i) => ({ ids: row.ids, exclude: row.char ?? '', pack: records.pack[i], full: records.full[i] }))))
}
const page = `#set page(width: 96pt, height: 96pt, margin: 0pt, fill: white)
#import "../lib.typ": _glyph
#import "../compose.typ": compose
#let blank = box(width: 96pt, height: 96pt)
#let draw(record) = if record == none { blank } else { _glyph(record, 96pt, black) }
#let rows = json("rows.json")
#let which = sys.inputs.at("which")
#rows.map(r => if which == "plugin" { draw(compose(r.ids, style: "${style}", exclude: r.exclude)) } else { draw(r.at(which)) }).join(pagebreak())
`
writeFileSync(join(work, 'r.typ'), page)
const raster = which => {
  const t0 = performance.now()
  for (const n of readdirSync(work)) if (n.startsWith(`${which}-`)) rmSync(join(work, n))
  execFileSync('typst', ['compile', '--ignore-system-fonts', '--root', TYPST, '--input', `which=${which}`, join(work, 'r.typ'), join(work, `${which}-{0p}.png`), '--ppi', '72'], { stdio: ['ignore', 'ignore', 'inherit'] })
  const ms = performance.now() - t0
  const files = readdirSync(work).filter(n => n.startsWith(`${which}-`) && n.endsWith('.png')).sort()
  const gray = execFileSync('magick', [...files.map(n => join(work, n)), '-colorspace', 'Gray', '-depth', '8', 'gray:-'], { maxBuffer: 1 << 30 })
  if (gray.length !== rows.length * 96 * 96) throw new Error(`${which}: ${gray.length} grey bytes for ${rows.length} pages`)
  return { gray, ms }
}
const area = 96 * 96
const ink = (g, i) => { const m = new Uint8Array(area); for (let j = 0; j < area; j++) m[j] = g[i * area + j] < 128 ? 1 : 0; return m }
const iou = (a, b) => { let both = 0, either = 0; for (let j = 0; j < area; j++) { both += a[j] & b[j]; either += a[j] | b[j] } return either ? both / either : 1 }
const shots = { plugin: raster('plugin'), pack: raster('pack'), full: raster('full') }
const scores = (a, b) => rows.map((_, i) => iou(ink(shots[a].gray, i), ink(shots[b].gray, i)))
const stat = (a, b) => {
  const s = scores(a, b)
  const sorted = [...s].sort((x, y) => x - y)
  return { mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(3), median: +sorted[s.length >> 1].toFixed(3), atLeast98: s.filter(x => x >= 0.98).length,
    worst: s.map((x, i) => [x, rows[i].ids]).sort((x, y) => x[0] - y[0]).slice(0, 5).map(([x, ids]) => `${ids} ${x.toFixed(2)}`) }
}
const result = { style, rows: rowSet, n: rows.length, pluginVsPack: stat('plugin', 'pack'), pluginVsFull: stat('plugin', 'full'), packVsFull: stat('pack', 'full'),
  pluginCompileMs: Math.round(shots.plugin.ms), jsTableCompileMs: Math.round(shots.pack.ms) }
console.log(JSON.stringify(result, null, 1))
writeFileSync(join(work, 'result.json'), JSON.stringify(result, null, 1))
const [pp, pf, kf] = [scores('plugin', 'pack'), scores('plugin', 'full'), scores('pack', 'full')]
writeFileSync(join(work, 'scores.json'), JSON.stringify(rows.map((row, i) => ({ ids: row.ids, pluginVsPack: +pp[i].toFixed(3), pluginVsFull: +pf[i].toFixed(3), packVsFull: +kf[i].toFixed(3) }))))
