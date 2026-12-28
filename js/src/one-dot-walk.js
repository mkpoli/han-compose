// @ts-nocheck
// The walk written with one dot (⻌, U+2ECC) and with two (⻍, U+2ECD). A cut of a walk is filed under 辶 whichever its
// host draws: where the description says ⻌ and the host has two dots, one is taken out; where it says ⻍ and the host
// has one, as in Fangsong and Regular, the host's own dot is set twice. ⻎ and 辶 stay as the face draws them.

import { makePart, pointsBox } from './geometry.js'

/** The walk with one dot. */
export const ONE_DOT_WALK = '⻌'
/** The walk with two dots. */
export const TWO_DOT_WALK = '⻍'

/** What makes a contour a dot of the walk, as shares of the walk's width and height: where it may start and end from
 *  the left, how tall it may be, and how high over the foot of the sweep it stands. */
const DOT = { start: 0.22, end: 0.4, tall: 0.36, over: 0.35 }
/** The share of the drawing's width the sweep spans. */
const SWEEP = 0.6
/** A contour under this share of the walk's width and height is a scrap a cut left behind, never a dot. */
const SCRAP = 0.04
/** Two dots in the place of one, as shares of the walk's width and height: how large each is beside the one and how
 *  small it may get, how far the upper one may rise over it, the room between them and over the body, and how far the
 *  upper one stands to the right and the lower one to the left. */
const PAIR = { size: 0.85, least: 0.55, rise: 0.04, gap: 0.02, clear: 0.01, right: 0.02, left: 0.03 }

/** What a walk is drawn of, among contours of the boxes `boxes`: its sweep, its dots, the upper one first, the scraps
 *  beside them, and its body, or null where nothing spans the drawing. */
function walkOf(boxes) {
  const x0 = Math.min(...boxes.map(b => b[0])), x1 = Math.max(...boxes.map(b => b[2]))
  const sweep = boxes.filter(b => b[2] - b[0] >= SWEEP * (x1 - x0)).sort((a, b) => a[1] - b[1])[0]
  if (!sweep) return null
  const width = sweep[2] - sweep[0], height = Math.max(...boxes.map(b => b[3])) - sweep[1]
  const column = boxes.map((b, i) => [b, i]).filter(([b]) => b !== sweep && b[0] <= sweep[0] + DOT.start * width && b[2] <= sweep[0] + DOT.end * width)
  const high = ([b]) => b[3] - b[1] <= DOT.tall * height && b[1] >= sweep[1] + DOT.over * height
  const scrap = ([b]) => b[2] - b[0] < SCRAP * width && b[3] - b[1] < SCRAP * height, index = ([, i]) => i
  const beside = column.filter(high)
  return {
    width, height,
    dots: beside.filter(d => !scrap(d)).sort(([a], [b]) => b[1] + b[3] - a[1] - a[3]).map(index),
    scraps: beside.filter(scrap).map(index),
    body: Math.max(sweep[3] - sweep[1] <= DOT.tall * height ? sweep[1] : sweep[3], ...column.filter(c => !high(c)).map(([b]) => b[3])),
  }
}

/** The indices of the walk's two dots among contours of the boxes `boxes`, the upper one first, and of the scraps
 *  beside them, or null where it has not two. */
export function walkDots(boxes) {
  const walk = walkOf(boxes)
  return walk?.dots.length === 2 ? [...walk.dots, walk.scraps] : null
}

const moved = (points, dx, dy) => points.map((value, i) => value + (i % 2 ? dy : dx))

/** `part` with one dot halfway between its walk's two, or null where it has not two. */
export function oneDotWalk(part) {
  const boxes = part.contours.map(c => pointsBox(c.light)), dots = walkDots(boxes)
  if (!dots) return null
  const [upper, lower, scraps] = dots, a = boxes[upper], b = boxes[lower]
  const dx = (b[0] + b[2] - a[0] - a[2]) / 4, dy = (b[1] + b[3] - a[1] - a[3]) / 4
  const contours = part.contours.map((c, i) => i === upper ? { ...c, light: moved(c.light, dx, dy), heavy: moved(c.heavy, dx, dy) } : c)
    .filter((_, i) => i !== lower && !scraps.includes(i))
  return { ...makePart(contours, part.box), ...(part.reverse ? { reverse: true } : {}) }
}

/** Leaves one dot to the walk of `parts`, a walk and what it holds. The walk comes first; the strokes of what it
 *  holds are never its dots. */
export function seatOneDot(parts) {
  const single = parts[0]?.part?.contours?.length > 2 ? oneDotWalk(parts[0].part) : null
  if (single) parts[0] = { ...parts[0], part: single }
}

/** `part` with its walk's one dot set twice, one over the other, or null where it has not one or no room for two. */
export function twoDotWalk(part) {
  const boxes = part.contours.map(c => pointsBox(c.light)), walk = boxes.length ? walkOf(boxes) : null
  if (walk?.dots.length !== 1) return null
  const [only] = walk.dots, dot = boxes[only], tall = dot[3] - dot[1], { width, height } = walk
  const low = walk.body + PAIR.clear * height, gap = PAIR.gap * height, most = dot[3] + PAIR.rise * height
  const scale = Math.min(PAIR.size, (most - low - gap) / 2 / tall)
  if (scale < PAIR.least) return null
  const top = Math.min(most, Math.max(dot[3], low + 2 * scale * tall + gap))
  const at = (x, y) => points => points.map((value, i) => i % 2 ? y + (value - dot[1]) * scale : x + (value - dot[0]) * scale)
  // The widths a contour states are those of its points, and `scaled` the scale drawn into both.
  const shrunk = pair => [pair[0] * scale, pair[1] * scale]
  const set = (c, move) => ({ ...c, light: move(c.light), heavy: move(c.heavy), scaled: shrunk(c.scaled ?? [1, 1]),
    ...(c.width ? { width: shrunk(c.width) } : {}) })
  const upper = at(dot[0] + PAIR.right * width, top - scale * tall), lower = at(dot[0] - PAIR.left * width, top - 2 * scale * tall - gap)
  // The dots stand last: a part is weighted by its first contour, which has to be one of full size.
  const contours = [...part.contours.filter((_, i) => i !== only && !walk.scraps.includes(i)), set(part.contours[only], upper), set(part.contours[only], lower)]
  return { ...makePart(contours, part.box), ...(part.reverse ? { reverse: true } : {}) }
}

/** Gives two dots to the walk of `parts`, a walk and what it holds. Returns whether it has two now. */
export function seatTwoDots(parts) {
  const { part } = parts[0] ?? {}
  if (!part?.contours?.length) return false
  if (walkDots(part.contours.map(c => pointsBox(c.light)))) return true
  const double = twoDotWalk(part)
  if (double) parts[0] = { ...parts[0], part: double }
  return Boolean(double)
}

/** The character `parts` draw whole, by its own glyph, or null. */
export const wholeGlyph = parts => parts.length === 1 ? /^glyph (.+)$/u.exec(parts[0].origin ?? '')?.[1] ?? null : null
