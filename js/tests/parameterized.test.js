import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { drawnContours, makePart, placed, pointsBox, union } from '../src/geometry.js'
import {
  isTrivialOverlayModifier,
  parseEnclosureIndex,
  parseOverlayModifier,
  findHorizontals,
  indexedEnclosureRooms,
  settleStemOverlays,
} from '../src/parameterized.js'
import { character, files, shards } from './fixtures/small-export.js'

// Synthetic geometric glyphs in font coordinates (y up, EM_BOX = [0, -120, 1000, 880]):
// 冂: left vertical [120, 0, 190, 800], right vertical [810, 0, 880, 800], top bar [120, 730, 880, 800].
const JIONG = [[120, 0, 190, 800], [810, 0, 880, 800], [120, 730, 880, 800]]
// 二: top bar [180, 560, 820, 630], bottom bar [80, 120, 920, 190].
const ER = [[180, 560, 820, 630], [80, 120, 920, 190]]
// 丨: vertical stem [465, 0, 535, 800].
const SHU = [[465, 0, 535, 800]]
// 一: horizontal bar [100, 365, 900, 435].
const YI = [[100, 365, 900, 435]]
// 〢: two vertical stems.
const CHUAN2 = [[260, 0, 330, 800], [670, 0, 740, 800]]
// 日: two verticals + three horizontals (top, middle, bottom).
const RI = [
  [160, 40, 230, 760], [770, 40, 840, 760],
  [160, 690, 840, 760], [160, 365, 840, 435], [160, 40, 840, 110],
]
// 申: box in [260..720] + central vertical stem protruding above (to 860) and below (to 0).
const SHEN = [
  [160, 260, 230, 720], [770, 260, 840, 720],
  [160, 650, 840, 720], [160, 455, 840, 525], [160, 260, 840, 330],
  [465, 0, 535, 860],
]
// 由: box in [40..540] + central vertical stem protruding above (to 840).
const YOU = [
  [160, 40, 230, 540], [770, 40, 840, 540],
  [160, 470, 840, 540], [160, 255, 840, 325], [160, 40, 840, 110],
  [465, 40, 535, 840],
]
// ⺵: top bar + four vertical legs creating 3 open-bottom bays.
const THREE_BAYS = [
  [80, 720, 920, 800],
  [80, 40, 150, 800], [340, 40, 410, 800], [590, 40, 660, 800], [850, 40, 920, 800],
]
// 丶: small dot.
const DIAN = [[440, 340, 560, 460]]

function makeSource(weighted = false) {
  const input = {
    ...files,
    ...shards('g', [
      ['冂', character('冂', JIONG)],
      ['二', character('二', ER)],
      ['丨', character('丨', SHU)],
      ['一', character('一', YI)],
      ['〢', character('〢', CHUAN2)],
      ['日', character('日', RI)],
      ['申', character('申', SHEN)],
      ['由', character('由', YOU)],
      ['⺵', character('⺵', THREE_BAYS)],
      ['丶', character('丶', DIAN)],
    ].map(([key, record]) => {
      if (!weighted) return [key, record]
      // Paired masters grow each 70-unit stem to 110 units without moving its centre.
      record.G.w = [70, 70]
      record.G.p = record.G.p.map(([ops, light]) => [ops, light,
        Buffer.from(Int16Array.from([-80, -80, 80, -80, 80, 80, -80, 80]).buffer).toString('base64')])
      return [key, record]
    })),
  }
  if (weighted) {
    const manifest = JSON.parse(files['manifest.json'])
    manifest.weighted = true
    Object.assign(manifest.constants, { stem: [[70, 110], [70, 110]],
      STEM_CURVE: [[70, 0], [70, 0]], PART_STEMS: [0.3, 0.3],
      PART_SPREAD: [1.2, 1.2], PART_SCALE_LEAST: 0.2, WEIGHT_GROWTH: 3, STATIC: true })
    input['manifest.json'] = JSON.stringify(manifest)
  }
  return createSource(async name => input[name] === undefined ? null : Uint8Array.from(Buffer.from(input[name])).buffer)
}

/** SVG box [x, y, width, height] (y down) helpers. */
const xLeft = b => b[0]
const xRight = b => b[0] + b[2]
const yTop = b => b[1]
const yBottom = b => b[1] + b[3]
const centerX = b => b[0] + b[2] / 2
const centerY = b => b[1] + b[3] / 2

describe('parameterized modifier parsing', () => {
  it('parses slice, matrix, reverse-matrix, and enclosure index modifiers', () => {
    expect(parseOverlayModifier('1:')).toEqual({ front: { kind: 'slice', start: 1, end: null }, back: null })
    expect(parseOverlayModifier(':-1')).toEqual({ front: { kind: 'slice', start: null, end: -1 }, back: null })
    expect(parseOverlayModifier('1:-1')).toEqual({ front: { kind: 'slice', start: 1, end: -1 }, back: null })
    expect(parseOverlayModifier('x_,x_')).toEqual({ front: { kind: 'matrix', rows: ['x_', 'x_'] }, back: null })
    expect(parseOverlayModifier('1:|b')).toEqual({
      front: { kind: 'slice', start: 1, end: null },
      back: { kind: 'matrix', rows: ['b'] },
    })
    expect(parseOverlayModifier('bad!')).toBeNull()
    expect(parseOverlayModifier('1|2|3')).toBeNull()

    expect(isTrivialOverlayModifier(parseOverlayModifier(':'))).toBe(true)
    expect(isTrivialOverlayModifier(parseOverlayModifier('x'))).toBe(true)
    expect(isTrivialOverlayModifier(parseOverlayModifier('xx,xx'))).toBe(false)
    expect(isTrivialOverlayModifier(parseOverlayModifier('x_,x_'))).toBe(false)

    expect(parseEnclosureIndex('0')).toBe(0)
    expect(parseEnclosureIndex('2')).toBe(2)
    expect(parseEnclosureIndex('1:')).toBeNull()
    expect(parseEnclosureIndex('-1')).toBeNull()
  })
})

describe('parameterized overlay composition', () => {
  it('preserves stroke weight while moving bar gaps into a protruding stem', async () => {
    const source = makeSource(true)
    for (const seq of ['⿻[:-1]申二', '⿻[1:]由二', '⿱⿻[:-1]申二口']) {
      await compose(source, seq)
      const composer = new Composer(source.store())
      const parts = composer.compose(seq)
      const body = parts.find(p => /glyph [申由]/u.test(p.origin))
      const bars = parts.find(p => p.origin === 'glyph 二')
      const heights = p => drawnContours(p).map(points => {
        const ys = Array.from(points).filter((_, i) => i % 2)
        return Math.max(...ys) - Math.min(...ys)
      })
      const bodyStrokes = heights(body).slice(2, 5)
      const barStrokes = heights(bars)
      const strokes = [...bodyStrokes, ...barStrokes]
      expect(Math.max(...strokes) / Math.min(...strokes)).toBeLessThan(1.25)
      expect(Math.min(...strokes)).toBeGreaterThan(35)
      for (const p of [body, bars]) for (const w of p.weight) {
        expect(Number.isFinite(w)).toBe(true)
        expect(w).toBeLessThanOrEqual(1)
      }
      // Warps must not mutate the source shared with native and subsequent compositions.
      const first = composer.compose(seq)
      expect(first.map(p => drawnContours(p))).toEqual(parts.map(p => drawnContours(p)))
    }
  })

  it('shares the final white space across weighted body counters and attached bars', async () => {
    const source = makeSource(true)
    for (const seq of ['⿻[:-1]申二', '⿻[1:]由二', '⿱⿻[:-1]申二口', '⿿⿻[:-1]申二']) {
      await compose(source, seq)
      const composer = new Composer(source.store())
      const parts = composer.compose(seq)
      const overlay = parts.filter(p => /glyph [申由二]/u.test(p.origin))
      const bands = overlay.flatMap(p => findHorizontals([p], union(drawnContours(p).map(pointsBox)), 512, false))
        .sort((a, b) => a.y0 - b.y0)
      expect(bands).toHaveLength(5)
      const gaps = bands.slice(1).map((b, i) => b.y0 - bands[i].y1)
      expect(Math.min(...gaps)).toBeGreaterThan(20)
      expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.12)
      expect(composer.compose(seq).map(drawnContours)).toEqual(parts.map(drawnContours))
    }
  })

  it('clears a weighted bar tip from its enclosure without moving the terminal edge', async () => {
    const source = makeSource(true)
    await compose(source, '⿻[:-1]申二')
    for (const mirrored of [false, true]) {
      const parts = new Composer(source.store()).compose('⿻[:-1]申二')
      const body = parts.find(p => p.origin === 'glyph 申')
      const bars = parts.find(p => p.origin === 'glyph 二')
      const inkBox = p => union(drawnContours(p).map(pointsBox))
      const before = inkBox(bars), edge = before[0] + 5
      const points = [edge - 40, before[1], edge, before[1], edge, before[3], edge - 40, before[3]]
      const piece = makePart([{ ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: points, heavy: points }])
      const frame = placed(piece, piece.box, piece.box, 0, 'frame')
      if (mirrored) for (const p of [frame, ...parts]) p.flips = [{ x: true, y: false, about: [500, 400] }]
      const key = {}, overlay = { frame: key }
      frame.stemOverlayFrame = key
      body.stemOverlay = { overlay, body: true }
      bars.stemOverlay = { overlay, body: false }
      const frameBefore = drawnContours(frame)
      settleStemOverlays([frame, ...parts])
      const after = inkBox(bars)
      expect(before[0]).toBeLessThan(edge)
      if (mirrored) {
        expect(after[2]).toBeLessThan(1000 - edge - 8)
        expect(after[0]).toBeCloseTo(1000 - before[2], 5)
      } else {
        expect(after[0]).toBeGreaterThan(edge + 8)
        expect(after[2]).toBeCloseTo(before[2], 5)
      }
      expect(after[1]).toBeCloseTo(before[1], 5)
      expect(drawnContours(frame)).toEqual(frameBefore)
    }
  })

  it('allows for the smaller movement of a shorter bar beside the spine', () => {
    const rects = boxes => {
      const piece = makePart(boxes.map(([x0, y0, x1, y1]) => {
        const points = [x0, y0, x1, y0, x1, y1, x0, y1]
        return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: points, heavy: points }
      }))
      return placed(piece, piece.box, piece.box, 0, 'test')
    }
    const body = rects([[200, 500, 800, 540], [200, 620, 800, 660], [200, 760, 800, 800], [480, 100, 520, 860]])
    const bars = rects([[100, 100, 900, 140], [400, 300, 850, 340]])
    const frame = rects([[380, 250, 415, 450]])
    const key = {}, overlay = { frame: key }
    frame.stemOverlayFrame = key
    body.stemOverlay = { overlay, body: true }
    bars.stemOverlay = { overlay, body: false }
    settleStemOverlays([frame, body, bars])
    expect(pointsBox(drawnContours(bars)[1])[0]).toBeGreaterThan(425)
    expect(pointsBox(drawnContours(bars)[0])[2]).toBe(900)
  })

  it('positions ⿻[x_,x_]冂二, ⿻[_x,_x]冂二, ⿻[__,__]冂二, and ⿻[xx,xx]冂二 distinctly', async () => {
    const source = makeSource()
    const leftCross = await compose(source, '⿻[x_,x_]冂二')
    const rightCross = await compose(source, '⿻[_x,_x]冂二')
    const inside = await compose(source, '⿻[__,__]冂二')
    const bothCross = await compose(source, '⿻[xx,xx]冂二')

    const split = drawn => {
      const frame = drawn.parts.find(p => p.origin === 'glyph 冂')
      const bars = drawn.parts.filter(p => p.origin === 'glyph 二')
      expect(frame).toBeDefined()
      expect(bars.length).toBe(2)
      return { frame: frame.box, bars: bars.map(p => p.box) }
    }

    // ⿻[x_,x_]冂二: both bars protrude past 冂's left edge and stop before 冂's right edge.
    const lc = split(leftCross)
    for (const bar of lc.bars) {
      expect(xLeft(bar)).toBeLessThan(xLeft(lc.frame) - 20)
      expect(xRight(bar)).toBeLessThan(xRight(lc.frame) + 10)
      expect(xRight(bar)).toBeGreaterThan(centerX(lc.frame))
    }

    // ⿻[_x,_x]冂二: both bars start inside 冂's left stem and protrude past 冂's right edge.
    const rc = split(rightCross)
    for (const bar of rc.bars) {
      expect(xLeft(bar)).toBeGreaterThan(xLeft(rc.frame) - 10)
      expect(xLeft(bar)).toBeLessThan(centerX(rc.frame))
      expect(xRight(bar)).toBeGreaterThan(xRight(rc.frame) + 20)
    }

    // ⿻[__,__]冂二: both bars stay inside 冂's horizontal span.
    const ins = split(inside)
    for (const bar of ins.bars) {
      expect(xLeft(bar)).toBeGreaterThan(xLeft(ins.frame) - 5)
      expect(xRight(bar)).toBeLessThan(xRight(ins.frame) + 5)
    }

    // ⿻[xx,xx]冂二: both bars protrude past both sides of 冂.
    // The bars are one part of the drawing, as they are one operand.
    expect(bothCross.parts).toHaveLength(2)
    const [crossed, bars] = bothCross.parts.map(p => p.box)
    expect(xLeft(bars)).toBeLessThan(xLeft(crossed) - 20)
    expect(xRight(bars)).toBeGreaterThan(xRight(crossed) + 20)

    // Unmodified ⿻冂二 and trivial modifiers ⿻[:]冂二 / ⿻[x]冂二 render identically to ⿻[xx,xx]冂二.
    for (const equiv of ['⿻冂二', '⿻[:]冂二', '⿻[x]冂二']) {
      const drawn = await compose(source, equiv)
      expect(drawn.parts.map(p => p.box)).toEqual(bothCross.parts.map(p => p.box))
    }
  })

  it('positions ⿻[l]丨一 and ⿻[r]丨一 on opposite sides of 丨', async () => {
    const source = makeSource()
    const left = await compose(source, '⿻[l]丨一')
    const right = await compose(source, '⿻[r]丨一')
    const lStem = left.parts.find(p => p.origin === 'glyph 丨').box
    const lBar = left.parts.find(p => p.origin === 'glyph 一').box
    const rStem = right.parts.find(p => p.origin === 'glyph 丨').box
    const rBar = right.parts.find(p => p.origin === 'glyph 一').box

    expect(centerX(lBar)).toBeLessThan(centerX(lStem))
    expect(centerX(rBar)).toBeGreaterThan(centerX(rStem))
  })

  it('distinguishes ⿻[1:]丨日 (甲), ⿻[:-1]丨日 (由), ⿻[1:-1]丨日 (田), ⿻[:-2]丨日 (甴), ⿻[2:]丨日 (曱)', async () => {
    const source = makeSource()
    const jia = await compose(source, '⿻[1:]丨日')
    const you = await compose(source, '⿻[:-1]丨日')
    const tian = await compose(source, '⿻[1:-1]丨日')
    const zha = await compose(source, '⿻[:-2]丨日')
    const yue = await compose(source, '⿻[2:]丨日')

    const pair = drawn => ({
      stem: drawn.parts.find(p => p.origin === 'glyph 丨').box,
      box: drawn.parts.find(p => p.origin === 'glyph 日').box,
    })

    // 甲 [1:]: stem starts at top bar of 日, protrudes below bottom bar of 日.
    const pJia = pair(jia)
    expect(yTop(pJia.stem)).toBeGreaterThanOrEqual(yTop(pJia.box) - 5)
    expect(yBottom(pJia.stem)).toBeGreaterThan(yBottom(pJia.box) + 50)

    // 由 [:-1]: stem protrudes above top bar of 日, stops at bottom bar of 日.
    const pYou = pair(you)
    expect(yTop(pYou.stem)).toBeLessThan(yTop(pYou.box) - 50)
    expect(yBottom(pYou.stem)).toBeLessThanOrEqual(yBottom(pYou.box) + 5)

    // 田 [1:-1]: stem stays between top and bottom bars of 日.
    const pTian = pair(tian)
    expect(yTop(pTian.stem)).toBeGreaterThanOrEqual(yTop(pTian.box) - 5)
    expect(yBottom(pTian.stem)).toBeLessThanOrEqual(yBottom(pTian.box) + 5)

    // 甴 [:-2]: stem protrudes above 日 and stops near the middle bar (above 由's bottom).
    const pZha = pair(zha)
    expect(yTop(pZha.stem)).toBeLessThan(yTop(pZha.box) - 50)
    expect(yBottom(pZha.stem)).toBeLessThan(centerY(pZha.box) + 40)

    // 曱 [2:]: stem starts near the middle bar and protrudes below 日.
    const pYue = pair(yue)
    expect(yTop(pYue.stem)).toBeGreaterThan(centerY(pYue.box) - 40)
    expect(yBottom(pYue.stem)).toBeGreaterThan(yBottom(pYue.box) + 50)
  })

  it('places 二 on the lower protruding stem of 申 in ⿻[:-1]申二 and upper stem of 由 in ⿻[1:]由二', async () => {
    const source = makeSource()
    const shenEr = await compose(source, '⿻[:-1]申二')
    const shen = shenEr.parts.find(p => p.origin === 'glyph 申').box
    const er = shenEr.parts.find(p => p.origin === 'glyph 二').box
    // 二 sits in the lower stem zone below 申's box (roughly bottom 30% of 申).
    const shenBoxBottom = yTop(shen) + shen[3] * (1 - 260 / 860)
    expect(yTop(er)).toBeGreaterThan(shenBoxBottom)
    // 申's bottom stem reaches into 二's lower bar, and 二 keeps its full horizontal width.
    expect(yBottom(shen)).toBeGreaterThan(centerY(er))
    expect(yBottom(shen)).toBeLessThanOrEqual(yBottom(er) + 5)
    expect(er[2]).toBeGreaterThan(700)
    expect(shen[2]).toBeGreaterThan(er[2] * 0.72)

    const youEr = await compose(source, '⿻[1:]由二')
    const you = youEr.parts.find(p => p.origin === 'glyph 由').box
    const erTop = youEr.parts.find(p => p.origin === 'glyph 二').box
    // 二 sits in the upper stem zone above 由's box (roughly top 37% of 由).
    const youBoxTop = yTop(you) + you[3] * (300 / 800)
    expect(yBottom(erTop)).toBeLessThan(youBoxTop)
    expect(yTop(you)).toBeLessThan(centerY(erTop))
    expect(yTop(you)).toBeGreaterThanOrEqual(yTop(erTop) - 5)
    expect(erTop[2]).toBeGreaterThan(700)

    // Single-bar B (一) also attaches to the protruding stem rather than cutting through the box.
    const shenYi = await compose(source, '⿻[:-1]申一')
    const shen1 = shenYi.parts.find(p => p.origin === 'glyph 申').box
    const yiBot = shenYi.parts.find(p => p.origin === 'glyph 一').box
    const shen1BoxBottom = yTop(shen1) + shen1[3] * (1 - 260 / 860)
    expect(yTop(yiBot)).toBeGreaterThan(shen1BoxBottom)
    expect(yBottom(shen1)).toBeGreaterThan(centerY(yiBot))
    expect(yBottom(shen1)).toBeLessThanOrEqual(yBottom(yiBot) + 2)

    const youYi = await compose(source, '⿻[1:]由一')
    const you1 = youYi.parts.find(p => p.origin === 'glyph 由').box
    const yiTop = youYi.parts.find(p => p.origin === 'glyph 一').box
    const you1BoxTop = yTop(you1) + you1[3] * (300 / 800)
    expect(yBottom(yiTop)).toBeLessThan(you1BoxTop)
    expect(yTop(you1)).toBeLessThan(centerY(yiTop))
    expect(yTop(you1)).toBeGreaterThanOrEqual(yTop(yiTop) - 2)
  })

  it('trims per-column stems and per-row bars in ⿻[,._]〢二', async () => {
    const source = makeSource()
    const drawn = await compose(source, '⿻[,._]〢二')
    const stems = drawn.parts.filter(p => p.origin === 'glyph 〢').map(p => p.box).sort((a, b) => xLeft(a) - xLeft(b))
    const bars = drawn.parts.filter(p => p.origin === 'glyph 二').map(p => p.box).sort((a, b) => yTop(a) - yTop(b))
    expect(stems.length).toBe(2)
    expect(bars.length).toBe(2)
    // Left vertical stops at bottom bar; right vertical continues below it.
    expect(yBottom(stems[0])).toBeLessThan(yBottom(stems[1]) - 40)
    // Top bar protrudes past right stem; bottom bar stops at right stem.
    expect(xRight(bars[0])).toBeGreaterThan(xRight(bars[1]) + 40)
  })
})

describe('parameterized indexed enclosures', () => {
  it('places ⿴[0]日丶 in the upper cavity and ⿴[1]日丶 in the lower cavity', async () => {
    const source = makeSource()
    const top = await compose(source, '⿴[0]日丶')
    const bot = await compose(source, '⿴[1]日丶')
    const topDot = top.parts.find(p => p.origin === 'glyph 丶').box
    const botDot = bot.parts.find(p => p.origin === 'glyph 丶').box
    expect(centerY(topDot)).toBeLessThan(centerY(botDot) - 150)
  })

  it('counts the gaps of one column from the top, though the lower one lies further left (戌)', () => {
    const size = 48
    /** @param {number[][]} bars rows and columns of 48, from the top left */
    const rooms = (op, bars) => indexedEnclosureRooms({ ENCLOSE: { '⿵': 'LRT', '⿷': 'LBT' }, C: { ROOM_MARGIN: 0 }, stem0: [[1]] }, op,
      bars.map(([r0, r1, c0, c1]) => {
        const points = Float64Array.from([c0, size - r1, c1, size - r1, c1, size - r0, c0, size - r0])
        const piece = makePart([{ ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: points, heavy: points }])
        return placed(piece, piece.box, piece.box, 0, 'test')
      }), [0, 0, size, size])
    const left = [4, 44, 4, 7], right = [4, 44, 41, 44], top = [4, 7, 4, 44]
    const middles = rooms('⿵', [left, right, top, [4, 44, 28, 31], [22, 25, 4, 25], [22, 44, 22, 25]]).map(b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])
    expect(middles[0][1]).toBeGreaterThan(middles[1][1])
    expect(middles[1][0]).toBeLessThan(middles[0][0])
    expect(middles[2][0]).toBeGreaterThan(30)
    // Two gaps corner to corner, parted only by the bar between their rows.
    expect(rooms('⿵', [left, right, top, [22, 25, 4, 44], [7, 22, 25, 41], [25, 44, 7, 23]])).toHaveLength(2)
  })

  it('places ⿵[0]⺵丶, ⿵[1]⺵丶, and ⿵[2]⺵丶 in left, middle, and right bays', async () => {
    const source = makeSource()
    const d0 = await compose(source, '⿵[0]⺵丶')
    const d1 = await compose(source, '⿵[1]⺵丶')
    const d2 = await compose(source, '⿵[2]⺵丶')
    const x0 = centerX(d0.parts.find(p => p.origin === 'glyph 丶').box)
    const x1 = centerX(d1.parts.find(p => p.origin === 'glyph 丶').box)
    const x2 = centerX(d2.parts.find(p => p.origin === 'glyph 丶').box)
    expect(x0).toBeLessThan(x1 - 100)
    expect(x1).toBeLessThan(x2 - 100)
  })
})
