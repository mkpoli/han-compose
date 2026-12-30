// Regenerate `js/src/a component family` from `data/vocab/han-ids.tsv` (ids-input).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { tokens } from '../src/tokens.js'
import { arity, isSelector } from '../src/tree.js'

export function indexOccurrences(name, base, aliases = [], preferred = {}) {
  const seeds = new Set([...base, ...aliases])
  const candidates = new Map()
  const parents = new Map()
  function add(host, ids, region, source = 0) {
    if (host === ids || ids.includes('？') || !arity([...ids][0])) return
    const tree = tokens(ids)
    // A subtraction can remove the very strokes that would constitute a target.
    const removed = tree.filter(t => t.text.startsWith('㇯'))
    const leaves = tree.filter(t => !arity([...t.text][0]) && t.text &&
      !removed.some(r => r.path.every((v, i) => t.path[i] === v))).map(t => t.text)
    if (!leaves.length) return
    if (!candidates.has(host)) candidates.set(host, [])
    candidates.get(host).push({ ids, leaves, region, source })
    for (const leaf of leaves) {
      if (!parents.has(leaf)) parents.set(leaf, new Set())
      parents.get(leaf).add(host)
    }
  }

  const hanIdsUrl = new URL('../../data/vocab/han-ids.tsv', import.meta.url)
  const inputBytes = readFileSync(hanIdsUrl)
  const input = inputBytes.toString('utf8')
  const hanIdsSha = createHash('sha256').update(inputBytes).digest('hex')
  for (const row of input.split('\n')) {
    if (!row.startsWith('U+')) continue
    const [, host, seq] = row.split('\t')
    for (const alt of seq.trim().split(/\s+/)) {
      const m = /^(.+?)(?<!#)\(([^()]*)\)$/u.exec(alt)
      add(host, m ? m[1] : alt, m ? m[2] : '')
    }
  }

  const supported = new Set(seeds)
  for (const leaf of supported) for (const parent of parents.get(leaf) ?? []) supported.add(parent)
  const descriptions = {}
  for (const host of [...supported].sort()) {
    if (seeds.has(host)) continue
    const rows = candidates.get(host)?.filter(r => r.leaves.some(l => supported.has(l))) ?? []
    const row = rows.find(r => r.region === preferred[host]) ?? rows[0]
    if (row) descriptions[host] = [row.ids, row.region, row.source]
  }

  const checked = new Set()
  function check(host, ancestors) {
    if (checked.has(host)) return
    if (ancestors.has(host)) throw new Error('Cyclic selected source path: ' + [...ancestors, host].join(' → '))
    if (descriptions[host]) {
      const ids = descriptions[host][0]
      const row = candidates.get(host).find(r => r.ids === ids)
      for (const leaf of row.leaves) check(leaf, new Set([...ancestors, host]))
    }
    checked.add(host)
  }
  for (const host of supported) check(host, new Set())

  const json = {
    sources: [
      { title: 'ids-input IDS (data/vocab/han-ids.tsv)', licence: 'MIT', url: 'https://github.com/mkpoli/ids-input', sha256: hanIdsSha },
    ],
    descriptions,
  }
  writeFileSync(new URL(`../src/${name}-hosts.json`, import.meta.url), JSON.stringify(json) + '\n')
  console.log(Object.keys(descriptions).filter(ch => [...ch].length === 1 && !isSelector(ch)).length + base.length, 'characters')
}
