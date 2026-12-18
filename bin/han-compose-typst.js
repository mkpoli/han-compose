#!/usr/bin/env node
// @ts-check
// Draws every sequence a Typst document asks for with `#han(...)` into the glyph table the document
// reads, then compiles or watches it.
//
//   han-compose-typst sync    DOC.typ            [options] [-- typst options]
//   han-compose-typst compile DOC.typ [OUT.pdf]  [options] [-- typst options]
//   han-compose-typst watch   DOC.typ [OUT.pdf]  [options] [-- typst options]
//
// Options: --glyphs FILE (default: han-glyphs.json beside DOC), --export STYLE=URL (repeatable),
// --keep (keep glyphs the document no longer uses). Export files are cached on disk under
// $XDG_CACHE_HOME/han-compose/exports, since an export's files never change under its URL.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { compose } from '../src/loader.js'
import { exportSource, sourceFor } from '../src/source.js'
import { FONT_STYLES, PUBLIC_EXPORTS, TABLE_FORMAT, glyphRecord, isTable, missingSequences, readTable } from '../src/typst.js'

const USAGE = `usage: han-compose-typst <sync|compile|watch> DOC.typ [OUT] [--glyphs FILE] [--export STYLE=URL]... [--keep] [-- TYPST OPTIONS]`

/** Typst options `eval` shares with `compile`; the rest go to compile and watch alone. */
const SHARED = new Set(['--root', '--font-path', '--input', '--ignore-system-fonts', '--ignore-embedded-fonts', '--package-path', '--package-cache-path', '--features', '--target'])
const SHARED_FLAGS = new Set(['--ignore-system-fonts', '--ignore-embedded-fonts'])

function parseArgs(/** @type {string[]} */ argv) {
  const split = argv.indexOf('--')
  const own = split < 0 ? argv : argv.slice(0, split)
  const typst = split < 0 ? [] : argv.slice(split + 1)
  const [command, ...rest] = own
  /** @type {string[]} */
  const positional = []
  const bases = { ...PUBLIC_EXPORTS }
  let glyphs = null, keep = false
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (arg === '--glyphs') glyphs = rest[++i]
    else if (arg === '--keep') keep = true
    else if (arg === '--export') {
      const [style, ...url] = String(rest[++i]).split('=')
      if (!FONT_STYLES.includes(/** @type {any} */ (style)) || !url.length) fail(`--export takes STYLE=URL, STYLE one of ${FONT_STYLES.join(', ')}`)
      const base = url.join('=')
      bases[style] = base.endsWith('/') ? base : `${base}/`
    } else if (arg.startsWith('-')) fail(`unknown option ${arg}`)
    else positional.push(arg)
  }
  if (!['sync', 'compile', 'watch'].includes(command) || !positional.length || positional.length > (command === 'sync' ? 1 : 2)) fail(USAGE)
  const doc = resolve(positional[0])
  return { command, doc, out: positional[1], glyphs: resolve(glyphs ?? join(dirname(doc), 'han-glyphs.json')), bases, keep, typst }
}

/** @returns {never} */
function fail(/** @type {string} */ message) {
  console.error(message)
  process.exit(2)
}

/** The Typst options `eval` accepts, out of those given for compiling. @param {string[]} args */
function sharedArgs(args) {
  const out = []
  for (let i = 0; i < args.length; i++) {
    const [name] = args[i].split('=')
    if (!SHARED.has(name)) continue
    out.push(args[i])
    if (!args[i].includes('=') && !SHARED_FLAGS.has(name) && i + 1 < args.length) out.push(args[++i])
  }
  return out
}

/** A fetch that keeps each export file on disk after its first download. */
function cachedFetch(/** @type {string[]} */ bases) {
  const root = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'han-compose', 'exports')
  return async (/** @type {string | URL | Request} */ input, /** @type {RequestInit} */ init) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!bases.some(base => url.startsWith(base))) return fetch(input, init)
    const file = join(root, createHash('sha256').update(url).digest('hex'))
    if (existsSync(file)) return new Response(readFileSync(file))
    const response = await fetch(input, init)
    if (!response.ok) return response
    const body = new Uint8Array(await response.arrayBuffer())
    mkdirSync(root, { recursive: true })
    writeFileSync(file, body)
    return new Response(body, { status: response.status, headers: response.headers })
  }
}

/** The sequences the document asks for, as `#han` records them. */
function wantedSequences(/** @type {ReturnType<typeof parseArgs>} */ options) {
  const result = spawnSync('typst', ['eval', 'query(<han-compose>).map(m => m.value)', '--in', options.doc, ...sharedArgs(options.typst)], { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr.trim() || `typst eval exited with ${result.status}`)
  /** @type {{ ids: string, style: string }[]} */
  const values = JSON.parse(result.stdout)
  return values.filter(value => typeof value?.ids === 'string' && typeof value?.style === 'string')
}

/** Draws what the table lacks and writes it. Returns whether the table changed. */
async function sync(/** @type {ReturnType<typeof parseArgs>} */ options) {
  const text = existsSync(options.glyphs) ? readFileSync(options.glyphs, 'utf8') : null
  // The document reads the table, so it must be one the package reads before it can be queried.
  if (!isTable(text)) writeFileSync(options.glyphs, JSON.stringify({ format: TABLE_FORMAT, bases: {}, glyphs: {} }) + '\n')
  const wanted = wantedSequences(options)
  const table = readTable(text, options.bases)
  const missing = missingSequences(wanted, table)
  const get = cachedFetch(Object.values(options.bases))
  let drawn = 0, failed = 0
  for (const [style, sequences] of missing) {
    const base = options.bases[style]
    if (!base) {
      console.error(`${style}: no export for this style`)
      failed += sequences.length
      continue
    }
    const exported = exportSource(base, { fetch: get })
    for (const ids of sequences) {
      try {
        const drawing = await compose(sourceFor(ids, { base, fontStyle: style, exported }), ids, { fontStyle: style })
        ;(table.glyphs[style] ??= {})[ids] = glyphRecord(drawing)
        table.bases[style] = base
        drawn++
      } catch (error) {
        console.error(`${style} ${ids}: ${/** @type {Error} */ (error).message}`)
        failed++
      }
    }
  }
  if (!options.keep) {
    const used = new Set(wanted.map(({ ids, style }) => `${style}\u0000${ids}`))
    for (const [style, glyphs] of Object.entries(table.glyphs)) {
      for (const ids of Object.keys(glyphs)) if (!used.has(`${style}\u0000${ids}`)) delete glyphs[ids]
      if (!Object.keys(glyphs).length) { delete table.glyphs[style]; delete table.bases[style] }
    }
  }
  // Keys in a stable order, so a table under version control changes only where its glyphs do.
  const sorted = {
    format: TABLE_FORMAT,
    bases: Object.fromEntries(Object.entries(table.bases).sort()),
    glyphs: Object.fromEntries(Object.entries(table.glyphs).sort().map(([style, glyphs]) => [style, Object.fromEntries(Object.entries(glyphs).sort())])),
  }
  const next = JSON.stringify(sorted) + '\n'
  const changed = next !== readFileSync(options.glyphs, 'utf8')
  if (changed) writeFileSync(options.glyphs, next)
  const where = relative(process.cwd(), options.glyphs) || options.glyphs
  // Watching, a sync that draws nothing says nothing.
  if (drawn || failed || options.command !== 'watch') console.error(`${where}: ${wanted.length} uses, ${drawn} drawn${failed ? `, ${failed} failed` : ''}`)
  return { changed, failed }
}

const options = parseArgs(process.argv.slice(2))
const typstOutput = options.out ? [options.out] : []

if (options.command === 'watch') {
  // Typst watches the document and the table; each time it compiles, the table is synced, and a
  // table that changes makes it compile again. A sync that draws nothing changes nothing.
  let running = Promise.resolve()
  const again = () => { running = running.then(() => sync(options)).then(() => {}, error => console.error(error.message)) }
  again()
  await running
  const child = spawn('typst', ['watch', options.doc, ...typstOutput, ...options.typst], { stdio: ['inherit', 'inherit', 'pipe'] })
  child.stderr.on('data', chunk => {
    process.stderr.write(chunk)
    if (/compiled (successfully|with warnings)/.test(String(chunk))) again()
  })
  child.on('exit', code => process.exit(code ?? 0))
  for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM'])) process.on(signal, () => { child.kill(signal); process.exit(130) })
} else {
  let result
  try { result = await sync(options) } catch (error) { fail(/** @type {Error} */ (error).message) }
  if (options.command === 'compile') {
    const compiled = spawnSync('typst', ['compile', options.doc, ...typstOutput, ...options.typst], { stdio: 'inherit' })
    process.exitCode = compiled.status ?? 1
  } else if (result.failed) process.exitCode = 1
}
