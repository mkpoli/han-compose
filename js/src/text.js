// @ts-nocheck
// Sets a text in which any character may be a description sequence (清明⿰日ㄕ⿰亻哥) as one drawing.
//
// Ordinary characters and punctuation come from the style's own fonts, so they match the composed
// characters beside them. Lines break where the text does, in horizontal lines or in vertical
// columns from right to left. `{base|gloss}` sets a small gloss over its base, or to the right of it
// in a column. `src/han_compose/text.py` is the same setting in Python, number for number.
import { fill, partInk, partOf, placed as placedPart, svgPath } from './geometry.js'
import { bopomofoSource } from './bopomofo.js'
import { LookupError, compose } from './loader.js'
import { sourceFor, traitsOf } from './source.js'
import { arity, customAt, gaModifierAt, hangulClusterAt, modifierAt, takesModifier } from './tree.js'
import { eachLimited } from './typst.js'
import { pageLoader } from './unicode.js'

/** Marks that stand in the lower left corner of their cell, and in the upper right one in a column. */
const CORNER = new Set('、。，．')
/** Marks centred across their cell, and those centred in both directions. */
const ACROSS = new Set('：；！？'), MIDDLE = new Set('—…‥～〜·・')
/** Marks that turn with the column. */
const TURNED = new Set('「」『』（）《》〈〉【】〔〕［］｛｝—…‥～〜ー')
const SMALL_KANA = new Set('ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ')
/** Tone marks of a gloss, which stay upright in a column. */
const TONES = new Set('ˊˇˋ˙ˉ')
/** What may not begin a wrapped line (it hangs at the end of the line before) or end one. */
const NO_START = new Set([...'、。，．：；！？」』）》〉】〕］｝ー…‥—～〜·・', ...SMALL_KANA]), NO_END = new Set('「『（《〈【〔［｛')
const OPENING = new Set('「『（《〈【〔［｛'), CLOSING = new Set('」』）》〉】〕］｝')
/** Dashes and dots that join the next one in a column. */
const JOINED = new Set('—…‥')
/** What a cell gains along a column, in ems, in a style whose characters fill the em from top to bottom. */
const TALL = { woodblock: 0.08 }
/** In thousandths of an em: the space between a bracket and what it holds, and over a corner mark in a column. */
const BRACKET_GAP = 60, CORNER_TOP = 90
/** In thousandths of an em: the corner a mark is seated in, the bearing beside a letter, a word space. */
const CORNER_X = 80, CORNER_Y = 645, BEARING = 50, SPACE = 300
/** In ems: a gloss's size and the room it takes, the title's size and the space after it. */
const GLOSS = 0.45, GLOSS_ROOM = 0.5, TITLE = 1.25, TITLE_GAP = 0.9, LEADING = 1.5
/** Where a dot that begins a row stands, and the part beside it, each fitted whole: x0, y0, x1, y1 in the em. */
const DOT_SEAT = [90, 200, 320, 430], BESIDE_DOT = [330, 90, 920, 910]
/** Styles whose font writes 示 on the left as 礻. In a text a description says which of the two is meant. */
const ALTAR_STYLES = new Set(['woodblock', 'fangsong', 'regular'])
/** Styles whose fonts have no Bopomofo of their own design; TW-Kai's brush letters stand in. */
const BORROWED_LETTERS = new Set(['woodblock', 'fangsong'])
/** How far TW-Kai's glyphs are lifted in its own style, in thousandths of an em (`y_shift` in `compose.py`). */
const BORROWED_LIFT = 79.2
/** The mean stroke width of each font's ideographs, twice their area over their outline length, as a
 *  line over that length in ems (`STROKES` in `text.py`). Bopomofo letters are drawn to it. */
const STROKES = { sans: [79.2, -1.67], serif: [51.3, -0.72], woodblock: [48.9, -0.84], fangsong: [56.7, -1.17], regular: [61.3, -1.97], 'pen-writing': [52.8, -1.07] }
/** The most a letter's outline moves to reach it, and the share of a stroke's own thickness that
 *  thinning may take from each side of it. */
const MOST_GROWN = 22, THINNEST = 0.22
const LETTER = /^(?:glyph )?[\u3105-\u312F\u31A0-\u31BF]$/u
/** What stands in the place of a character that cannot be drawn: an empty frame. */
const MISSING = 'M80 80L920 80L920 920L80 920ZM130 130L130 870L870 870L870 130Z'
/** The bundled files a text reads itself: each style's punctuation and Latin letters, and TW-Kai's Bopomofo. */
const MARKS = 'sources/text-marks/outlines.json.gz', LETTERS = 'sources/bopomofo/outlines.json.gz'

const numbers = args => args.trim() ? args.trim().split(/[\s,]+/).map(Number) : []
const sum = values => values.reduce((a, b) => a + b, 0)

/** An SVG path of absolute M, L, Q, C and Z commands as closed rings of points, `[x, y]` pairs. */
function pathRings(d, steps = 8) {
  const rings = []
  let ring = [], last = null
  for (const [, kind, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = numbers(args)
    if (kind === 'M' || kind === 'Z') { if (ring.length > 2) rings.push(ring); ring = [] }
    if (kind === 'M' || kind === 'L') ring.push([v[0], v[1]])
    else if (kind !== 'Z') for (let s = 1; s <= steps; s++) {
      const t = s / steps, u = 1 - t
      ring.push(kind === 'Q'
        ? [0, 1].map(k => u * u * last[k] + 2 * u * t * v[k] + t * t * v[2 + k])
        : [0, 1].map(k => u ** 3 * last[k] + 3 * u * u * t * v[k] + 3 * u * t * t * v[2 + k] + t ** 3 * v[4 + k]))
    }
    if (v.length) last = v.slice(-2)
  }
  if (ring.length > 2) rings.push(ring)
  return rings
}

/** A path's box, `[x0, y0, x1, y1]`. */
function boxOf(d) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of pathRings(d)) for (const [x, y] of ring) {
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y)
  }
  return box
}

/** A path's area, its sign by the way it winds, and the length of its outline. */
function measure(d) {
  let area = 0, length = 0
  for (const ring of pathRings(d)) ring.forEach(([x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]
    area += (x * ny - nx * y) / 2
    length += Math.hypot(nx - x, ny - y)
  })
  return { area, length }
}

/** How far it is from a corner of an outline to the other side of its ink, in a direction. */
function acrossInk(corners, at, ux, uy) {
  const [x, y] = corners[at], n = corners.length
  let nearest = Infinity
  for (let i = 0; i < n; i++) {
    const before = (i + n - 1) % n
    if (i === at || before === at) continue
    const [qx, qy] = corners[i], [px, py] = corners[before]
    const ex = qx - px, ey = qy - py, cross = ux * ey - uy * ex
    if (Math.abs(cross) < 1e-9) continue
    const along = ((px - x) * ey - (py - y) * ex) / cross, share = ((px - x) * uy - (py - y) * ux) / cross
    if (along > 0 && share >= 0 && share <= 1) nearest = Math.min(nearest, along)
  }
  return nearest
}

/** A path with its outline moved outwards by `by`, or inwards where that is negative; corners keep
 *  their shape up to twice the move. Moving inwards, no point goes further than `THINNEST` of the ink
 *  before it, so that a fine tip stays one. @param {string} d @param {number} by */
export function grownPath(d, by) {
  const outwards = measure(d).area > 0 ? by : -by
  const out = []
  for (const [contour] of d.matchAll(/M[^MZ]*/g)) {
    const parts = [...contour.matchAll(/([MLQC])([^MLQCZ]*)/g)].map(([, kind, args]) => {
      const v = numbers(args), points = []
      for (let i = 0; i < v.length; i += 2) points.push([v[i], v[i + 1]])
      return [kind, points]
    })
    const points = parts.flatMap(([, some]) => some), same = (p, q) => p[0] === q[0] && p[1] === q[1]
    // The corners, each once: a repeated point has no direction of its own.
    const corners = points.filter((p, i) => !same(p, points.at(i - 1)))
    const moved = new Map()
    corners.forEach(([x, y], i) => {
      if (moved.has(`${x} ${y}`)) return
      const [px, py] = corners.at(i - 1), [nx, ny] = corners[(i + 1) % corners.length]
      const before = Math.hypot(x - px, y - py), after = Math.hypot(nx - x, ny - y)
      const ax = (y - py) / before, ay = (px - x) / before, bx = (ny - y) / after, by2 = (x - nx) / after
      let reach = outwards
      if (by < 0) {
        const turn = Math.sign(outwards) / Math.max(Math.hypot(ax + bx, ay + by2), 1e-9)
        reach = Math.sign(outwards) * Math.min(-by, THINNEST * acrossInk(corners, i, (ax + bx) * turn, (ay + by2) * turn))
      }
      const share = reach / Math.max(1 + ax * bx + ay * by2, 0.5)
      moved.set(`${x} ${y}`, `${(x + (ax + bx) * share).toFixed(1)} ${(y + (ay + by2) * share).toFixed(1)}`)
    })
    for (const [kind, some] of parts) out.push(kind + some.map(([x, y]) => moved.get(`${x} ${y}`)).join(' '))
    out.push('Z')
  }
  return out.join('')
}

/** A path of absolute commands scaled and then moved. */
const movedPath = (d, scale, dx, dy) => d.replace(/([MLQC])([^MLQCZ]*)/g, (_, kind, args) =>
  kind + numbers(args).map((v, i) => (v * scale + (i % 2 ? dy : dx)).toFixed(1)).join(' '))

/** Paths scaled together to the most their seat holds, in its middle. */
function fitted(paths, seat) {
  const [x0, y0, x1, y1] = boxOf(paths.join(''))
  const scale = Math.min((seat[2] - seat[0]) / (x1 - x0), (seat[3] - seat[1]) / (y1 - y0))
  return paths.map(d => movedPath(d, scale, (seat[0] + seat[2] - (x0 + x1) * scale) / 2, (seat[1] + seat[3] - (y0 + y1) * scale) / 2))
}

/** Whether `char` belongs to the one before it: a variation selector or a combining mark. */
const extendsLast = char => /^[\uFE00-\uFE0F\u{E0100}-\u{E01EF}\u0300-\u036F\u3099\u309A]$/u.test(char)

/** Where the character or the description starting at `at` ends; null where a description is cut short. */
function unitEnd(chars, at) {
  for (let wanted = 1; wanted > 0; wanted--) {
    if (at >= chars.length) return null
    const operands = arity(chars[at])
    if (operands) {
      const note = takesModifier(chars[at]) ? modifierAt(chars, at + 1) : ''
      at += note ? [...note].length + 3 : 1
      const ga = gaModifierAt(chars, at)
      if (ga) at += [...ga].length + 3
      wanted += operands
      continue
    }
    at = (customAt(chars, at) ?? hangulClusterAt(chars, at))?.end ?? at + 1
    while (at < chars.length && extendsLast(chars[at])) at++
  }
  return at
}

/** A letter or a kana written with a combining mark, as the one character it is where there is one. */
const accented = unit => /^[\0-\u30FF].*[\u0300-\u036F\u3099\u309A]$/u.test(unit) && !arity([...unit][0]) ? unit.normalize('NFC') : unit

/** The characters and descriptions of a line, in order; an operator without its operands stands
 *  alone. @param {string} line @returns {string[]} */
export function textUnits(line) {
  const chars = [...line], out = []
  for (let at = 0; at < chars.length;) {
    const end = unitEnd(chars, at) ?? at + 1
    out.push(accented(chars.slice(at, end).join('')))
    at = end
  }
  return out
}

/** How many characters a text sets: a sequence, a gloss's character and a line end each count as one.
 *  @param {string} text */
export const textLength = text => linesOf(text).flatMap(runs).reduce((n, [base, gloss]) => n + textUnits(base).length + textUnits(gloss ?? '').length, linesOf(text).length - 1)

/** The lines of a text, without the empty ones at its ends. @param {string} text */
const linesOf = text => text.replaceAll('\r\n', '\n').replace(/^\n+|\n+$/g, '').split('\n')

/** A line as `[text, gloss]` runs: `{漢字|かんじ}` is a base with its gloss, everything else has null. */
function runs(line) {
  const out = []
  let at = 0
  for (const found of line.matchAll(/\{([^{}|]+)\|([^{}|]+)\}/g)) {
    if (found.index > at) out.push([line.slice(at, found.index), null])
    out.push([found[1], found[2]])
    at = found.index + found[0].length
  }
  if (at < line.length) out.push([line.slice(at), null])
  return out
}

/** Whether a character takes its own width instead of a full cell: letters, with their
 *  marks, digits and curly quotes. A Hangul letter or syllable and a component written out do not. */
const isNarrow = text => /^[\0-\u10FF\u1200-\u1FFF][\u0300-\u036F\uFE00-\uFE0F]*$/.test(text) && text !== '·' || '“”‘’'.includes(text)
const shifted = ([a, b, c, d, e, f], dx, dy, scale = 1) => [a * scale, b * scale, c * scale, d * scale, e * scale + dx, f * scale + dy]

/** Draws the characters of a text from one export in one style, each once. */
class Setter {
  constructor(source, fontStyle, read) {
    this.exported = source
    this.style = fontStyle
    this.tall = TALL[fontStyle] ?? 0
    this.read = read
    /** @type {Map<string, { text: string, d: string, cut: string, kanjivg: boolean }>} */
    this.glyphs = new Map()
    this.missing = []
    // A style without letters of its own takes TW-Kai's.
    this.letters = BORROWED_LETTERS.has(fontStyle) ? bopomofoSource({ fallback: source, style: 'fangsong', ...(read ? { load: () => read(LETTERS) } : {}) }) : source
  }

  async draw(texts) {
    this.marks = (await (this.read ?? pageLoader)(MARKS)).faces?.[this.style] ?? {}
    const wanted = [...new Set(texts)].filter(text => !/^[ \t\u3000]$/u.test(text)), failed = new Set()
    await eachLimited(wanted, 8, async text => {
      let drawn = null
      try { drawn = arity([...text][0]) || [...text].length > 1 ? await this.described(text) : await this.plain(text) } catch (error) {
        // A sequence nested past what the engine can follow is one it cannot draw.
        if (!(error instanceof LookupError) && !(error instanceof RangeError && /call stack/i.test(error.message))) throw error
      }
      if (!drawn?.d) { failed.add(text); drawn = { text, d: MISSING, cut: '', kanjivg: false } }
      this.glyphs.set(text, { ...drawn, box: boxOf(drawn.d) })
    })
    this.missing = wanted.filter(text => failed.has(text))
  }

  /** The source one character or sequence draws from. */
  sourceOf(text) {
    return sourceFor(text, { exported: this.letters, fontStyle: this.style, remote: true, read: this.read, traits: { ...traitsOf(text), bopomofo: false } })
  }

  /** A character as the font sets it, at its own place in the em. */
  async plain(char) {
    if (Object.hasOwn(this.marks, char)) return { text: char, d: this.marks[char], cut: '', kanjivg: false }
    const source = this.sourceOf(char)
    await source.ready()
    for (let round = 0; round < 8; round++) {
      const store = source.store(), record = store.rec(char)
      if (store.missing.size) { await source.load(store.missing); continue }
      if (!record?.G) break
      const part = partOf(record.G)
      const d = svgPath([placedPart(part, part.box, part.box, partInk(part), '')])
      const seated = BORROWED_LETTERS.has(this.style) && LETTER.test(char) ? movedPath(d, 1, 0, -BORROWED_LIFT) : d
      return this.evened(char, [{ d: seated, origin: `glyph ${char}` }], '', false)
    }
    return this.described(char)
  }

  async described(sequence) {
    const source = this.sourceOf(sequence), options = { fontStyle: this.style, fillLetters: true }
    if (sequence.includes('⿰示') && ALTAR_STYLES.has(this.style)) {
      await source.ready()
      let hosts = []
      for (let round = 0; round < 8; round++) {
        const store = source.store()
        hosts = store.hosts('示', 'L')
        if (!store.missing.size) break
        await source.load(store.missing)
      }
      try { return this.seated(sequence, await compose(source, sequence, { ...options, exclude: hosts.map(host => host.h) })) } catch (error) {
        if (!(error instanceof LookupError)) throw error
      }
    }
    return this.seated(sequence, await compose(source, sequence, options))
  }

  /** A composed drawing as the text's glyph; null where it has something without an outline: an
   *  emoji or a private-use character. */
  seated(sequence, drawing) {
    if (drawing.emoji?.length || drawing.pua?.length) return null
    return this.evened(sequence, drawing.parts.filter(part => !part.cut && !part.operandOnly), drawing.cut ?? '', drawing.kanjivg)
  }

  /** The parts as one path, Bopomofo letters brought to the stroke width of the style's ideographs. */
  evened(text, parts, cut, kanjivg) {
    let paths = parts.map(part => part.d)
    // A dot that begins a row keeps the size of a dot, and is not stretched to a stroke.
    if (text.startsWith('⿰丶') && paths.length > 1 && !cut) paths = [...fitted(paths.slice(0, 1), DOT_SEAT), ...fitted(paths.slice(1), BESIDE_DOT)]
    const letters = parts.map(part => LETTER.test(part.origin ?? ''))
    if (letters.includes(true)) {
      const [start, slope] = STROKES[this.style], goal = start + slope * sum(paths.map(d => measure(d).length)) / 1000
      letters.forEach((letter, i) => {
        if (!letter || !paths[i]) return
        const { area, length } = measure(paths[i])
        paths[i] = grownPath(paths[i], Math.max(-MOST_GROWN, Math.min(MOST_GROWN, (goal - 2 * Math.abs(area) / length) / 2)))
      })
    }
    return { text, d: paths.join(''), cut, kanjivg: Boolean(kanjivg) }
  }
}

/** One character in its cell, longer in a column of a style with tall characters. */
function cellOf(setter, text, vertical) {
  const cell = seatedCell(setter, text, vertical)
  if (!vertical || !setter.tall || cell.advance !== 1 || JOINED.has(text)) return cell
  return { text, advance: 1 + setter.tall, placed: cell.placed.map(([glyph, matrix]) => [glyph, shifted(matrix, 0, setter.tall * 500)]) }
}

/** One character or description in its cell, seated as horizontal or vertical setting seats it. */
function seatedCell(setter, text, vertical) {
  if (/^[ \t\u3000]$/u.test(text)) return { text, advance: text === '\u3000' ? 1 : SPACE / 1000, placed: [] }
  const glyph = setter.glyphs.get(text)
  if (glyph.d === MISSING) return { text, advance: 1, placed: [[glyph, [1, 0, 0, 1, 0, 0]]] }
  const [x0, y0, x1, y1] = glyph.box
  if (isNarrow(text) && !TONES.has(text)) {
    return { text, advance: (x1 - x0 + 2 * BEARING) / 1000, placed: [[glyph, vertical ? [0, 1, -1, 0, 1000, BEARING - x0] : [1, 0, 0, 1, BEARING - x0, 0]]] }
  }
  let dx = 0, dy = 0
  if (CORNER.has(text)) [dx, dy] = vertical ? [1000 - CORNER_X - x1, Math.max(1000 - CORNER_Y - y1, CORNER_TOP - y0)] : [CORNER_X - x0, CORNER_Y - y0]
  else if (ACROSS.has(text) || MIDDLE.has(text) || TONES.has(text)) {
    dx = 500 - (x0 + x1) / 2
    if (MIDDLE.has(text)) dy = 500 - (y0 + y1) / 2
  } else if (OPENING.has(text)) dx = Math.max(0, 1000 - BRACKET_GAP - x1)
  else if (CLOSING.has(text)) dx = Math.min(0, BRACKET_GAP - x0)
  else if (vertical && SMALL_KANA.has(text)) [dx, dy] = [110, -110]
  // The long vowel mark is turned and mirrored, so that its stroke still begins at its head.
  const matrix = !(vertical && TURNED.has(text)) ? [1, 0, 0, 1, dx, dy] : text === 'ー' ? [0, 1, 1, 0, dy, dx] : [0, 1, -1, 0, 1000 - dy, dx]
  return { text, advance: 1, placed: [[glyph, matrix]] }
}

/** Cells one after another: the length they take, in ems, and their glyphs in thousandths of one. */
function rowOf(cells, vertical, spacing, scale = 1) {
  let pen = 0
  const placed = []
  cells.forEach((cell, i) => {
    if (i) pen += spacing
    const along = pen * 1000
    for (const [glyph, matrix] of cell.placed) placed.push([glyph, shifted(matrix, vertical ? 0 : along, vertical ? along : 0, scale)])
    pen += cell.advance * scale
  })
  return { length: pen, placed }
}

/** A base with its gloss over it, or at its right in a column, each centred on the other. */
function glossed(setter, base, gloss, vertical, spacing) {
  const inner = rowOf(textUnits(base).map(text => cellOf(setter, text, vertical)), vertical, spacing)
  const over = rowOf(textUnits(gloss).map(text => cellOf(setter, text, vertical)), vertical, 0, GLOSS)
  const advance = Math.max(inner.length, over.length), at = (advance - inner.length) * 500, side = (advance - over.length) * 500
  return { text: base, advance, placed: [
    ...inner.placed.map(([glyph, matrix]) => [glyph, shifted(matrix, vertical ? 0 : at, vertical ? at : 0)]),
    ...over.placed.map(([glyph, matrix]) => [glyph, shifted(matrix, vertical ? 1000 : side, vertical ? side : -GLOSS * 1000)]),
  ] }
}

const cellsOf = (setter, line, vertical, spacing) => runs(line).flatMap(([text, gloss]) =>
  gloss === null ? textUnits(text).map(unit => cellOf(setter, unit, vertical)) : [glossed(setter, text, gloss, vertical, spacing)])

/** Cells broken into lines of at most `limit` ems. A closing mark hangs at the end of its line, and
 *  an opening one goes with what it opens. */
function wrapped(cells, limit, spacing) {
  const lines = [[]]
  let pen = 0
  for (const cell of cells) {
    let line = lines.at(-1)
    let step = cell.advance + (line.length ? spacing : 0)
    if (line.length && pen + step > limit + 1e-6 && !NO_START.has(cell.text)) {
      let end = line.length
      while (end && NO_END.has(line[end - 1].text)) end--
      // A line of opening marks alone has nowhere to break.
      if (end) lines.push(line = line.splice(end))
      pen = sum(line.map(c => c.advance)) + spacing * Math.max(line.length - 1, 0)
      step = cell.advance + (line.length ? spacing : 0)
    }
    line.push(cell)
    pen += step
  }
  return lines
}

/** A colour as `#rrggbb`. */
function colourOf(value) {
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) throw new RangeError(`${value} is not a colour written #rgb or #rrggbb.`)
  return (value.length === 7 ? value : value.replace(/[^#]/g, '$&$&')).toLowerCase()
}

/**
 * @typedef {object} TextDrawing
 * @property {number} width in pixels
 * @property {number} height in pixels
 * @property {string[]} missing the characters no font and no description draws, each once; an empty frame stands where they would
 * @property {boolean} kanjivg whether a part was cut along KanjiVG's groups: the drawing is then CC BY-SA 3.0
 * @property {() => string} svg the drawing as an SVG document
 * @property {() => Promise<Uint8Array>} png the drawing as a PNG file
 */

/**
 * `text` drawn from one export, a line of it to a line of the drawing. `source` is the export's own
 * (`fromUrl`, `exportSource`), and `fontStyle` its style.
 *
 * `size` is the pixels of one character; `leading`, `spacing` and `margin` are in characters: from
 * line to line, between two characters, and round the whole. `wrap` breaks lines longer than that
 * many characters. `read` answers a bundled file's parsed JSON by its path under the package's
 * `data/` (`sources/text-marks/outlines.json.gz`), for a host that serves those files elsewhere.
 * @param {ReturnType<typeof import('./source.js').exportSource>} source
 * @param {string} text
 * @param {{ fontStyle?: string, title?: string, vertical?: boolean, size?: number, wrap?: number, leading?: number, spacing?: number, margin?: number, ink?: string, background?: string | null, read?: (path: string) => Promise<any> }} [options]
 * @returns {Promise<TextDrawing>}
 */
export async function composeText(source, text, { fontStyle = 'sans', title = '', vertical = false, size = 64, wrap = 0, leading = 0, spacing = 0, margin = 1, ink = '#000000', background = '#ffffff', read } = {}) {
  if (!(size > 0) || !(wrap >= 0) || !(leading >= 0) || !(margin >= 0)) throw new RangeError('size must be positive, and wrap, leading and margin may not be negative.')
  if (!Object.hasOwn(STROKES, fontStyle)) throw new RangeError(`${fontStyle} is not one of ${Object.keys(STROKES).join(', ')}.`)
  ink = colourOf(ink)
  background = background ? colourOf(background) : null
  title = linesOf(title).join(' ')
  const written = linesOf(text)
  const setter = new Setter(source, fontStyle, read), all = [...written, title].flatMap(runs)
  await setter.draw(all.flatMap(([base, gloss]) => [...textUnits(base), ...textUnits(gloss ?? '')]))
  const lines = written.flatMap(line => {
    const cells = cellsOf(setter, line, vertical, spacing)
    return wrap ? wrapped(cells, wrap * (1 + (vertical ? setter.tall : 0)), spacing) : [cells]
  })
  const room = all.some(([, gloss]) => gloss !== null) ? GLOSS_ROOM : 0
  leading = leading || LEADING + room / 2
  const rows = lines.map(cells => rowOf(cells, vertical, spacing)), heading = rowOf(title ? cellsOf(setter, title, vertical, spacing) : [], vertical, spacing)
  // Along the lines, and across them from the first.
  const longest = Math.max(...rows.map(row => row.length), heading.length * TITLE + (vertical ? 2 : 0))
  const begin = title ? TITLE * (1 + room) + TITLE_GAP : 0
  const across = begin + room + (rows.length - 1) * leading + 1
  const placed = []
  /** A row whose cells begin `along` the line and `down` across the lines, the latter up to their far edge. */
  const put = (row, along, down, scale) => {
    const [x, y] = vertical ? [across - down - scale, along] : [along, down]
    for (const [glyph, matrix] of row.placed) placed.push([glyph, shifted(shifted(matrix, x * 1000, y * 1000, scale), margin * size, margin * size, size / 1000)])
  }
  if (title) put(heading, vertical ? 2 : (longest - heading.length * TITLE) / 2, TITLE * room, TITLE)
  rows.forEach((row, i) => put(row, 0, begin + room + i * leading, 1))
  const [wide, high] = vertical ? [across, longest] : [longest, across]
  const width = Math.ceil((wide + 2 * margin) * size), height = Math.ceil((high + 2 * margin) * size)
  return {
    width, height, missing: setter.missing, kanjivg: placed.some(([glyph]) => glyph.kanjivg),
    svg: () => textSvg(placed, width, height, ink, background),
    png: () => textPng(placed, width, height, ink, background),
  }
}

function textSvg(placed, width, height, ink, background) {
  const number = value => String(Number(value.toFixed(4)) || 0)
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`]
  if (background) out.push(`<rect width="${width}" height="${height}" fill="${background}"/>`)
  out.push(`<g fill="${ink}">`)
  placed.forEach(([glyph, matrix], i) => {
    const at = `matrix(${matrix.map(number).join(' ')})`
    out.push(glyph.cut
      ? `<g transform="${at}"><mask id="cut${i}"><rect x="-500" y="-500" width="2000" height="2000" fill="#fff"/><path d="${glyph.cut}" fill="#000"/></mask><path d="${glyph.d}" mask="url(#cut${i})"/></g>`
      : `<path transform="${at}" d="${glyph.d}"/>`)
  })
  return `${out.join('')}</g></svg>`
}

/** Pixels are covered in steps of a sixteenth: each is sampled at 4 × 4 points. */
const FINE = 4

/** Adds what a glyph covers of each pixel to `cover`. */
function addCoverage(cover, width, height, glyph, [a, b, c, d, e, f]) {
  // `fill` counts y upwards.
  const onPage = path => pathRings(path).map(ring => ring.flatMap(([x, y]) => [a * x + c * y + e, -(b * x + d * y + f)]))
  const rings = onPage(glyph.d)
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const ring of rings) for (let i = 0; i < ring.length; i += 2) {
    left = Math.min(left, ring[i]); right = Math.max(right, ring[i])
    top = Math.min(top, -ring[i + 1]); bottom = Math.max(bottom, -ring[i + 1])
  }
  left = Math.max(Math.floor(left), 0); top = Math.max(Math.floor(top), 0)
  right = Math.min(Math.ceil(right), width); bottom = Math.min(Math.ceil(bottom), height)
  if (!(left < right && top < bottom)) return
  const side = Math.max(right - left, bottom - top), box = [left, -top - side, left + side, -top], fine = side * FINE
  const inked = fill(rings, fine, box), taken = glyph.cut ? fill(onPage(glyph.cut), fine, box) : null
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    let count = 0
    for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
      const at = ((y - top) * FINE + v) * fine + (x - left) * FINE + u
      if (inked[at] && !taken?.[at]) count++
    }
    const at = y * width + x
    if (count) cover[at] += count / FINE ** 2 * (1 - cover[at])
  }
}

/** The CRC-32 of a PNG chunk. */
function crc32(bytes) {
  let crc = -1
  for (const byte of bytes) {
    crc ^= byte
    for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xEDB88320 : 0)
  }
  return ~crc >>> 0
}

async function textPng(placed, width, height, ink, background) {
  const cover = new Float64Array(width * height)
  for (const [glyph, matrix] of placed) addCoverage(cover, width, height, glyph, matrix)
  const rgb = colour => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16))
  const front = rgb(ink), back = background ? rgb(background) : null, depth = back ? 3 : 4
  const rows = new Uint8Array(height * (1 + width * depth))
  for (let y = 0, at = 0; y < height; y++) {
    at++ // each row begins with its filter, none
    for (let x = 0; x < width; x++) {
      const share = cover[y * width + x]
      for (let k = 0; k < 3; k++) rows[at++] = back ? Math.floor(back[k] + (front[k] - back[k]) * share + 0.5) : front[k]
      if (!back) rows[at++] = Math.floor(share * 255 + 0.5)
    }
  }
  const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  const chunk = (kind, data) => {
    const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer)
    view.setUint32(0, data.length)
    out.set(new TextEncoder().encode(kind), 4)
    out.set(data, 8)
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
    return out
  }
  const head = new Uint8Array(13), view = new DataView(head.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  head.set([8, back ? 2 : 6, 0, 0, 0], 8)
  return new Uint8Array(await new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', packed), chunk('IEND', new Uint8Array())]).arrayBuffer())
}
