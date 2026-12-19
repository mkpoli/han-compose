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
// --python-project DIR (draw every missing style from that checkout's Python composer; a checkout
// does this by default), --published (use the exports even in a checkout), --keep (keep glyphs the
// document no longer uses). Export files are cached on disk under $XDG_CACHE_HOME/han-compose/exports,
// since an export's files never change under its URL.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { cachedFetch } from './export-cache.js'
import { compose } from '../src/loader.js'
import { exportSource, sourceFor } from '../src/source.js'
import { FONT_STYLES, PUBLIC_EXPORTS, TABLE_FORMAT, eachLimited, glyphRecord, isTable, missingSequences, readTable, svgRecord, tableKey } from '../src/typst.js'

/** Drawings made at once from one export. */
const CONCURRENCY = 8

const USAGE = `usage: han-compose-typst <sync|compile|watch> DOC.typ [OUT] [--glyphs FILE] [--export STYLE=URL]... [--python-project DIR] [--published] [--keep] [-- TYPST OPTIONS]`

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
  let glyphs = null, keep = false, pythonProject = null, exports = 0, published = false
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (arg === '--glyphs') glyphs = rest[++i]
    else if (arg === '--keep') keep = true
    else if (arg === '--published') published = true
    else if (arg === '--python-project') {
      const value = rest[++i]
      if (!value) fail('--python-project takes a checkout directory')
      pythonProject = resolve(value)
      if (!existsSync(join(pythonProject, 'scripts', 'compose_ids.py'))) {
        fail(`--python-project needs a han-compose checkout with scripts/compose_ids.py: ${pythonProject}`)
      }
    }
    else if (arg === '--export') {
      exports++
      const [style, ...url] = String(rest[++i]).split('=')
      if (!FONT_STYLES.includes(/** @type {any} */ (style)) || !url.length) fail(`--export takes STYLE=URL, STYLE one of ${FONT_STYLES.join(', ')}`)
      const base = url.join('=')
      bases[style] = base.endsWith('/') ? base : `${base}/`
    } else if (arg.startsWith('-')) fail(`unknown option ${arg}`)
    else positional.push(arg)
  }
  if (pythonProject && exports) fail('--python-project draws every style from the checkout; it cannot take --export')
  if (pythonProject && published) fail('--published and --python-project choose different drawings')
  if (!pythonProject && !exports && !published) {
    pythonProject = findCheckout(process.cwd()) ?? findCheckout(import.meta.dirname)
  }
  if (!['sync', 'compile', 'watch'].includes(command) || !positional.length || positional.length > (command === 'sync' ? 1 : 2)) fail(USAGE)
  const doc = resolve(positional[0])
  return { command, doc, out: positional[1], glyphs: resolve(glyphs ?? join(dirname(doc), 'han-glyphs.json')), bases, pythonProject, keep, typst }
}

/** @returns {never} */
function fail(/** @type {string} */ message) {
  console.error(message)
  process.exit(2)
}

/** Whether `dir` is a han-compose checkout whose Python composer can draw. @param {string} dir */
function isCheckout(dir) {
  return existsSync(join(dir, 'scripts', 'compose_ids.py'))
    && existsSync(join(dir, 'pyproject.toml'))
    && existsSync(join(dir, 'typst', 'typst.toml'))
}

/** The nearest han-compose checkout containing `dir` or one of its ancestors. @param {string} dir */
function findCheckout(dir) {
  for (;;) {
    if (isCheckout(dir)) return dir
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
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

/**
 * The table base of a checkout's Python composer: its HEAD and a digest of the composer's source
 * files, so a table drawn from another commit or another checkout is drawn again.
 * @param {string} project
 */
function pythonBase(project) {
  const git = (/** @type {string[]} */ args) => {
    const result = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8' })
    return result.status === 0 ? String(result.stdout).trim() : ''
  }
  const head = git(['rev-parse', 'HEAD']) || 'unknown'
  const hash = createHash('sha256')
  /** @param {string} file */
  const add = file => {
    const stats = statSync(file)
    hash.update(`${file} ${stats.size} ${stats.mtimeMs}\n`)
  }
  /** @param {string} folder */
  const walk = folder => {
    if (!existsSync(folder)) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === '__pycache__') continue
      const file = join(folder, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (entry.isFile() && !file.endsWith('.pyc')) add(file)
    }
  }
  for (const folder of [join(project, 'src', 'han_compose'), join(project, 'data'), join(project, 'scripts')]) walk(folder)
  const cache = process.env.HAN_COMPOSE_CACHE || join(project, 'cache')
  for (const folder of [join(cache, 'fonts'), join(cache, 'compose')]) walk(folder)
  if (process.env.COMPOSE_GUIDE) walk(process.env.COMPOSE_GUIDE)
  if (process.env.COMPOSE_LAYOUT && existsSync(process.env.COMPOSE_LAYOUT)) add(process.env.COMPOSE_LAYOUT)
  for (const name of ['HAN_COMPOSE_CACHE', 'COMPOSE_GUIDE', 'COMPOSE_LAYOUT']) {
    if (process.env[name]) hash.update(`${name}=${process.env[name]}\n`)
  }
  return `python:${project}:${head}:${hash.digest('hex').slice(0, 12)}`
}

/**
 * Draws `sequences` in `style` with a checkout's Python composer, returning one SVG or null each.
 * @param {string} project @param {string} style @param {{ ids: string, exclude: string[] }[]} sequences
 * @returns {(string | null)[]}
 */
function drawPython(project, style, sequences) {
  const result = spawnSync('uv', ['run', '--project', project, 'python', join(project, 'scripts', 'compose_ids.py'), 'draw-json', '--style', style], {
    input: JSON.stringify(sequences.map(({ ids, exclude }) => ({ sequence: ids, exclude }))),
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    cwd: project,
  })
  if (result.error) throw result.error
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.status !== 0 || result.signal) {
    const how = result.signal ? `was killed by ${result.signal}` : `exited with ${result.status}`
    const tail = String(result.stderr).trim().split('\n').slice(-1)[0]
    throw new Error(`the checkout composer ${how}${tail ? `: ${tail}` : ''}`)
  }
  /** @type {unknown} */
  let svgs
  try {
    svgs = JSON.parse(result.stdout)
  } catch {
    throw new Error('the checkout composer printed no drawings')
  }
  if (!Array.isArray(svgs) || svgs.length !== sequences.length) {
    throw new Error(`the checkout composer returned ${Array.isArray(svgs) ? svgs.length : 'no'} drawings for ${sequences.length} sequences`)
  }
  return /** @type {(string | null)[]} */ (svgs)
}

/** The sequences the document asks for, as `#han` records them. */
function wantedSequences(/** @type {ReturnType<typeof parseArgs>} */ options) {
  const result = spawnSync('typst', ['eval', 'query(<han-compose>).map(m => m.value)', '--in', options.doc, ...sharedArgs(options.typst)], { encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr.trim() || `typst eval exited with ${result.status}`)
  /** @type {{ ids: string, style: string, exclude?: string }[]} */
  const values = JSON.parse(result.stdout)
  return values.filter(value => typeof value?.ids === 'string' && typeof value?.style === 'string')
}

/** Draws what the table lacks and writes it. Returns whether the table changed. */
async function sync(/** @type {ReturnType<typeof parseArgs>} */ options) {
  const text = existsSync(options.glyphs) ? readFileSync(options.glyphs, 'utf8') : null
  // The document reads the table, so it must be one the package reads before it can be queried.
  if (!isTable(text)) writeFileSync(options.glyphs, JSON.stringify({ format: TABLE_FORMAT, bases: {}, glyphs: {} }) + '\n')
  const wanted = wantedSequences(options)
  const pythonProject = options.pythonProject
  const pythonSources = pythonProject
    ? Object.fromEntries(FONT_STYLES.map(style => [style, pythonBase(pythonProject)]))
    : null
  const bases = pythonSources ?? options.bases
  const table = readTable(text, bases)
  const missing = missingSequences(wanted, table)
  const get = cachedFetch(Object.values(options.bases))
  let drawn = 0, failed = 0
  for (const [style, sequences] of missing) {
    const base = bases[style]
    if (pythonProject) {
      if (!sequences.length) continue
      if (sequences.length > 20) console.error(`${style}: drawing ${sequences.length} from the checkout`)
      let svgs
      try {
        svgs = drawPython(pythonProject, style, sequences)
      } catch (error) {
        console.error(`${style}: ${/** @type {Error} */ (error).message}`)
        failed += sequences.length
        continue
      }
      sequences.forEach(({ key }, at) => {
        const svg = svgs[at]
        if (typeof svg !== 'string') {
          failed++
          return
        }
        ;(table.glyphs[style] ??= {})[key] = svgRecord(svg)
        table.bases[style] = base
        drawn++
      })
      continue
    }
    if (!base) {
      console.error(`${style}: no export for this style`)
      failed += sequences.length
      continue
    }
    const exported = exportSource(base, { fetch: get })
    if (sequences.length > 20) console.error(`${style}: drawing ${sequences.length}`)
    await eachLimited(sequences, CONCURRENCY, async ({ ids, exclude, key }) => {
      try {
        const drawing = await compose(sourceFor(ids, { base, fontStyle: style, exported }), ids, { fontStyle: style, exclude })
        ;(table.glyphs[style] ??= {})[key] = glyphRecord(drawing)
        table.bases[style] = base
        drawn++
      } catch (error) {
        console.error(`${style} ${ids}${exclude.length ? ` without ${exclude.join('')}` : ''}: ${/** @type {Error} */ (error).message}`)
        failed++
      }
    })
  }
  if (!options.keep) {
    const used = new Set(wanted.map(({ ids, style, exclude }) => `${style}\u0000${tableKey(ids, exclude)}`))
    for (const [style, glyphs] of Object.entries(table.glyphs)) {
      for (const key of Object.keys(glyphs)) if (!used.has(`${style}\u0000${key}`)) delete glyphs[key]
      if (!Object.keys(glyphs).length) { delete table.glyphs[style]; delete table.bases[style] }
    }
  }
  // Keys in a stable order, so a table under version control changes only where its glyphs do.
  /** @param {[string, unknown]} a @param {[string, unknown]} b */
  const byKey = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)
  const sorted = {
    format: TABLE_FORMAT,
    bases: Object.fromEntries(Object.entries(table.bases).sort(byKey)),
    glyphs: Object.fromEntries(Object.entries(table.glyphs).sort(byKey).map(([style, glyphs]) => [style, Object.fromEntries(Object.entries(glyphs).sort(byKey))])),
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
