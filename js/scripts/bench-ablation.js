// @ts-check
// JS ablation benchmark for han-compose: evaluates the actual JS Composer with and without
// registered special-case rules on leave-one-out native glyphs (`data/bench/sets.json`) and
// unencoded witness sequences, reporting structural metrics and a deletion-gate verdict.
//
//   bun scripts/bench-ablation.js --style sans --ops ⿱,⿵ --limit 25
//   bun scripts/bench-ablation.js --style sans --ops ⿱,⿵ --ablate cover-stack-adjustments --limit 25
//   bun scripts/bench-ablation.js --export DIR --style sans --ablate component-fixes --witnesses --json
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join, resolve } from 'node:path'
import { Composer } from '../src/compose.js'
import { placed } from '../src/geometry.js'
import { compose as loadAndCompose, fromUrl } from '../src/loader.js'
import { RULES, RULES_BY_ID } from '../src/rule-registry.js'
import {
  ablationVerdict,
  alignedIoU,
  fixedIoU,
  frameWidthRatio,
  minInterPartClearance,
  strokeWidthRatio,
  summarizeMetrics,
} from '../src/ablation-metrics.js'
import exportsMap from '../examples/font-mixer/exports.json' with { type: 'json' }

const args = process.argv.slice(2)
const flag = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const exportDir = flag('--export')
const styleArg = flag('--style') ?? 'sans'
const opsArg = flag('--ops') ?? '⿱,⿵'
const setsArg = flag('--sets') ?? 'tracking,hard'
const ablateArg = flag('--ablate') ?? ''
const limit = Number(flag('--limit') ?? '0')
const size = Number(flag('--size') ?? '96')
const runWitnesses = args.includes('--witnesses') || Boolean(ablateArg)
const asJson = args.includes('--json')

const DATA = join(import.meta.dirname, '..', 'data')
const BENCH_SETS = join(import.meta.dirname, '..', '..', 'data', 'bench', 'sets.json')
const IDS_CORPUS = join(import.meta.dirname, '..', '..', 'data', 'ids-corpus.json.gz')

/** Load `char -> first ready IDS` from `data/ids-corpus.json.gz` so filtering needs zero network calls. */
function loadIdsMap() {
  /** @type {Map<string, string>} */
  const map = new Map()
  if (!existsSync(IDS_CORPUS)) return map
  const corpus = JSON.parse(gunzipSync(readFileSync(IDS_CORPUS)).toString('utf8'))
  for (const row of corpus.descriptions?.rows ?? []) {
    const [subject, text, , , , , status] = row
    if (status !== 'ready' || !subject?.startsWith('ucs:') || !text) continue
    const cp = Number.parseInt(subject.slice(4), 16)
    if (!Number.isFinite(cp)) continue
    const ch = String.fromCodePoint(cp)
    if (!map.has(ch) && text !== ch) map.set(ch, text)
  }
  return map
}

const styles = styleArg === 'all' ? Object.keys(exportsMap) : styleArg.split(',').filter(Boolean)
const opsFilter = opsArg === 'all' ? null : new Set(opsArg.split(',').filter(Boolean))
const setNames = setsArg.split(',').filter(Boolean)
const ablateRules = ablateArg ? ablateArg.split(',').filter(Boolean) : []

/** @param {string | undefined} dir */
function makeFetcher(dir) {
  const root = dir ? resolve(dir) : null
  return async (/** @type {string | URL | Request} */ url) => {
    const text = decodeURIComponent(String(url))
    if (root && text.startsWith(`${root}/`)) {
      const name = text.slice(root.length + 1)
      const file = join(root, name)
      if (!existsSync(file)) return new Response('{}', { status: 404 })
      return new Response(readFileSync(file), {
        headers: { 'content-type': name.includes('/') ? 'application/octet-stream' : 'application/json' },
      })
    }
    if (text.includes('/data/') && !text.startsWith('https://ids-input-composer')) {
      const name = text.slice(text.indexOf('/data/') + '/data/'.length)
      const file = join(DATA, name)
      if (!existsSync(file)) return new Response('{}', { status: 404 })
      return new Response(readFileSync(file))
    }
    return fetch(url)
  }
}

const ROUNDS = 40

/**
 * Call `draw` with a store, loading what it asked for and starting again on a fresh one until it
 * asks for nothing. A store remembers every file it lacked, and a drawing made while any is lacking
 * skips stroke weighting and collision fitting.
 * @template T
 * @param {any} source
 * @param {(store: any) => T} draw
 * @returns {Promise<T>}
 */
async function settled(source, draw) {
  for (let round = 0; round < ROUNDS; round++) {
    const store = source.store()
    const result = draw(store)
    if (!store.missing.size) return result
    await source.load(store.missing)
  }
  throw new Error(`Still loading after ${ROUNDS} rounds.`)
}

/**
 * Run `Composer` on `seq`, fully loaded, and return `{ ok, parts, firedRules, error }`.
 * @param {any} source
 * @param {string} seq
 * @param {{ exclude?: string[], fontStyle: string, disableRules?: string[] | null, traceRules?: boolean }} opts
 */
const runOne = (source, seq, opts) => settled(source, store => drawOne(store, seq, opts))

/**
 * @param {any} store
 * @param {string} seq
 * @param {{ exclude?: string[], fontStyle: string, disableRules?: string[] | null, traceRules?: boolean }} opts
 */
function drawOne(store, seq, opts) {
  const c = new Composer(store, opts)
  try {
    const parts = c.compose(seq)
    return { ok: true, parts, firedRules: c.ruleTrace ? [...c.ruleTrace] : [] }
  } catch (error) {
    return { ok: false, parts: [], firedRules: c.ruleTrace ? [...c.ruleTrace] : [], error: /** @type {Error} */ (error).message }
  }
}

/**
 * Score `drawnParts` against `truthParts`.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} stem
 */
function scoreParts(drawnParts, truthParts, stem) {
  return {
    ok: true,
    fixedIoU: fixedIoU(drawnParts, truthParts, size),
    alignedIoU: alignedIoU(drawnParts, truthParts, size),
    frameWidthRatio: frameWidthRatio(drawnParts, truthParts),
    strokeRatio: strokeWidthRatio(drawnParts, truthParts, Math.min(size * 2, 160)),
    minClearance: minInterPartClearance(drawnParts, stem),
  }
}

const benchSets = JSON.parse(readFileSync(BENCH_SETS, 'utf8'))
const idsMap = loadIdsMap()
const fetcher = makeFetcher(exportDir)
const report = { styles: /** @type {Record<string, any>} */ ({}), ablate: ablateRules, ops: opsFilter ? [...opsFilter] : 'all' }

for (const style of styles) {
  const baseUrl = exportDir ? `${resolve(exportDir)}/` : exportsMap[/** @type {keyof typeof exportsMap} */ (style)]
  if (!baseUrl) throw new Error(`Unknown style: ${style}`)
  const source = fromUrl(baseUrl, { fetch: fetcher })
  await source.ready()
  const stem = source.manifest.constants.stem?.[0]?.[0] ?? 80

  const styleReport = { sets: /** @type {Record<string, any>} */ ({}), witnesses: /** @type {any[]} */ ([]) }

  for (const setName of setNames) {
    const chars = [...(benchSets[setName] ?? '')]
    const candidates = []
    for (const char of chars) {
      const seq = idsMap.get(char)
      if (!seq || seq === char) continue
      if (opsFilter && ![...seq].some(ch => opsFilter.has(ch))) continue
      candidates.push({ char, seq })
      if (limit > 0 && candidates.length >= limit) break
    }
    /** @type {Array<{ char: string, seq: string }>} */
    const items = []
    const BATCH = 8
    for (let i = 0; i < candidates.length; i += BATCH) {
      const slice = candidates.slice(i, i + BATCH)
      await Promise.all(slice.flatMap(({ char, seq }) => [
        loadAndCompose(source, char, { fontStyle: style }).catch(() => {}),
        loadAndCompose(source, seq, { fontStyle: style, exclude: [char] }).catch(() => {}),
      ]))
      for (const item of slice) {
        if (await settled(source, store => new Composer(store, { fontStyle: style }).glyph(item.char))) items.push(item)
      }
    }

    const baseRows = []
    const ablatedRows = []
    /** @type {Record<string, number>} */
    const firedCounts = {}

    for (const { char, seq } of items) {
      const glyph = await settled(source, store => new Composer(store, { fontStyle: style }).glyph(char))
      if (!glyph) continue
      const truthParts = [placed(glyph, glyph.box, glyph.box, 0, `truth ${char}`)]

      const base = await runOne(source, seq, { exclude: [char], fontStyle: style, traceRules: true })
      for (const id of base.firedRules) firedCounts[id] = (firedCounts[id] ?? 0) + 1
      baseRows.push(base.ok ? { char, ...scoreParts(base.parts, truthParts, stem) } : { char, ok: false })

      if (ablateRules.length) {
        const cand = await runOne(source, seq, { exclude: [char], fontStyle: style, disableRules: ablateRules })
        ablatedRows.push(cand.ok ? { char, ...scoreParts(cand.parts, truthParts, stem) } : { char, ok: false })
      }
    }

    const baseline = summarizeMetrics(baseRows)
    const entry = {
      baseline,
      firedCounts,
      ...(ablateRules.length
        ? (() => {
            const candidate = summarizeMetrics(ablatedRows)
            return { candidate, verdict: ablationVerdict(baseline, candidate) }
          })()
        : {}),
    }
    styleReport.sets[setName] = entry
  }

  if (runWitnesses) {
    const targetRules = ablateRules.length
      ? ablateRules.map(id => RULES_BY_ID.get(id)).filter(Boolean)
      : RULES.filter(r => !opsFilter || r.ops.some(op => opsFilter.has(op)))
    const witnessSeqs = [...new Set(targetRules.flatMap(r => r ? r.witnesses : []))]
    for (const seq of witnessSeqs) {
      try { await loadAndCompose(source, seq, { fontStyle: style }) } catch {}
      const base = await runOne(source, seq, { fontStyle: style, traceRules: true })
      if (!base.ok) {
        styleReport.witnesses.push({ seq, ok: false, error: base.error })
        continue
      }
      if (!ablateRules.length) {
        styleReport.witnesses.push({ seq, ok: true, firedRules: base.firedRules })
      } else {
        const cand = await runOne(source, seq, { fontStyle: style, disableRules: ablateRules })
        styleReport.witnesses.push(
          cand.ok
            ? {
                seq,
                ok: true,
                firedRules: base.firedRules,
                vsBaselineFixedIoU: Math.round(fixedIoU(cand.parts, base.parts, size) * 1000) / 1000,
                vsBaselineAlignedIoU: Math.round(alignedIoU(cand.parts, base.parts, size) * 1000) / 1000,
              }
            : { seq, ok: false, firedRules: base.firedRules, error: cand.error },
        )
      }
    }
  }

  report.styles[style] = styleReport
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2))
} else {
  for (const [style, data] of Object.entries(report.styles)) {
    console.log(`\n=== ${style} (ops=${opsArg}${ablateRules.length ? `, ablate=${ablateRules.join(',')}` : ''}) ===`)
    for (const [setName, entry] of Object.entries(data.sets)) {
      const b = entry.baseline
      console.log(`  [${setName}] n=${b.drawn}/${b.count} fixed=${b.fixedMean} (p10=${b.fixedP10}) aligned=${b.alignedMean} (p10=${b.alignedP10}) width=${b.frameWidthMedian} stroke=${b.strokeRatioMedian.join('/')}`)
      if (Object.keys(entry.firedCounts).length) {
        console.log(`    fired: ${Object.entries(entry.firedCounts).map(([k, v]) => `${k}=${v}`).join(', ')}`)
      }
      if (entry.candidate) {
        const c = entry.candidate, v = entry.verdict
        console.log(`    ablated: n=${c.drawn}/${c.count} fixed=${c.fixedMean} (${v.deltas.fixedMean >= 0 ? '+' : ''}${v.deltas.fixedMean}) p10=${c.fixedP10} aligned=${c.alignedMean} -> ${v.pass ? 'PASS' : `FAIL (${v.reasons.join('; ')})`}`)
      }
    }
    if (data.witnesses.length) {
      console.log('  [witnesses]')
      for (const w of data.witnesses) {
        if (!w.ok) console.log(`    ${w.seq}: ERR ${w.error}`)
        else if (w.vsBaselineFixedIoU !== undefined) console.log(`    ${w.seq}: fixed=${w.vsBaselineFixedIoU} aligned=${w.vsBaselineAlignedIoU} fired=[${w.firedRules.join(',')}]`)
        else console.log(`    ${w.seq}: fired=[${w.firedRules.join(',')}]`)
      }
    }
  }
}
