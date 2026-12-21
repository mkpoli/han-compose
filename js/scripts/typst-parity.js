// @ts-check
// The Typst sample sheet's parity data: every sample drawn by the Typst package, the published JS
// export and the checkout's Python composer, scored against each other and against the style font's
// own glyph, then the sheet compiled.
//
//   bun scripts/typst-parity.js [--styles sans,serif] [--python-project DIR] [--out FILE.pdf]
//
// The Typst package draws from a glyph table this script writes from the checkout's Python composer;
// JS draws from the published exports, Python from the checkout itself under `--python-project`
// (default: this repository). Every drawing is rasterised by Typst at 96 px, the style fonts read
// from that checkout's `cache/fonts`, and the scores are the intersection over union of ink.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cachedFetch } from '../bin/export-cache.js'
import { compose } from '../src/loader.js'
import { drawingSvg } from '../src/drawing-svg.js'
import { exportSource, sourceFor } from '../src/source.js'
import { FONT_STYLES, PUBLIC_EXPORTS, TABLE_FORMAT, eachLimited, svgRecord, tableKey } from '../src/typst.js'

const args = process.argv.slice(2)
const flag = (/** @type {string} */ name) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : undefined }
const ROOT = resolve(import.meta.dirname, '..', '..')
const TYPST = join(ROOT, 'typst')
const DIR = join(TYPST, 'samples')
const SHEET = join(DIR, 'samples.typ')
const PARITY = join(DIR, 'parity.json')
const WORK = join(DIR, '.parity')
const python = resolve(flag('--python-project') ?? ROOT)
// The style fonts from the checkout's cache, without the variable Noto CJK files: Typst would take
// them for the families the installed Noto CJK fonts name, and draws them as empty boxes.
const fontPath = join(DIR, '.fonts')
rmSync(fontPath, { recursive: true, force: true })
mkdirSync(fontPath, { recursive: true })
for (const name of readdirSync(join(python, 'cache', 'fonts'))) {
  if (/\.(ttf|otf|ttc)$/i.test(name) && !/^Noto.*CJK.*-VF/i.test(name)) symlinkSync(join(python, 'cache', 'fonts', name), join(fontPath, name))
}
const styles = (flag('--styles') ?? FONT_STYLES.join(',')).split(',')
for (const style of styles) if (!FONT_STYLES.includes(/** @type {any} */ (style))) throw new Error(`no style ${style}`)
const out = resolve(flag('--out') ?? join(DIR, 'samples.pdf'))
const typstArgs = ['--root', TYPST, '--font-path', fontPath, '--input', `styles=${styles.join(',')}`]
/** Raster size in pixels, as `bench` scores at. */
const SIZE = 96

/** @type {{ sets: { id: string, rows: { ids: string, char: string }[] }[], sequences: Record<string, string> }} */
const samples = JSON.parse(readFileSync(join(DIR, 'samples.json'), 'utf8'))
const rows = [...new Map(samples.sets.flatMap(set => set.rows).map(row => [tableKey(row.ids, row.char), row])).values()]

/** Runs a command, failing with its error output unless it exits with an `allowed` status. @param {string} command @param {string[]} argv @param {import('node:child_process').SpawnSyncOptions} [options] @param {number[]} [allowed] */
function run(command, argv, options = {}, allowed = [0]) {
  const result = spawnSync(command, argv, { encoding: 'utf8', maxBuffer: 1 << 28, ...options })
  if (result.error) throw result.error
  if (!allowed.includes(/** @type {number} */ (result.status))) throw new Error(`${command} ${argv.slice(0, 2).join(' ')}: ${result.signal ? `killed by ${result.signal}` : `exit ${result.status}`} ${String(result.stderr).trim().slice(-2000)}`)
  return String(result.stdout)
}

/** Draws `items` in `style` with the checkout's Python composer, once more where the process was killed. @param {string} style @param {{ sequence: string, exclude: string[] }[]} items */
function drawPython(style, items) {
  const input = JSON.stringify(items)
  const argv = ['run', '--project', python, 'python', join(ROOT, 'scripts', 'compose_ids.py'), 'draw-json', '--style', style]
  const attempt = () => JSON.parse(run('uv', argv, { input, cwd: python }))
  try {
    return attempt()
  } catch (error) {
    console.error(`${style}: Python stopped (${/** @type {Error} */ (error).message.slice(0, 200)}); drawing again`)
    return attempt()
  }
}

const previous = existsSync(PARITY) ? JSON.parse(readFileSync(PARITY, 'utf8')) : null

/** @type {Record<string, Record<string, { js: string | null, python: string | null, iou: Record<string, number | null> }>>} */
const parity = {}
/** @type {Record<string, Record<string, string>>} */
const passageDrawings = {}
/**
 * What Python's drawings are kept under: the checkout's commit and the files it draws from that git
 * does not track (fonts and models in `cache/`), or null where its tracked files differ from the commit.
 */
const commit = (() => {
  const status = spawnSync('git', ['-C', python, 'status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' })
  if (status.status !== 0 || status.stdout.trim()) return null
  const head = spawnSync('git', ['-C', python, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
  if (!head) return null
  const inputs = createHash('sha256')
  for (const dir of ['fonts', 'compose'].map(name => join(python, 'cache', name)).filter(existsSync)) {
    for (const name of readdirSync(dir).sort()) {
      const file = statSync(join(dir, name))
      if (file.isFile()) inputs.update(`${name} ${file.size} ${file.mtimeMs}\n`)
    }
  }
  return `${head} ${inputs.digest('hex').slice(0, 16)}`
})()
const get = cachedFetch(Object.values(PUBLIC_EXPORTS))
for (const style of styles) {
  console.error(`${style}: JS`)
  const base = PUBLIC_EXPORTS[style]
  const exported = exportSource(base, { fetch: get })
  parity[style] = {}
  await eachLimited(rows, 8, async row => {
    const exclude = row.char ? [row.char] : []
    let svg = null
    try {
      svg = drawingSvg(await compose(sourceFor(row.ids, { base, fontStyle: style, exported }), row.ids, { fontStyle: style, exclude }))
    } catch (error) {
      // Scored as missing, and said, so a download that failed is not taken for a drawing the composer cannot make.
      console.error(`${style} ${row.ids}${row.char ? ` without ${row.char}` : ''}: JS ${/** @type {Error} */ (error).message}`)
    }
    parity[style][tableKey(row.ids, row.char)] = { js: svg, python: null, iou: {} }
  })
  // Python's drawings are kept per style under the checkout's commit, and only those missing are drawn.
  const kept = join(DIR, `.python-${style}.json`)
  const cache = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : null
  const sequenceRows = Object.entries(samples.sequences)
  const sequenceKey = createHash('sha256').update(JSON.stringify(sequenceRows)).digest('hex').slice(0, 16)
  const savedPassages = commit && cache?.passages?.commit === commit && cache.passages.key === sequenceKey
  /** @type {Record<string, string | null>} */
  const passages = savedPassages ? { ...cache.passages.drawings } : {}
  /** @type {Record<string, string | null>} */
  const drawings = commit && cache?.commit === commit ? cache.drawings : {}
  const todo = rows.filter(row => !(tableKey(row.ids, row.char) in drawings))
  console.error(`${style}: Python, ${todo.length} to draw`)
  if (todo.length) {
    const drawn = drawPython(style, todo.map(row => ({ sequence: row.ids, exclude: row.char ? [row.char] : [] })))
    todo.forEach((row, at) => { drawings[tableKey(row.ids, row.char)] = drawn[at] })
    if (commit) writeFileSync(kept, JSON.stringify({ commit, drawings, ...(savedPassages ? { passages: { commit, key: sequenceKey, drawings: passages } } : {}) }))
  }
  for (const row of rows) parity[style][tableKey(row.ids, row.char)].python = drawings[tableKey(row.ids, row.char)] ?? null
  // The passages' drawings, kept the same way, for the Typst table and the composed passages.
  const passageTodo = sequenceRows.filter(([char]) => !(char in passages))
  console.error(`${style}: Python passages, ${passageTodo.length} to draw`)
  if (passageTodo.length) {
    const drawn = drawPython(style, passageTodo.map(([char, ids]) => ({ sequence: ids, exclude: [char] })))
    passageTodo.forEach(([char], at) => { passages[char] = drawn[at] })
    if (commit) writeFileSync(kept, JSON.stringify({ commit, drawings, passages: { commit, key: sequenceKey, drawings: passages } }))
  }
  passageDrawings[style] = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(passages).filter(([, svg]) => typeof svg === 'string')))
}

// The Typst glyph table, from the checkout's drawings: the table rows and the passages.
/** @type {{ format: number, bases: Record<string, string>, glyphs: Record<string, Record<string, { path: (string | number)[][] } | { svg: string }>> }} */
const glyphs = { format: TABLE_FORMAT, bases: {}, glyphs: {} }
for (const style of styles) {
  /** @type {Record<string, { path: (string | number)[][] } | { svg: string }>} */
  const records = {}
  for (const row of rows) {
    const svg = parity[style][tableKey(row.ids, row.char)].python
    if (svg) records[tableKey(row.ids, row.char)] = svgRecord(svg)
  }
  for (const [char, ids] of Object.entries(samples.sequences)) {
    const svg = passageDrawings[style]?.[char]
    if (svg) records[tableKey(ids, char)] = svgRecord(svg)
  }
  glyphs.glyphs[style] = Object.fromEntries(Object.entries(records).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
  glyphs.bases[style] = `python:${commit ?? 'working tree'}`
}
writeFileSync(join(DIR, 'han-glyphs.json'), JSON.stringify(glyphs) + '\n')
console.error('wrote the glyph table from the checkout')

// One 96 px page per drawing: Typst, JS, Python and the font's glyph of each sample in each style.
const KINDS = /** @type {const} */ (['typst', 'js', 'python', 'font'])
rmSync(WORK, { recursive: true, force: true })
mkdirSync(WORK, { recursive: true })
writeFileSync(join(WORK, 'drawings.json'), JSON.stringify(parity))
writeFileSync(join(WORK, 'raster.typ'), `#import "/lib.typ": han-compose, lifts
#let han = han-compose(glyphs: path("/samples/han-glyphs.json"))
#let drawings = json("drawings.json")
#let rows = json(bytes(${JSON.stringify(JSON.stringify(rows))}))
#let fonts = json("/samples/fonts.json")
#set page(width: ${SIZE}pt, height: ${SIZE}pt, margin: 0pt, fill: white)
// Text edges at the em's top and foot, so han takes the whole 1000-unit box.
#set text(size: ${SIZE}pt, top-edge: 0.88em, bottom-edge: -0.12em)
#let blank = []
#let pages = ()
#for style in ${JSON.stringify(styles).replace('[', '(').replace(/]$/, ',)')} {
  for row in rows {
    let key = if row.char == "" { row.ids } else { row.ids + "\\u{1f}" + row.char }
    let entry = drawings.at(style).at(key)
    let svg(s) = if s == none { [] } else { place(top + left, image(bytes(s), format: "svg", width: 1em, height: 1em)) }
    let font = if row.char == "" { [] } else {
      place(top + left, dy: 0.88em - lifts.at(style, default: 0) * 1em / 1000, text(font: fonts.at(style), fallback: false, top-edge: "baseline", bottom-edge: "baseline", row.char))
    }
    pages += (place(top + left, han(row.ids, style: style, exclude: row.char, fill: black, baseline: 12%)), svg(entry.js), svg(entry.python), font)
  }
}
#pages.join(pagebreak())
`)
console.error('rasterising')
run('typst', ['compile', join(WORK, 'raster.typ'), join(WORK, 'page-{0p}.png'), '--ppi', '72', ...typstArgs])
const pages = readdirSync(WORK).filter(name => name.startsWith('page-')).sort()
const expected = styles.length * rows.length * KINDS.length
if (pages.length !== expected) throw new Error(`${pages.length} pages rasterised, ${expected} expected`)
const gray = execFileSync('magick', [...pages.map(name => join(WORK, name)), '-colorspace', 'Gray', '-depth', '8', 'gray:-'], { maxBuffer: 1 << 30 })
const area = SIZE * SIZE
if (gray.length !== pages.length * area) throw new Error(`${gray.length} grey bytes, ${pages.length * area} expected`)
/** Ink of one page: pixels darker than mid-grey. @param {number} page */
const ink = page => { const mask = new Uint8Array(area); for (let i = 0; i < area; i++) mask[i] = gray[page * area + i] < 128 ? 1 : 0; return mask }
/** Intersection over union of two masks, or null where either has no ink. @param {Uint8Array} a @param {Uint8Array} b */
const iou = (a, b) => {
  let both = 0, either = 0, inkA = 0, inkB = 0
  for (let i = 0; i < area; i++) { both += a[i] & b[i]; either += a[i] | b[i]; inkA += a[i]; inkB += b[i] }
  return inkA && inkB ? both / either : null
}
let page = 0
for (const style of styles) {
  for (const row of rows) {
    const [typst, js, py, font] = KINDS.map(() => ink(page++))
    const entry = parity[style][tableKey(row.ids, row.char)]
    entry.iou = {
      'typst-python': entry.python ? iou(typst, py) : null,
      'python-js': entry.python ? iou(py, js) : null,
      'typst-font': row.char ? iou(typst, font) : null,
      'python-font': row.char && entry.python ? iou(py, font) : null,
    }
  }
}
// Styles not run this time are kept only where they were drawn from the exports named now.
const kept = Object.fromEntries(Object.entries(previous?.styles ?? {})
  .filter(([style]) => previous?.exports?.[style] === PUBLIC_EXPORTS[/** @type {keyof typeof PUBLIC_EXPORTS} */ (style)]))
writeFileSync(PARITY, JSON.stringify({ format: 1, exports: PUBLIC_EXPORTS, styles: { ...kept, ...parity } }) + '\n')
rmSync(WORK, { recursive: true, force: true })

for (const style of styles) {
  const entries = Object.values(parity[style])
  const mean = (/** @type {string} */ name) => {
    const values = entries.map(entry => entry.iou[name]).filter(value => typeof value === 'number')
    return values.length ? (values.reduce((a, b) => a + /** @type {number} */ (b), 0) / values.length).toFixed(3) : '–'
  }
  const low = entries.filter(entry => (entry.iou['typst-python'] ?? 1) < 0.98).length
  console.log(`${style}\tT–P ${mean('typst-python')}\tP–J ${mean('python-js')}\tT–F ${mean('typst-font')}\tP–F ${mean('python-font')}\tT–P below 0.98: ${low}`)
}
console.error('compiling the sheet')
run('typst', ['compile', SHEET, out, ...typstArgs])
console.error(out)
