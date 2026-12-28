#!/usr/bin/env node
// @ts-check
// Sets a text that mixes ordinary characters and description sequences as one SVG or PNG.
//
//   han-compose-text TEXT|FILE|- --out page.png [--style regular] [--title 清明] [--vertical]
//                    [--size 64] [--wrap 20] [--leading 1.5] [--spacing 0] [--export URL]
//
// `{base|gloss}` sets a small gloss. A character that cannot be drawn is framed and listed on stderr,
// and the command then ends with 1. Export files are kept on disk after their first download.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { cachedFetch } from './export-cache.js'
import { exportSource } from '../src/source.js'
import { composeText } from '../src/text.js'
import { PUBLIC_EXPORTS } from '../src/typst.js'

const usage = 'usage: han-compose-text TEXT|FILE|- --out FILE.svg|FILE.png [--style STYLE] [--title TEXT] [--vertical] [--size PX] [--wrap N] [--leading N] [--spacing N] [--export URL]'
/** @param {string} message @returns {never} */
function fail(message) { console.error(message); process.exit(2) }

const text = /** @type {const} */ ({ type: 'string' })
// `--spacing -0.1`: a negative number is a value here, never an option.
const args = process.argv.slice(2).reduce((/** @type {string[]} */ out, arg) => out.at(-1) === '--spacing' ? [...out.slice(0, -1), `--spacing=${arg}`] : [...out, arg], [])
const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: text, style: { ...text, default: 'sans' }, title: text, vertical: { type: 'boolean' }, size: text, wrap: text, leading: text, spacing: text, export: text } })
const { out, style = 'sans' } = values, [given] = positionals
if (positionals.length !== 1 || !out || !/\.(?:svg|png)$/i.test(out)) fail(usage)
const base = values.export ?? PUBLIC_EXPORTS[style]
if (!base) fail(`--style is one of ${Object.keys(PUBLIC_EXPORTS).join(', ')}`)
const isFile = given !== '-' && !given.includes('\n') && given.length < 200 && existsSync(given) && statSync(given).isFile()
const body = given === '-' ? readFileSync(0, 'utf8') : isFile ? readFileSync(given, 'utf8') : given
/** @param {string | undefined} value @param {number} fallback */
const number = (value, fallback) => value === undefined ? fallback : Number(value)

const folder = base.endsWith('/') ? base : `${base}/`
const drawing = await composeText(exportSource(folder, { fetch: cachedFetch([folder]) }), body, {
  fontStyle: style, title: values.title, vertical: values.vertical,
  size: number(values.size, 64), wrap: number(values.wrap, 0), leading: number(values.leading, 0), spacing: number(values.spacing, 0),
})
writeFileSync(out, /\.png$/i.test(out) ? await drawing.png() : drawing.svg())
console.log(`${out}\t${drawing.width}x${drawing.height}`)
if (drawing.missing.length) { console.error(`not drawn: ${drawing.missing.join(' ')}`); process.exitCode = 1 }
