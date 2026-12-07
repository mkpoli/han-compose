// @ts-check
// Private Use Area (PUA) characters that have no glyph in the export or bundled sources.
// Instead of failing composition, each unhandled PUA character is laid out in its box and drawn
// as a labelled "PUA" frame, with its code point reported in the drawing metadata.
import { STROKE } from './slot-placeholder.js'

/**
 * @typedef {object} PuaItem
 * @property {string} text The PUA character (with any variation selector).
 * @property {string} codePoint Its canonical Unicode code point label, e.g. `U+E000`.
 * @property {number[]} box `[x, y, width, height]` in the drawing's 1000-unit box, y down.
 * @property {number} [leaf] The leaf's index in reading order.
 * @property {number} [part] Its index in `drawing.parts` when parts are tracked.
 * @property {boolean} [cut] Whether `㇯` subtracts this item.
 */

/**
 * Whether `cp` falls in one of Unicode's three Private Use Areas:
 * BMP (`U+E000`–`U+F8FF`), Plane 15 (`U+F0000`–`U+FFFFD`), or Plane 16 (`U+100000`–`U+10FFFD`).
 * @param {number} cp
 * @returns {boolean}
 */
export function isPuaCodePoint(cp) {
  return (
    (cp >= 0xe000 && cp <= 0xf8ff) ||
    (cp >= 0xf0000 && cp <= 0xffffd) ||
    (cp >= 0x100000 && cp <= 0x10fffd)
  )
}

/**
 * Whether `text` is a single Private Use Area character (optionally with a variation selector).
 * @param {unknown} text
 * @returns {boolean}
 */
export function isPua(text) {
  if (typeof text !== 'string' || !text) return false
  const chars = [...text]
  if (chars.length === 1) return isPuaCodePoint(/** @type {number} */ (chars[0].codePointAt(0)))
  if (chars.length === 2) {
    const base = /** @type {number} */ (chars[0].codePointAt(0))
    const sel = /** @type {number} */ (chars[1].codePointAt(0))
    return isPuaCodePoint(base) && ((sel >= 0xfe00 && sel <= 0xfe0f) || (sel >= 0xe0100 && sel <= 0xe01ef))
  }
  return false
}

/**
 * Canonical `U+XXXX` code point label for a PUA character, or `null` if `text` is not PUA.
 * @param {unknown} text
 * @returns {string | null}
 */
export function puaCodePoint(text) {
  if (!isPua(text)) return null
  const cp = /** @type {number} */ (/** @type {string} */ (text).codePointAt(0))
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
}

/**
 * Frame geometry and label sizing for a PUA item in `box` (`[x, y, width, height]`, y down).
 * Gives the Unicode code point (`U+XXXX`) primary prominence alongside a balanced `PUA` tag.
 * @param {number[]} box
 * @param {number} [stroke]
 * @param {string} [codePoint]
 */
export function puaFrame(box, stroke = STROKE, codePoint = '') {
  const [bx, by, bw, bh] = [0, 1, 2, 3].map(at => {
    const v = Number(box?.[at])
    return Number.isFinite(v) ? v : 0
  })
  const w = Math.max(bw, 1), h = Math.max(bh, 1)
  const minDim = Math.min(w, h)
  const strokeWidth = Math.max(12, Math.min(stroke * 0.45, minDim * 0.06))
  const inset = Math.min(strokeWidth / 2 + Math.min(minDim * 0.035, 20), w / 4, h / 4)
  const width = Math.max(w - 2 * inset, 1)
  const height = Math.max(h - 2 * inset, 1)
  const x = bx + inset
  const y = by + inset
  const rx = Math.min(Math.min(width, height) * 0.12, strokeWidth * 2.5)
  const padX = Math.max(strokeWidth * 0.9, width * 0.07)
  const padY = Math.max(strokeWidth * 0.75, height * 0.07)
  const innerW = Math.max(width - 2 * padX, 1)
  const innerH = Math.max(height - 2 * padY, 1)
  const cx = x + width / 2
  const cy = y + height / 2

  if (!codePoint) {
    const tagSize = Math.max(10, Math.min(innerW / 2.45, innerH * 0.36))
    return {
      x, y, width, height, rx, strokeWidth, cx,
      tagY: cy, tagSize,
      codeLines: /** @type {string[]} */ ([]),
      codeSize: 0, codeStartY: cy, codeStep: 0,
    }
  }

  const charW = 0.68
  const s1 = Math.min(innerW / (codePoint.length * charW), innerH * 0.46)
  const canSplit = codePoint.startsWith('U+') && codePoint.length > 2
  const hex = canSplit ? codePoint.slice(2) : codePoint
  const s2 = canSplit ? Math.min(innerW / (Math.max(2, hex.length) * charW), innerH * 0.28) : 0
  const split = canSplit && s2 > s1 * 1.15 && s2 >= 20
  const codeLines = split ? ['U+', hex] : [codePoint]
  let codeSize = Math.max(10, split ? s2 : s1)
  let tagSize = Math.max(10, Math.min(codeSize * 0.72, innerW / 2.2, innerH * 0.24))
  let tagGap = tagSize * 0.32
  let codeStep = codeSize * 1.08
  const rawH = tagSize + tagGap + codeSize + (codeLines.length - 1) * codeStep
  if (rawH > innerH) {
    const scale = innerH / rawH
    codeSize *= scale
    tagSize *= scale
    tagGap *= scale
    codeStep *= scale
  }
  const totalH = tagSize + tagGap + codeSize + (codeLines.length - 1) * codeStep
  const top = y + (height - totalH) / 2
  const tagY = top + tagSize / 2
  const codeStartY = top + tagSize + tagGap + codeSize / 2

  return { x, y, width, height, rx, strokeWidth, cx, tagY, tagSize, codeLines, codeSize, codeStartY, codeStep }
}

/**
 * Format a concise status notice for a drawing's unhandled PUA items, or `''` when none are present.
 * @param {readonly { codePoint?: string, text?: string }[] | null | undefined} items
 * @returns {string}
 */
export function formatPuaNotice(items) {
  if (!items?.length) return ''
  const labels = [...new Set(items.map(item => item.codePoint || puaCodePoint(item.text)).filter(Boolean))]
  return labels.length ? `PUA: ${labels.join(', ')}` : 'PUA'
}
