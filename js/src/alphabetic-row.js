// @ts-check
// Metric-preserving layout for runs and stacked lines of baseline-aligned alphabetic letters
// (Latin, Greek, Cyrillic, and digits): every glyph in the block shares one (sx, sy) scale,
// and every horizontal line shares its native font baseline, so uppercase, lowercase x-height,
// ascenders, descenders, and proportional widths keep their typeface ratios.
import { characterScript } from './scripts.js'
import { isEmpty } from './tree.js'
import { mapped, placed } from './geometry.js'

/** Scripts whose glyphs share a font baseline, cap-height, x-height, ascenders, and descenders. */
const METRIC_SCRIPTS = new Set(['latin', 'Grek', 'cyrillic'])
/** Unicode Letter or Decimal Digit — excludes script-block symbols such as Cyrillic ҂ (U+0482). */
const LETTER_OR_DIGIT = /^[\p{L}\p{Nd}]$/u

/** Punctuation that stands on the same baseline as the letters or digits beside it. */
const PUNCTUATION = new Set(".,:;!?'\"-·")

/** Inter-letter ink gap on one line as a fraction of the line's reference height. */
const TRACK_RATIO = 0.09
/** Vertical gap between stacked lines as a fraction of the block's reference height. */
const LINE_GAP_RATIO = 0.14
/** Maximum vertical condensing (`sy / sx`) allowed when fitting a wide block into a narrow region. */
const MAX_CONDENSE = 1.35
/** Maximum horizontal expansion (`sx / sy`) allowed when fitting a narrow block into a wide region. */
const MAX_EXTEND = 1.05
/** Native Latin baseline shift in Nôm Na Tống (Woodblock) relative to standard y=0 fallback outlines. */
const WOODBLOCK_BASELINE = 31

/**
 * Whether `node` is a single literal letter (or digit) from a baseline-metric script.
 * @param {unknown} node
 * @returns {boolean}
 */
export function isMetricLetter(node) {
  if (typeof node !== 'string' || isEmpty(node)) return false
  if ([...node].length !== 1 || !LETTER_OR_DIGIT.test(node)) return false
  const cp = /** @type {number} */ (node.codePointAt(0))
  if (cp >= 0xFF10 && cp <= 0xFF19) return true
  const script = characterScript(node)
  return script !== null && METRIC_SCRIPTS.has(script)
}

/** Whether every part is the glyph of a letter, a digit or the punctuation of a row.
 *  @param {{ origin: string }[]} parts */
export const lettersOnly = parts => parts.length > 0 && parts.every(({ origin }) => {
  const char = origin.startsWith('glyph ') ? origin.slice(6) : ''
  return isMetricLetter(char) || PUNCTUATION.has(char)
})

/** @param {any} node */
const hasNote = node => Boolean(/** @type {{ note?: string }} */ (node).note)

/**
 * Flatten a horizontal (`⿰` / `⿲`) tree whose every leaf is a baseline-metric letter or the
 * punctuation between them (the full stop of ⿲0.9), returning its leaves in reading order, or `null`
 * when any operand is neither or no operand is a letter.
 * @param {any} node
 * @returns {string[] | null}
 */
export function alphabeticRun(node) {
  if (!Array.isArray(node) || (node[0] !== '⿰' && node[0] !== '⿲') || hasNote(node)) return null
  /** @type {string[]} */
  const letters = []
  /** @param {any} cur @returns {boolean} */
  const collect = cur => {
    if (Array.isArray(cur)) {
      if ((cur[0] !== '⿰' && cur[0] !== '⿲') || hasNote(cur)) return false
      return cur.slice(1).every(collect)
    }
    if (!isMetricLetter(cur) && !PUNCTUATION.has(cur)) return false
    letters.push(cur)
    return true
  }
  return collect(node) && letters.length >= 2 && letters.some(isMetricLetter) ? letters : null
}

/**
 * Parse a horizontal run (`⿰`/`⿲`) or vertical stack (`⿱`/`⿳`) whose leaves are all
 * baseline-metric letters into lines of letters (top to bottom, left to right), or `null`.
 * @param {any} node
 * @returns {string[][] | null}
 */
export function alphabeticLines(node) {
  if (!Array.isArray(node) || hasNote(node)) return null
  const op = node[0]
  if (op === '⿰' || op === '⿲') {
    const run = alphabeticRun(node)
    return run ? [run] : null
  }
  if (op === '⿱' || op === '⿳') {
    /** @type {string[][]} */
    const lines = []
    /** @param {any} cur @returns {boolean} */
    const collect = cur => {
      if (isMetricLetter(cur)) { lines.push([cur]); return true }
      if (!Array.isArray(cur) || hasNote(cur)) return false
      if (cur[0] === '⿰' || cur[0] === '⿲') {
        const run = alphabeticRun(cur)
        if (!run) return false
        lines.push(run)
        return true
      }
      if (cur[0] === '⿱' || cur[0] === '⿳') return cur.slice(1).every(collect)
      return false
    }
    return collect(node) && lines.length >= 2 ? lines : null
  }
  return null
}

/**
 * Whether `node` or any subtree inside it is a metric alphabetic block (used by `sketch()` so cold
 * sketches load the letter shards they need to measure native case heights).
 * @param {any} node
 * @returns {boolean}
 */
export function hasAlphabeticBlock(node) {
  if (!Array.isArray(node)) return false
  if (alphabeticLines(node)) return true
  return node.slice(1).some(hasAlphabeticBlock)
}

/**
 * Fit `source` into `region` keeping aspect distortion within `[1 / MAX_EXTEND, MAX_CONDENSE]`.
 * @param {number[]} source
 * @param {number[]} region
 * @returns {number[]}
 */
export function fitMetricFrame(source, region) {
  const sw = Math.max(source[2] - source[0], 1)
  const sh = Math.max(source[3] - source[1], 1)
  const rw = Math.max(region[2] - region[0], 1)
  const rh = Math.max(region[3] - region[1], 1)
  let sx = rw / sw
  let sy = rh / sh
  if (sy > sx * MAX_CONDENSE) sy = sx * MAX_CONDENSE
  else if (sx > sy * MAX_EXTEND) sx = sy * MAX_EXTEND
  const tw = sw * sx
  const th = sh * sy
  const cx = (region[0] + region[2]) / 2
  const cy = (region[1] + region[3]) / 2
  return [cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2]
}

/**
 * Lay out one or more horizontal lines of metric letters inside `region` at a single shared
 * `(sx, sy)` scale, preserving each line's native baseline and relative case heights.
 * Returns `null` if any letter is excluded, forced, or has no drawable glyph.
 * @param {any} composer
 * @param {string[][]} lines
 * @param {number[]} region
 * @param {boolean} atRoot
 * @returns {any[] | null}
 */
export function alphabeticBlockParts(composer, lines, region, atRoot = false) {
  /** @type {{ char: string, glyph: any, fallback: boolean }[][]} */
  const resolvedLines = []
  let complete = true
  for (const line of lines) {
    /** @type {{ char: string, glyph: any, fallback: boolean }[]} */
    const row = []
    for (const ch of line) {
      if (composer.excluded(ch) || composer.forced(ch)) { complete = false; continue }
      const glyph = composer.drawnGlyph(ch, !atRoot) ?? composer.borrowedGlyph(ch, !atRoot)
      if (!glyph || !glyph.box) { complete = false; continue }
      const [x0, y0, x1, y1] = glyph.box
      if (!(x1 > x0 && y1 > y0)) { complete = false; continue }
      const rec = composer.data?.rec?.(ch)
      const fallback = Boolean(glyph.contours?.[0]?.foreign || rec?.G?.v === 0)
      row.push({ char: ch, glyph, fallback })
    }
    resolvedLines.push(row)
  }
  if (!complete) return null

  const wbMixed = composer.fontStyle === 'woodblock'
    && resolvedLines.some(row => row.some(item => !item.fallback))
    && resolvedLines.some(row => row.some(item => item.fallback))

  /** @type {{ items: { char: string, glyph: any, fallback: boolean }[], rects: number[][], width: number, yMin: number, yMax: number, height: number, refH: number }[]} */
  const laid = []
  let maxRowW = 0
  let maxRowH = 0
  for (const row of resolvedLines) {
    let yMin = Infinity
    let yMax = -Infinity
    for (const { glyph, fallback } of row) {
      const shiftY = wbMixed && fallback ? WOODBLOCK_BASELINE : 0
      const gy0 = glyph.box[1] + shiftY
      const gy1 = glyph.box[3] + shiftY
      if (gy0 < yMin) yMin = gy0
      if (gy1 > yMax) yMax = gy1
    }
    const height = yMax - yMin
    if (!(height > 0)) return null
    const refH = Math.max(500, Math.min(height, 750))
    const gap = TRACK_RATIO * refH
    /** @type {number[][]} */
    const rects = []
    let cursor = 0
    for (let i = 0; i < row.length; i++) {
      const { glyph, fallback } = row[i]
      const shiftY = wbMixed && fallback ? WOODBLOCK_BASELINE : 0
      const [x0, y0, x1, y1] = glyph.box
      const w = x1 - x0
      if (i > 0) cursor += gap
      rects.push([cursor, y0 + shiftY, cursor + w, y1 + shiftY])
      cursor += w
    }
    if (cursor > maxRowW) maxRowW = cursor
    if (height > maxRowH) maxRowH = height
    laid.push({ items: row, rects, width: cursor, yMin, yMax, height, refH })
  }

  const lineGap = LINE_GAP_RATIO * Math.max(500, Math.min(maxRowH, 750))
  const totalH = laid.reduce((sum, r) => sum + r.height, 0) + lineGap * (laid.length - 1)
  const sourceFrame = [0, 0, maxRowW, totalH]
  const targetFrame = fitMetricFrame(sourceFrame, region)

  /** @type {any[]} */
  const parts = []
  // Stack lines from top (`totalH`) downward (`0`) in y-up font coordinates.
  let top = totalH
  for (const row of laid) {
    const dx = (maxRowW - row.width) / 2
    const dy = top - row.yMax
    for (let i = 0; i < row.items.length; i++) {
      const { char, glyph } = row.items[i]
      const r = row.rects[i]
      const raw = [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy]
      const base = placed(glyph, glyph.box, mapped(raw, sourceFrame, targetFrame), composer.ink(char), `glyph ${char}`)
      // Keep narrow single-stem letters (i, l, I) at their laid-out target box so balance()
      // adjusts them via stroke weight instead of widening their bounding box into neighbours.
      parts.push(glyph.box[2] - glyph.box[0] < row.refH * 0.5
        ? { ...base, balanceBox: [0, glyph.box[1], row.refH * 0.5, glyph.box[3]] }
        : base)
    }
    top -= row.height + lineGap
  }
  return parts
}
