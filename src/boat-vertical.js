import { derived, fill, fitted, mapped, partOf, placed, pointsBox, rings } from './geometry.js'

// CJKVI IDS lists two regional shapes for 舟 (U+821F):
// ⿻𠔾⿱丶丶(GHT) and ⿻𠔾⿱丶丨(JKP).
// Exports index 舟 under the J spelling ⿻𠔾⿱丶丨 across every face, and even JP faces
// draw two dots inside G-source compounds like 盘 (U+76D8). For explicit ⿻𠔾⿱丶丨,
// keep native 舟 outlines when they already draw 丨 (including Klee One's crossbar-joined
// vertical stroke in pen-writing) and otherwise substitute the face's native 丨 cleanly
// inside the measured crossbar-to-hook corridor.
export const BOAT_VERTICAL_KEY = '⿻𠔾⿱丶丨'
const EXCLUDED_KEYS = [BOAT_VERTICAL_KEY, '舟', '𠔾', '丶', '丨', '⿱丶丨']

/** @param {string} key */
export const boatVerticalDonors = key => key === BOAT_VERTICAL_KEY ? ['舟', '丨'] : []

/** Locate the detached lower dot (and optional upper dot) inside a two-dot 舟 glyph or host cut.
 *  Native 舟 pieces that already draw a tall vertical stroke (h/w >= 2.5 or merged) return null.
 *  @param {{ contours: any[], box: number[] }} glyph */
export function findTwoDotBoatContours(glyph) {
  if (!glyph?.contours?.length) return null
  const [bx0, by0, bx1, by1] = glyph.box
  const bw = bx1 - bx0, bh = by1 - by0
  if (bw <= 0 || bh <= 0) return null
  const boxes = glyph.contours.map(ct => pointsBox(ct.light))
  const lowerDotIndex = boxes.findIndex(([x0, y0, x1, y1]) => {
    const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2
    const ratio = h / Math.max(w, 1)
    return cx > bx0 + 0.30 * bw && cx < bx0 + 0.70 * bw
      && w < 0.45 * bw && h < 0.28 * bh
      && y0 > by0 + 0.08 * bh && y1 < by0 + 0.46 * bh
      && ratio > 0.35 && ratio < 2.5
  })
  if (lowerDotIndex < 0) return null
  const upperDotIndex = boxes.findIndex(([x0, y0, x1, y1], i) => {
    if (i === lowerDotIndex) return false
    const w = x1 - x0, h = y1 - y0
    if (w >= 0.35 * bw || h >= 0.28 * bh || y0 <= by0 + 0.46 * bh || y1 >= by0 + 0.82 * bh) return false
    // Must sit strictly inside the upper window counter hole, distinguishing it from the hole itself.
    return boxes.some(([ox0, oy0, ox1, oy1], j) =>
      j !== i && j !== lowerDotIndex
      && (ox1 - ox0) < 0.75 * bw && (oy1 - oy0) < 0.55 * bh
      && ox0 < x0 && oy0 < y0 && ox1 > x1 && oy1 > y1)
  })
  return { boxes, lowerDotIndex, upperDotIndex }
}

/** Probe the clear vertical corridor between the crossbar underside and bottom return hook
 *  across horizontal span [x0, x1] of a 舟 frame.
 *  @param {any[]} frameContours @param {number[]} glyphBox @param {number} x0 @param {number} x1
 *  @param {number} midY @param {number} probeTop */
function probeCorridor(frameContours, [, by0, , by1], x0, x1, midY, probeTop) {
  const top = Math.min(by1, probeTop)
  const grid = 64
  const probeMask = fill(rings(frameContours, frameContours.map(ct => ct.light), 4), grid, [x0, by0, x1, top])
  let hookCeiling = by0, crossbarFloor = top
  for (let row = 0; row < grid; row++) {
    let hit = false
    for (let col = 0; col < grid; col++) if (probeMask[row * grid + col]) { hit = true; break }
    if (!hit) continue
    const y = top - (row + 0.5) / grid * (top - by0)
    if (y < midY) hookCeiling = Math.max(hookCeiling, y)
    else crossbarFloor = Math.min(crossbarFloor, y)
  }
  return { hookCeiling, crossbarFloor, probeTop: top }
}

/** Whether explicit ⿻𠔾⿱丶丨 should bypass the 舟 identity alias so neither standalone two-dot 舟
 *  nor two-dot compounds like 盘 override the requested lower 丨.
 *  @param {import('./compose.js').Composer} composer @param {string} key */
export function needsBoatVertical(composer, key) {
  if (key !== BOAT_VERTICAL_KEY || EXCLUDED_KEYS.some(k => composer.excluded(k))) return false
  const boatRec = composer.glyphRecord('舟'), barRec = composer.glyphRecord('丨')
  return boatRec?.v === 1 && barRec?.v === 1
}

/** Pick a native positional host cut of 舟 when the target slot is narrowed or flattened,
 *  preferring one that already draws a vertical stroke (Sans/Serif/Pen), else one whose detached
 *  lower dot can be replaced, falling back to standalone native 舟.
 *  @param {import('./compose.js').Composer} composer @param {any} standalone @param {number[]} region */
function pickBoatSource(composer, standalone, region) {
  const regionAspect = (region[2] - region[0]) / Math.max(region[3] - region[1], 1)
  const place = regionAspect < 0.72 ? 'L' : regionAspect > 1.20 ? 'T' : null
  if (place) {
    /** @type {any} */
    let twoDotFallback = null
    for (const h of composer.hostsOf('舟', place, false)) {
      if (h.v !== 1 || composer.excluded(h.h)) continue
      const piece = composer.pieceOf(h)
      if (!piece?.contours?.length) continue
      const found = findTwoDotBoatContours(piece)
      const cand = { glyph: piece, found, origin: `host ${h.h}`, ink: composer.ink(h.h), stretch: composer.C.STRETCH }
      if (!found) return cand
      twoDotFallback ??= cand
    }
    if (twoDotFallback) return twoDotFallback
  }
  const stretch = place ? Math.max(composer.C.STRETCH, 2.2) : composer.C.STRETCH
  return { glyph: standalone, found: findTwoDotBoatContours(standalone), origin: 'glyph 舟', ink: composer.ink('舟'), stretch }
}

/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export function boatVerticalParts(composer, key, region) {
  if (!needsBoatVertical(composer, key)) return null
  const boatRec = composer.glyphRecord('舟'), barRec = composer.glyphRecord('丨')
  const standalone = partOf(boatRec), bar = partOf(barRec)
  const { glyph, found, origin, ink: boatInk, stretch } = pickBoatSource(composer, standalone, region)
  const boatTarget = fitted(glyph.box, region, stretch)

  // Faces and positional hosts whose native 舟 already draws a lower 丨 need no substitution.
  if (!found) {
    return [placed(glyph, glyph.box, boatTarget, boatInk, origin)]
  }

  const [, by0, , by1] = glyph.box
  const bh = by1 - by0
  const dotBox = found.boxes[found.lowerDotIndex]
  const cx = (dotBox[0] + dotBox[2]) / 2
  const barSrcW = bar.box[2] - bar.box[0]
  let barW = Math.min(barSrcW * 0.85, (dotBox[2] - dotBox[0]) * 0.85)
  const frameContours = glyph.contours.filter((/** @type {any} */ _, /** @type {number} */ i) => i !== found.lowerDotIndex && i !== found.upperDotIndex)
  // Measure the clear vertical corridor between the crossbar underside and the bottom return hook
  // across the bar's horizontal span so the substituted 丨 sits balanced between both strokes.
  const { hookCeiling, crossbarFloor, probeTop } = probeCorridor(
    frameContours, glyph.box, cx - barW / 2, cx + barW / 2,
    (dotBox[1] + dotBox[3]) / 2,
    Math.max(dotBox[3] + 0.22 * bh, by0 + 0.58 * bh),
  )
  const avail = Math.max(crossbarFloor - hookCeiling, 0)
  const topMargin = Math.min(Math.max(0.04 * bh, 26), avail * 0.11)
  const botMargin = Math.min(Math.max(0.045 * bh, 26), avail * 0.12)
  const rawBot = hookCeiling > by0
    ? Math.max(by0 + 0.08 * bh, hookCeiling + botMargin)
    : by0 + 0.08 * bh
  const tightTop = composer.fontStyle === 'pen-writing' && !findTwoDotBoatContours(standalone)
  const maxClearTop = crossbarFloor < probeTop
    ? (tightTop ? crossbarFloor : crossbarFloor - topMargin)
    : dotBox[3] + 0.02 * bh
  const barBot = crossbarFloor < probeTop ? Math.min(rawBot, Math.max(hookCeiling, maxClearTop - 1)) : rawBot
  // Fill cleanly up to the crossbar clearance rather than capping at a low-sitting lower dot;
  // if the corridor is tight, narrow barW instead of crossing the crossbar.
  const finalTop = crossbarFloor < probeTop
    ? (tightTop
      ? Math.max(maxClearTop, barBot + 1)
      : Math.min(crossbarFloor - Math.min(topMargin, Math.max(crossbarFloor - barBot, 0) * 0.2), Math.max(maxClearTop, barBot + 1)))
    : Math.max(dotBox[3] + 0.02 * bh, barBot + 0.18 * bh)
  if (finalTop - barBot < 1.5 * barW) barW = Math.min(barW, Math.max((finalTop - barBot) * 0.65, 1))
  const barBox = [cx - barW / 2, barBot, cx + barW / 2, finalTop]
  // Mark fixed so balance() does not thin the shortened single-stroke 丨 using its small y-scale.
  const barPlaced = { ...placed(bar, bar.box, mapped(barBox, glyph.box, boatTarget), boatInk, 'glyph 丨'), fixed: true }

  if (found.upperDotIndex >= 0) {
    const framePart = derived(glyph, frameContours, glyph.box)
    const topDotBox = found.boxes[found.upperDotIndex]
    const topDotPart = derived(glyph, [glyph.contours[found.upperDotIndex]], topDotBox)
    return [
      { ...placed(framePart, glyph.box, boatTarget, boatInk, origin), rccLeaf: 0 },
      { ...placed(topDotPart, topDotBox, mapped(topDotBox, glyph.box, boatTarget), boatInk, origin), rccLeaf: 1 },
      { ...barPlaced, rccLeaf: 2 },
    ]
  }

  const framePart = derived(glyph, frameContours, glyph.box)
  const framePlaced = placed(framePart, glyph.box, boatTarget, boatInk, origin)
  return [framePlaced, barPlaced]
}
