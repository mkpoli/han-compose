// The ranking a Typst style pack cuts its host lists by: which host the full JS composer draws each
// (place, operand) from, over a training corpus that leaves out the typst samples: RCC sequences
// (the even half) and catalogue characters drawn from their sequences without their own glyph.
//
//   bun scripts/typst-pack-rank.js --style sans --rcc rcc-export.json [--n 1200] > ../typst/pack/rank-sans.json
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { cachedFetch } from '../bin/export-cache.js'
import { compose } from '../src/loader.js'
import { exportSource } from '../src/source.js'
import { PUBLIC_EXPORTS } from '../src/typst.js'

const args = process.argv.slice(2)
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }
const style = flag('--style', 'sans')
const N = Number(flag('--n', '1200'))
const ROOT = join(import.meta.dirname, '..', '..')
const base = PUBLIC_EXPORTS[style]
const samples = JSON.parse(readFileSync(join(ROOT, 'typst', 'samples', 'samples.json'), 'utf8'))
const held = new Set(samples.sets.flatMap(s => s.rows).flatMap(r => [r.ids, r.char].filter(Boolean)))

let seed = 99
const rand = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
const rcc = [...new Set(JSON.parse(readFileSync(flag('--rcc', ''), 'utf8')).entries.filter(e => !e.hidden_at)
  .flatMap(e => (e.claims ?? []).filter(c => c.kind === 'ids' && c.value).map(c => c.value)))].sort().filter((_, i) => i % 2 === 0)
const corpus = JSON.parse(gunzipSync(readFileSync(join(ROOT, 'data', 'ids-corpus.json.gz'))).toString('utf8'))
const seen = new Set(), catalogue = []
for (const [subject, text, , , , , status] of corpus.descriptions.rows) {
  if (status !== 'ready' || !text) continue
  const ch = String.fromCodePoint(parseInt(subject.slice(4), 16))
  if (text === ch || seen.has(ch)) continue
  seen.add(ch); catalogue.push({ ids: text, char: ch })
}
const items = [
  ...shuffle(rcc).filter(t => !held.has(t)).slice(0, N).map(ids => ({ ids })),
  ...shuffle(catalogue).filter(r => /** @type {number} */ (r.char.codePointAt(0)) % 2 === 0 && !held.has(r.char) && !held.has(r.ids)).slice(0, N),
]

// A host counts as chosen for every list the drawing read that holds it, when a part names it.
const han = /\p{Script=Han}/gu
/** @type {Map<string, Map<string, number>>} */
const chosen = new Map()
let done = 0, failed = 0
/** @param {{ ids: string, char?: string }[]} list */
const lane = async list => {
  const exported = /** @type {any} */ (exportSource(base, { fetch: cachedFetch([base]) }))
  await exported.ready()
  const store = exported.store.bind(exported)
  /** @type {Map<string, any[]> | null} */
  let asked = null
  exported.store = () => {
    const s = store()
    const hosts = s.hosts
    s.hosts = (/** @type {string} */ key, /** @type {string} */ place) => { const got = hosts(key, place); asked?.set(`${place}\t${key}`, got); return got }
    return s
  }
  for (const item of list) {
    asked = new Map()
    try {
      const drawing = await compose(exported, item.ids, { fontStyle: style, exclude: item.char ? [item.char] : [] })
      const hosts = new Set(drawing.parts.flatMap(p => String(p.origin ?? '').split(' ').slice(1).join(' ').match(han) ?? []))
      for (const [id, entries] of asked) for (const e of entries) if (e.c && hosts.has(e.h)) {
        const m = chosen.get(id) ?? new Map(); chosen.set(id, m); m.set(e.h, (m.get(e.h) ?? 0) + 1)
      }
    } catch { failed++ }
    if (++done % 200 === 0) console.error(`${done}/${items.length}, ${failed} failed`)
  }
}
const LANES = 8
await Promise.all([...Array(LANES).keys()].map(i => lane(items.filter((_, j) => j % LANES === i))))
const rank = Object.fromEntries([...chosen].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, m]) => [id, [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))]))
process.stdout.write(JSON.stringify({ items: items.length, failed, rank }))
