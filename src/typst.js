// @ts-check
// Drawings as the Typst package reads them: a glyph table of absolute outline commands, which the
// package lays out as native curves in the text's colour, or a whole SVG where the drawing needs a
// mask, an emoji or a PUA frame that curves cannot carry.
import { drawingSvg } from './drawing-svg.js'
import { FONT_STYLES } from './font-mix.js'

/** The glyph table's format; the package refuses a table of any other. */
export const TABLE_FORMAT = 1

/** The public export of each style. An export's files never change under its URL. */
export const PUBLIC_EXPORTS = /** @type {Record<string, string>} */ ({
  sans: 'https://ids-input-composer.mkpoli.workers.dev/bdfd736a5724-sans-compose-layout-v4-f7/',
  serif: 'https://ids-input-composer.mkpoli.workers.dev/bdfd736a5724-serif-compose-layout-v4-serif-f7/',
  woodblock: 'https://ids-input-composer.mkpoli.workers.dev/bc98276861c0-woodblock-compose-layout-v4-woodblock-f7/',
  fangsong: 'https://ids-input-composer.mkpoli.workers.dev/bc98276861c0-fangsong-compose-layout-v4-fangsong-f7/',
  regular: 'https://ids-input-composer.mkpoli.workers.dev/bc98276861c0-regular-compose-layout-v4-regular-f7/',
  'pen-writing': 'https://ids-input-composer.mkpoli.workers.dev/bc98276861c0-pen-writing-compose-layout-v4-pen-writing-f7/',
})

export { FONT_STYLES }

/** How many operands each path command takes. */
const ARITY = /** @type {Record<string, number>} */ ({ M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 })

/** A number rounded to a tenth of a unit, a hundredth of a pixel at 100 px an em. @param {number} v */
const round = v => Math.round(v * 10) / 10 || 0

/**
 * SVG path data as absolute commands: `['M', x, y]`, `['L', x, y]`, `['Q', cx, cy, x, y]`,
 * `['C', c1x, c1y, c2x, c2y, x, y]` and `['Z']`. Relative, shorthand, horizontal and vertical
 * commands are written out. Returns null for path data with an arc or anything unreadable.
 * @param {string} d
 * @returns {(string | number)[][] | null}
 */
export function pathCommands(d) {
  const tokens = String(d ?? '').match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []
  /** @type {(string | number)[][]} */
  const out = []
  let x = 0, y = 0, startX = 0, startY = 0
  /** The last control point, for S and T. */
  let lastC = /** @type {number[] | null} */ (null), lastQ = /** @type {number[] | null} */ (null)
  let at = 0, command = ''
  while (at < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[at])) command = tokens[at++]
    else if (!command) return null
    else if (command.toUpperCase() === 'Z') return null
    const upper = command.toUpperCase()
    const count = ARITY[upper]
    if (count === undefined || upper === 'A') return null
    const rel = command !== upper
    const v = tokens.slice(at, at + count).map(Number)
    if (v.length < count || v.some(n => !Number.isFinite(n))) return null
    at += count
    /** A point given in the command, made absolute. @param {number} i */
    const p = i => [v[i] + (rel ? x : 0), v[i + 1] + (rel ? y : 0)]
    let c = /** @type {number[] | null} */ (null), q = /** @type {number[] | null} */ (null)
    if (upper === 'M') {
      [x, y] = p(0); startX = x; startY = y
      out.push(['M', round(x), round(y)])
      // Pairs after a moveto are linetos.
      command = rel ? 'l' : 'L'
    } else if (upper === 'L' || upper === 'H' || upper === 'V') {
      if (upper === 'L') [x, y] = p(0)
      else if (upper === 'H') x = v[0] + (rel ? x : 0)
      else y = v[0] + (rel ? y : 0)
      out.push(['L', round(x), round(y)])
    } else if (upper === 'C' || upper === 'S') {
      const c1 = upper === 'C' ? p(0) : lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y]
      const c2 = upper === 'C' ? p(2) : p(0)
      ;[x, y] = upper === 'C' ? p(4) : p(2)
      c = c2
      out.push(['C', ...[...c1, ...c2, x, y].map(round)])
    } else if (upper === 'Q' || upper === 'T') {
      const c1 = upper === 'Q' ? p(0) : lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y]
      ;[x, y] = upper === 'Q' ? p(2) : p(0)
      q = c1
      out.push(['Q', ...[...c1, x, y].map(round)])
    } else {
      x = startX; y = startY
      out.push(['Z'])
    }
    lastC = c; lastQ = q
  }
  return out
}

/**
 * The record a drawing keeps in the glyph table: `{ path }` where its ink is one outline, else
 * `{ svg }`, the drawing as an SVG in black.
 * @param {import('./drawing-svg.js').DrawingForSvg & { slots?: unknown[] }} drawing
 * @returns {{ path: (string | number)[][] } | { svg: string }}
 */
export function glyphRecord(drawing) {
  const plain = !drawing.cut && !drawing.emoji?.length && !drawing.pua?.length
  const path = plain ? pathCommands(drawing.d) : null
  return path ? { path } : { svg: drawingSvg(drawing) }
}

/**
 * The sequences a document asks for that its table does not hold, each once, by style.
 * @param {{ ids: string, style: string }[]} wanted
 * @param {{ glyphs?: Record<string, Record<string, unknown>> }} table
 * @returns {Map<string, string[]>}
 */
export function missingSequences(wanted, table) {
  /** @type {Map<string, Set<string>>} */
  const missing = new Map()
  for (const { ids, style } of wanted) {
    if (table.glyphs?.[style]?.[ids]) continue
    if (!missing.has(style)) missing.set(style, new Set())
    missing.get(style)?.add(ids)
  }
  return new Map([...missing].map(([style, set]) => [style, [...set]]))
}

/** Whether JSON text is a glyph table of the format the package reads. @param {string | null} text */
export function isTable(text) {
  try { return JSON.parse(text ?? '')?.format === TABLE_FORMAT } catch { return false }
}

/**
 * A glyph table read from its JSON text: an empty one where there is none, or where it was drawn
 * from other exports, so that nothing drawn from another export stays in a style.
 * @param {string | null} text
 * @param {Record<string, string>} bases the export each style draws from
 */
export function readTable(text, bases) {
  /** @type {{ format: number, bases: Record<string, string>, glyphs: Record<string, Record<string, unknown>> }} */
  const table = { format: TABLE_FORMAT, bases: {}, glyphs: {} }
  let read = null
  try { read = text ? JSON.parse(text) : null } catch { read = null }
  if (!read || read.format !== TABLE_FORMAT) return table
  for (const [style, glyphs] of Object.entries(read.glyphs ?? {})) {
    if (read.bases?.[style] !== bases[style]) continue
    table.glyphs[style] = glyphs
    table.bases[style] = bases[style]
  }
  return table
}
