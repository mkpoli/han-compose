#!/usr/bin/env node
// @ts-check
// Sets a text that mixes ordinary characters and description sequences as one SVG or PNG.
//
//   han-compose-text TEXT|FILE|- --out page.png [--style regular] [--title 清明] [--vertical]
//                    [--size 64] [--wrap 20] [--leading 1.5] [--spacing 0] [--export URL|FOLDER]
//                    [--max 600] [--timeout 60] [--report page.json]
//
// `-` reads the text from standard input. `{base|gloss}` sets a small gloss. `--max` is the most
// characters taken, a sequence, a gloss's character and a line end each counting as one; `--timeout`
// is in seconds; `--report` writes `{width, height, missing, kanjivg}` as JSON. Ends with
//   0  drawn whole
//   1  drawn, with a frame for each character that could not be drawn (listed on stderr)
//   2  called wrongly, or given no text, too long a text or too large a page
//   3  out of time
//   4  the drawing failed, or could not be written
// and writes no file from 2 on. Export files are kept on disk after their first download; from a
// folder that holds a whole export nothing is downloaded or kept.
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { cachedFetch, folderFetch } from './export-cache.js'
import { exportSource } from '../src/source.js'
import { composeText, textLength } from '../src/text.js'
import { PUBLIC_EXPORTS } from '../src/typst.js'

/** The most pixels of a PNG, four bytes each while it is drawn. */
const MOST_PIXELS = 50_000_000
const usage = 'usage: han-compose-text TEXT|FILE|- --out FILE.svg|FILE.png [--style STYLE] [--title TEXT] [--vertical] [--size PX] [--wrap N] [--leading N] [--spacing N] [--export URL|FOLDER] [--max N] [--timeout SECONDS] [--report FILE.json]'

/** @param {string} message @returns {never} */
function fail(message, code = 2) { console.error(message); process.exit(code) }

/** The arguments, or the end of the command where one is unknown or lacks its value. */
function given() {
  const text = /** @type {const} */ ({ type: 'string' })
  // `--spacing -0.1`: a negative number is a value here, never an option.
  const args = process.argv.slice(2).reduce((/** @type {string[]} */ out, arg) => out.at(-1) === '--spacing' ? [...out.slice(0, -1), `--spacing=${arg}`] : [...out, arg], [])
  try {
    return parseArgs({ args, allowPositionals: true, options: { out: text, style: { ...text, default: 'sans' }, title: text, vertical: { type: 'boolean' }, size: text, wrap: text, leading: text, spacing: text, export: text, max: text, timeout: text, report: text } })
  } catch (error) { return fail(`${error instanceof Error ? error.message : error}\n${usage}`) }
}

/** Drawn in a thread of its own, which can be ended in the middle of a character. */
async function draw() {
  const { folder, body, options, png, most } = workerData
  const length = most ? textLength(body) + textLength(options.title) : 0
  if (length > most) return parentPort?.postMessage({ refused: `The text has ${length} characters; at most ${most} are drawn.` })
  const drawing = await composeText(exportSource(folder, { fetch: folder.startsWith('file:') ? folderFetch(folder) : cachedFetch([folder]) }), body, options)
  const { width, height, missing, kanjivg } = drawing
  const large = png && width * height > MOST_PIXELS
  if (large) return parentPort?.postMessage({ refused: `A page of ${width}x${height} pixels is too large.` })
  parentPort?.postMessage({ report: { width, height, missing, kanjivg }, image: png ? await drawing.png() : drawing.svg() })
}

function main() {
  const { values, positionals } = given(), { out, report, style = 'sans', title = '' } = values, [source] = positionals
  if (positionals.length !== 1 || !out || !/\.(?:svg|png)$/i.test(out)) fail(usage)
  const local = values.export !== undefined && !/^(?:https?|file):/.test(values.export)
  const base = local ? pathToFileURL(String(values.export)).href : values.export ?? (Object.hasOwn(PUBLIC_EXPORTS, style) ? PUBLIC_EXPORTS[style] : null)
  if (!base) fail(`--style is one of ${Object.keys(PUBLIC_EXPORTS).join(', ')}`)
  const folder = base.endsWith('/') ? base : `${base}/`
  if (folder.startsWith('file:') && !existsSync(new URL('manifest.json', folder))) fail(`${values.export} holds no export.`)
  /** @param {'size' | 'wrap' | 'leading' | 'spacing' | 'max' | 'timeout'} name @param {number} fallback */
  const number = (name, fallback) => {
    const written = values[name], value = written === undefined ? fallback : Number(written)
    if (written?.trim() === '' || !Number.isFinite(value) || (name !== 'spacing' && value < 0) || (name === 'size' && !value)) fail(`--${name} ${written} is no ${name === 'spacing' ? 'number' : 'size, count or time'}.`)
    return value
  }
  const options = { fontStyle: style, title, vertical: values.vertical, size: number('size', 64), wrap: number('wrap', 0), leading: number('leading', 0), spacing: number('spacing', 0) }
  const most = number('max', 0), seconds = number('timeout', 0)
  const isFile = source !== '-' && !source.includes('\n') && source.length < 200 && existsSync(source) && statSync(source).isFile()
  const body = source === '-' ? readFileSync(0, 'utf8') : isFile ? readFileSync(source, 'utf8') : source
  if (!body.trim()) fail('There is no text.')

  const worker = new Worker(new URL(import.meta.url), { workerData: { folder, body, options, most, png: /\.png$/i.test(out) } })
  if (seconds) setTimeout(() => fail(`Not drawn within ${seconds} seconds.`, 3), seconds * 1000)
  worker.on('error', error => fail(`The drawing failed: ${error instanceof Error ? error.message : error}`, 4))
  worker.on('message', drawn => {
    if (drawn.refused) fail(drawn.refused)
    const { width, height, missing } = drawn.report
    // Both are written beside their places and then renamed, so that what stood there is lost only to a whole file.
    const written = [...report ? [[report, `${JSON.stringify(drawn.report)}\n`]] : [], [out, drawn.image]].map(([file, body]) => ({ file, body, part: `${file}.${process.pid}.part` }))
    try {
      for (const { file } of written) if (existsSync(file) && statSync(file).isDirectory()) throw new Error(`${file} is a folder.`)
      for (const { part, body } of written) writeFileSync(part, body)
      for (const { file, part } of written) renameSync(part, file)
    } catch (error) {
      for (const { part } of written) try { rmSync(part, { force: true }) } catch { /* The folder takes no change: nothing was written there. */ }
      fail(`Not written: ${error instanceof Error ? error.message : error}`, 4)
    }
    console.log(`${out}\t${width}x${height}`)
    if (missing.length) fail(`not drawn: ${missing.join(' ')}`, 1)
    process.exit(0)
  })
}

if (isMainThread) main()
else await draw()
