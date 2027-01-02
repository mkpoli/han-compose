// @ts-nocheck
// The dot a ⿺, ⿸ or ⿹ holds (⿺光丶, ⿸中丶), kept the size a face draws one at (尤, 犬, 太): a bay is given to
// a part to fill, and a dot that fills one is a heavy slanting stroke, with the other part squeezed beside it.

/** The share of the cell a dot may measure before it is redrawn (`most`), the least share it must keep
 *  before it is redrawn (`least`), and the share its longer side then takes (`size`). */
const DOT = { most: 0.32, least: 0.18, size: 0.23 }

/** Where the middle of a held dot belongs, as shares of the cell from its lower-left corner. */
const SPOTS = { '⿺': [0.78, 0.82], '⿸': [0.74, 0.26], '⿹': [0.26, 0.26] }

/** Parts approved for corner-dot reseating; other held parts (e.g. 惠, 土, 庸) remain on the default path. */
export const DOT_HELD_PARTS = new Set(['升', '中', '十', '王'])

/** The sizes and clearances tried in turn, as shares of a dot's own size and of the cell. */
export const TRIES = [[1, 0.045], [0.85, 0.04], [0.7, 0.035]]
/** And beside a part already at its narrowest. */
const LAST_TRY = [0.55, 0.03]

/** How far a dot may stand from its operator's spot, and from the middle of the bay it was given, in shares of the cell. */
const REACH = 0.18, BAY_REACH = 0.1
/** Tighter reach used on the first pass so full-size dots land in a consistent corner across faces. */
export const TIGHT_REACH = 0.11

/** The shares of the cell's width the other part is given in turn, until a dot fits beside it. */
export const WIDTHS = [1, 0.92, 0.84, 0.76, 0.72]

/** How much smaller than it stands alone a part beside a dot may be drawn. */
const SQUEEZED = 0.92

/** The grid a dot is seated on, and the one its own shape is read on. */
export const SEAT_GRID = 96, SHAPE_GRID = 24

const whole = value => Math.floor(value + 0.5)

/** Whether `op` holds a dot at a corner of the part before it. */
export const holdsDot = op => op in SPOTS

/** Whether the part in `box` was made smaller than the same part standing alone (`full`). */
export const squeezed = (box, full) => box[2] - box[0] < SQUEEZED * (full[2] - full[0]) || box[3] - box[1] < SQUEEZED * (full[3] - full[1])

/** The cell a part beside a dot is drawn in at `share` of the width, the dot's side left free. */
export const narrowed = (op, region, share) => {
  const free = (1 - share) * (region[2] - region[0])
  return SPOTS[op][0] > 0.5 ? [region[0], region[1], region[2] - free, region[3]] : [region[0] + free, region[1], region[2], region[3]]
}

/** Whether two inks on `SEAT_GRID` come within two cells of each other. */
export const touching = (one, two) => two.some((value, i) => {
  if (!value) return false
  const row = Math.floor(i / SEAT_GRID), col = i % SEAT_GRID
  for (let r = Math.max(0, row - 2); r <= Math.min(SEAT_GRID - 1, row + 2); r++)
    for (let c = Math.max(0, col - 2); c <= Math.min(SEAT_GRID - 1, col + 2); c++) if (one[r * SEAT_GRID + c]) return true
  return false
})

/** Whether the middle of `box` is on its operator's side of the cell. */
export function onSide(op, box, region) {
  const across = ((box[0] + box[2]) / 2 - region[0]) / (region[2] - region[0])
  const up = ((box[1] + box[3]) / 2 - region[1]) / (region[3] - region[1]), [x, y] = SPOTS[op]
  return (x > 0.5 ? across > 0.55 : across < 0.45) && (y > 0.5 ? up > 0.5 : up < 0.5)
}

/** Whether a dot in `box` is of a dot's size and on its operator's side of the cell. */
export const wellSeated = (op, box, region) => {
  const width = region[2] - region[0], height = region[3] - region[1]
  const dw = box[2] - box[0], dh = box[3] - box[1]
  const scale = Math.min(Math.sqrt(width * height), 1.5 * Math.min(width, height))
  return onSide(op, box, region)
    && dw <= DOT.most * width && dh <= DOT.most * height
    && Math.max(dw, dh) >= DOT.least * scale && Math.min(dw, dh) >= 0.55 * DOT.least * scale
}

/** The box in `region` for a dot of the proportions of `source`, `shape` its ink on `SHAPE_GRID`: as near as it
 *  can stand to `near` (the operator's spot without one), clear of `ink`, the other part's on `SEAT_GRID`.
 *  Null where no dot fits. */
export function dotSeat(op, ink, shape, source, region, { near = null, last = false, tries = null, reach = null } = {}) {
  const size = SEAT_GRID, width = region[2] - region[0], height = region[3] - region[1]
  const w = source[2] - source[0], h = source[3] - source[1], [sx, sy] = SPOTS[op]
  const spot = near ? [(near[0] - region[0]) / width, (near[1] - region[1]) / height] : [sx, sy]
  const scale = Math.min(Math.sqrt(width * height), 1.5 * Math.min(width, height))
  const natural = DOT.size * scale / Math.max(w, h)
  const limit = reach ?? (near ? BAY_REACH : REACH)
  for (const [share, gap] of tries ?? (last ? [...TRIES, LAST_TRY] : TRIES)) {
    const dw = w * natural * share, dh = h * natural * share, clear = gap * scale
    const cols = Math.max(1, whole(dw / width * size)), rows = Math.max(1, whole(dh / height * size))
    const px = Math.max(1, whole(clear / width * size)), py = Math.max(1, whole(clear / height * size))
    const grown = new Set()
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (!shape[Math.floor((r + 0.5) * SHAPE_GRID / rows) * SHAPE_GRID + Math.floor((c + 0.5) * SHAPE_GRID / cols)]) continue
      for (let y = -py; y <= py; y++) for (let x = -px; x <= px; x++) grown.add((r + y + size) * 4 * size + c + x + size)
    }
    const cells = [...grown].map(cell => [Math.floor(cell / (4 * size)) - size, cell % (4 * size) - size])
    const free = (top, left) => cells.every(([r, c]) => {
      const y = top + r, x = left + c
      return y < 0 || x < 0 || y >= size || x >= size || !ink[y * size + x]
    })
    const places = []
    for (let top = 0; top + rows <= size; top++) for (let left = 0; left + cols <= size; left++) {
      const across = (left + cols / 2) / size, up = 1 - (top + rows / 2) / size
      if (sx > 0.5 ? across < 0.5 : across > 0.5) continue
      if (sy > 0.5 ? up < 0.5 : up > 0.5) continue
      const away = (across - spot[0]) ** 2 + (up - spot[1]) ** 2
      if (away <= limit ** 2) places.push([whole(1e6 * away), top, left])
    }
    places.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    const place = places.find(([, top, left]) => free(top, left))
    if (!place) continue
    const x0 = region[0] + place[2] * width / size, y1 = region[3] - place[1] * height / size
    return [x0, y1 - dh, x0 + dw, y1]
  }
  return null
}

/** Redraws the placed `dot` from the face's own (`own`, inked over `source`, `ink` its density) in `target`. */
export function seatLoneDot(dot, own, source, target, ink, balances) {
  dot.part = own
  dot.source = source
  dot.target = target
  dot.native = ink
  dot.origin = 'glyph 丶'
  // A brush dot's width is no stem's: balanced by it, Pen's comes out a hairline.
  dot.weight = [0, 0]
  dot.fixed = !balances
  dot.balanceWeight = balances
}

/** Legacy ⿺ oversized-dot redraw for held parts outside `DOT_HELD_PARTS`. */
export function seatLegacyLoneDot(parts, own, source, drawn, region, ink, balances) {
  const dot = parts.at(-1), box = drawn(dot)
  const width = region[2] - region[0], height = region[3] - region[1]
  if (box[2] - box[0] <= DOT.most * width && box[3] - box[1] <= DOT.most * height) return
  const w = source[2] - source[0], h = source[3] - source[1]
  const scale = DOT.size * Math.min(width, height) / Math.max(w, h)
  const middle = Math.min((box[0] + box[2]) / 2, region[2] - w * scale / 2)
  seatLoneDot(dot, own, source, [middle - w * scale / 2, box[3] - h * scale, middle + w * scale / 2, box[3]], ink, balances)
}
