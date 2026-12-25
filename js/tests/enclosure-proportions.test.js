import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { drawsYen, jiongLid, openedRoom, splitLowestBar, splitStack, splitYen, yenCells, yenSpread, yenTwin } from '../src/yen-forms.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const makeSource = async (seq, extraGlyphs = {}, extraHosts = {}) => {
  const input = {
    ...files,
    ...shards('g', Object.entries({ ...records, ...extraGlyphs })),
    ...(Object.keys(extraHosts).length ? shards('h', Object.entries(extraHosts)) : {}),
  }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, seq, { fontStyle: 'sans' })
  return src
}

it('falls back to own glyph in learned() when a host cut exceeds STRETCH instead of aborting', async () => {
  const wideBar = character('一', [[100, 420, 900, 500]])
  const shortHost = character('元', [[320, 640, 680, 730], [100, 0, 900, 500]])
  const frame = character('冂', [[120, -60, 880, 760]])
  const src = await makeSource(
    '⿱一冂',
    { 一: wideBar, 元: shortHost, 冂: frame },
    { 一: { T: [{ h: '元', k: [0], op: '⿱', s: ['儿'], v: 1 }] } },
  )
  const c = new Composer(src.store(), { fontStyle: 'regular' })
  c.predict = () => [[120, 330, 880, 415], [180, -55, 840, 295]]
  const parts = c.learned('⿱', ['一', '冂'], [120, -55, 880, 415])
  expect(parts).not.toBeNull()
  const bar = parts.find(p => p.origin === 'glyph 一')
  expect(bar).toBeDefined()
  // Keeps the learned height (~85) instead of aborting to shares() and doubling thickness.
  expect(bar.target[3] - bar.target[1]).toBeLessThan(110)
  // Wide-band 冂 widens up to CELL_STRETCH (2.2) instead of pinching to STRETCH (1.6).
  const men = parts.find(p => p.origin === 'glyph 冂')
  expect(men).toBeDefined()
  expect(men.target[2] - men.target[0]).toBeGreaterThan(600)
})

it('widens square-ish standalone glyphs in wide ⿱ bands up to CELL_STRETCH without stretching skinny strokes', async () => {
  const squareTop = character('𦬒', [[60, -80, 940, 840]])
  const thinStroke = character('丨', [[450, 0, 550, 800]])
  const bottom = character('𰀃', [[60, -60, 940, 780]])
  const src = await makeSource('⿳𦬒丨𰀃', { 𦬒: squareTop, 丨: thinStroke, 𰀃: bottom })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  c.predict = () => [[98, 436, 898, 842], [46, -79, 956, 459]]

  const parts = c.learned('⿱', ['𦬒', '𰀃'], null, true)
  const top = parts.find(p => p.origin === 'glyph 𦬒')
  expect(top).toBeDefined()
  // Predicted width is 800; CELL_STRETCH (2.2) preserves it instead of clamping to ~620 at STRETCH (1.6).
  expect(top.target[2] - top.target[0]).toBeGreaterThan(780)

  const thinParts = c.learned('⿱', ['丨', '𰀃'], null, true)
  const stroke = thinParts.find(p => p.origin === 'glyph 丨')
  expect(stroke).toBeDefined()
  // Narrow stroke (sw/sh = 0.125 < 0.65) remains capped at STRETCH (1.6), not widened to CELL_STRETCH.
  expect(stroke.target[2] - stroke.target[0]).toBeLessThan(120)
})

it('shrinks covering enclosure rooms in shares(), bounds fitInside, and caps vertical stretch on flat inner glyphs', async () => {
  // 3-sided frame 冂 with open bottom and wide interior void.
  const frame = character('𰀃', [
    [60, 720, 940, 780],
    [60, -60, 140, 620],
    [860, -60, 940, 620],
    [60, 540, 940, 620],
  ])
  // Flat, wide lid 亠 (aspect 3.1:1).
  const lid = character('亠', [[50, 370, 950, 660]])
  const src = await makeSource('⿵𰀃亠', { 𰀃: frame, 亠: lid })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  const region = [50, -80, 950, 460]
  const parts = c.shares('⿵', ['𰀃', '亠'], region)
  const inner = parts.find(p => p.origin === 'glyph 亠')
  expect(inner).toBeDefined()
  const sx = (inner.target[2] - inner.target[0]) / 900
  const sy = (inner.target[3] - inner.target[1]) / 290
  // Vertical scale stays near horizontal scale (capped at 1.15x) instead of stretching to 1.6x.
  expect(sy / sx).toBeLessThanOrEqual(1.2)
  // Stays comfortably inside the frame's legs with breathing room.
  expect(inner.target[0]).toBeGreaterThan(150)
  expect(inner.target[2]).toBeLessThan(850)
})

it('expands unseen root covering outer frames and undersized unseen inner boxes to the opening', async () => {
  const frame = character('𰀃', [
    [60, 720, 940, 780],
    [60, -60, 140, 620],
    [860, -60, 940, 620],
    [60, 540, 940, 620],
  ])
  const lid = character('亠', [[50, 370, 950, 660]])
  const src = await makeSource('⿵𰀃亠', { 𰀃: frame, 亠: lid }, { 𰀃: {}, 亠: {} })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  // Simulate an out-of-distribution prediction with no host/kin: squashed outer frame and microscopic inner box.
  c.predict = () => [[74, 43, 920, 754], [334, 367, 623, 456]]
  c.host = () => null
  c.kin = () => null
  c.enclosureForm = () => null

  const boxes = c.learnedBoxes('⿵', ['𰀃', '亠'], null)
  expect(boxes[0]).toEqual(c.face)

  const parts = c.learned('⿵', ['𰀃', '亠'], null, true)
  const inner = parts.find(p => p.origin === 'glyph 亠')
  expect(inner).toBeDefined()
  // Expanded from the microscopic 289x89 prediction to fill the shrunk opening proportionally.
  expect(inner.target[2] - inner.target[0]).toBeGreaterThan(450)
  expect(inner.target[3] - inner.target[1]).toBeGreaterThan(140)
})

it('seats ⿵冂⿱丶㇐ with a wall-to-wall middle crossbar and a centered dot in the upper compartment', async () => {
  const frame = character('冂', [
    [100, -80, 180, 770],
    [820, -80, 900, 770],
    [100, 690, 900, 770],
  ])
  const dot = character('丶', [[300, 220, 680, 600]])
  const bar = character('一', [[50, 350, 950, 430]])
  const src = await makeSource('⿵冂⿱丶㇐', { 冂: frame, 丶: dot, 一: bar })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  const region = [100, -80, 900, 770]
  const parts = c.shares('⿵', ['冂', ['⿱', '丶', '㇐']], region)
  const barPart = parts.find(p => p.origin === 'glyph ㇐')
  const dotPart = parts.find(p => p.origin === 'glyph 丶')
  expect(barPart).toBeDefined()
  expect(dotPart).toBeDefined()
  // Crossbar sits near the middle of 冂 and spans wall-to-wall into the inner legs.
  expect(barPart.target[0]).toBeLessThanOrEqual(210)
  expect(barPart.target[2]).toBeGreaterThanOrEqual(790)
  const barCy = (barPart.target[1] + barPart.target[3]) / 2
  expect(barCy).toBeGreaterThan(220)
  expect(barCy).toBeLessThan(400)
  // Dot sits centered in the upper compartment above the crossbar without giant vertical stretch.
  expect(dotPart.target[1]).toBeGreaterThan(barPart.target[3])
  expect(dotPart.target[3]).toBeLessThan(700)
  const dotH = dotPart.target[3] - dotPart.target[1]
  expect(dotH).toBeLessThan(220)
})

it('seats ⿵冂亠 across the middle of 冂 like 円 and expands squashed root 冂 frames', async () => {
  const frame = character('冂', [
    [100, -80, 180, 770],
    [820, -80, 900, 770],
    [100, 690, 900, 770],
  ])
  const lid = character('亠', [[50, 370, 950, 660]])
  const src = await makeSource('⿵冂亠', { 冂: frame, 亠: lid })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  c.predict = () => [[103, 36, 903, 710], [212, 269, 801, 516]]
  const boxes = c.learnedBoxes('⿵', ['冂', '亠'], null)
  expect(boxes[0]).toEqual(c.face)

  const parts = c.shares('⿵', ['冂', '亠'], [100, -80, 900, 770])
  const lidPart = parts.find(p => p.origin === 'glyph 亠')
  expect(lidPart).toBeDefined()
  expect(lidPart.target[0]).toBeLessThanOrEqual(210)
  expect(lidPart.target[2]).toBeGreaterThanOrEqual(790)
  expect(lidPart.target[1]).toBeGreaterThan(200)
})

it('draws 丄 under 冂 as 円 and 亠 as a dot over a bar', () => {
  const dotted = ['⿵', '冂', ['⿱', '丶', '㇐']]
  expect(jiongLid(['⿵', '冂', '丄'])).toBe('円')
  expect(jiongLid(['⿵', '𰀃', '丄'])).toEqual(['⿱', '一', '円'])
  expect(jiongLid(['⿵', '冂', '亠'])).toEqual(dotted)
  expect(jiongLid(['⿵', '𰀃', '亠'])).toEqual(['⿱', '一', dotted])
  expect(jiongLid(dotted)).toBeNull()
})

it('takes no 円 from a host that draws 月', () => {
  const frame = [[0, 0, 60, 900], [740, 0, 800, 900], [0, 840, 800, 900]]
  const glyph = boxes => ({ box: [0, 0, 800, 900], contours: boxes.map(([a, b, c, d]) => {
    const light = [a, b, c, b, c, d, a, d]
    return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light }
  }) })
  expect(drawsYen(glyph([...frame, [0, 420, 800, 460], [370, 420, 430, 900]]), [0, 0, 800, 900])).toBe(true)
  expect(drawsYen(glyph([...frame, [0, 560, 800, 600], [0, 320, 800, 360]]), [0, 0, 800, 900])).toBe(false)
})

it('reads a dotted foot beside its 円 twin', () => {
  const dotted = ['⿵', '冂', ['⿱', '丶', '㇐']], twin = ['⿱', '艹', ['⿱', '龶', '円']]
  expect(yenTwin(['⿱', '𦬒', ['⿵', '𰀃', '亠']])).toEqual({ twin, foot: dotted })
  expect(yenTwin(['⿱', '艹', ['⿱', '龶', ['⿵', '冂', '亠']]])).toEqual({ twin, foot: dotted })
  expect(yenTwin(['⿱', '𦬒', ['⿵', '𰀃', '丄']])).toEqual({ twin, foot: '円' })
  expect(yenTwin(twin)).toBeNull()
})

it('finds a foot written as 円 and leaves one written as 月', () => {
  const qing = ['⿱', '龶', '円']
  expect(yenCells(['⿱', '𥫗', qing])).toHaveLength(1)
  expect(yenCells(['⿰', '月', qing])[0][0]).toBe(0.4)
  expect(yenCells(['⿰', qing, '爭'])[0][2]).toBe(0.5)
  expect(yenCells(['⿱', '𥫗', ['⿱', '龶', '月']])).toEqual([])
  expect(yenCells('箐')).toEqual([])
  expect(yenCells(['⿻', ['⿱', '𥫗', qing], '木'])).toHaveLength(1)
  expect(yenCells(['〾', ['⿸', ['⿱', '𥫗', qing], '木']])).toHaveLength(1)
  expect(yenCells(['⿳', '艹', '龶', '円'])).toEqual([[0, 0, 1, 0.75]])
  expect(jiongLid(Object.assign(['⿵', '冂', '丄'], { note: '1' }))).toBeNull()
})

it('lets a part under ⿸ out over the open sides only', () => {
  expect(openedRoom([364, 15, 811, 622], [315, -51, 886, 655])).toEqual([364, -51, 886, 622])
})

it('divides 円 and 龶 between the operands that write them', () => {
  const glyph = boxes => {
    const contours = boxes.map(([a, b, c, d]) => {
      const light = [a, b, a, d, c, d, c, b]
      return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light }
    })
    return { box: [0, 0, 800, 900], contours }
  }
  const frame = [[0, 0, 60, 900], [740, 0, 800, 900], [0, 840, 800, 900]], inner = [[0, 420, 800, 460], [370, 420, 430, 860]]
  const written = splitYen(glyph([...frame, ...inner]), null, null)
  expect(written.map(part => part.length)).toEqual([3, 2])
  const [above, below] = splitLowestBar(glyph([[0, 0, 800, 60], [100, 300, 700, 360], [100, 600, 700, 660], [370, 0, 430, 900]]))
  const span = part => part.flatMap(c => [...c.light].filter((_, i) => i % 2))
  expect(Math.min(...span(above))).toBeGreaterThan(60)
  expect(Math.max(...span(below))).toBeLessThan(300)
})

it('draws 丄 and 亠 under 冂 alike whether or not the operands stay apart', async () => {
  const drawn = { 冂: character('冂', [[0, 0, 60, 800], [740, 0, 800, 800], [0, 740, 800, 800]]),
    円: character('円', [[0, 0, 60, 800], [740, 0, 800, 800], [0, 740, 800, 800], [0, 380, 800, 420], [370, 380, 430, 800]]),
    一: character('一', [[0, 380, 800, 420]]), 丶: character('丶', [[300, 300, 500, 500]]),
    亠: character('亠', [[0, 380, 800, 420], [370, 420, 430, 600]]), 丄: character('丄', [[0, 0, 800, 40], [370, 0, 430, 600]]) }
  for (const sequence of ['⿵冂丄', '⿵冂亠']) {
    const apart = await compose(await makeSource(sequence, drawn), sequence, { separate: true })
    expect([...new Set(apart.parts.map(p => p.leaf))]).toEqual([0, 1])
  }
  const stacked = await makeSource('⿱⿵冂亠⿵冂亠', drawn)
  expect(new Composer(stacked.store(), { separate: true }).sketch('⿱⿵冂亠⿵冂亠')).toHaveLength(4)
})

it('円 at the foot of a stack stands midway between its cut and its cell, and never past the cut', () => {
  expect(yenSpread([200, 0, 600, 400], [0, 10, 900, 500])).toEqual([150, 10, 750, 500])
  expect(yenSpread([200, 0, 600, 400], [300, 10, 500, 500])).toEqual([200, 10, 600, 500])
})

it('⿵冂亠 has 円 for its twin, and the strokes over a foot part into the operands written there', () => {
  expect(yenTwin(['⿵', '冂', ['⿱', '丶', '㇐']])).toEqual({ twin: '円', foot: ['⿵', '冂', ['⿱', '丶', '㇐']] })
  const box = (x0, y0, x1, y1) => ({ ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: [x0, y0, x0, y1, x1, y1, x1, y0], heavy: [x0, y0, x0, y1, x1, y1, x1, y0] })
  const head = [box(0, 850, 900, 900), box(200, 800, 250, 950)], body = [box(100, 700, 800, 740), box(0, 500, 900, 540), box(430, 500, 470, 780)]
  expect(splitStack([...head, ...body])).toEqual([[0, 1], [2, 3, 4]])
  expect(splitStack([...head, ...body, box(430, 700, 470, 900)])).toBeNull()
})

it('moves a part that grazes its frame clear within its seat', async () => {
  const src = await makeSource('⿲𠂇口田', {
    𠂇: character('𠂇', [[100, -100, 200, 700]]), 口: character('口', [[180, 0, 780, 400]]),
    田: character('田', [[0, -120, 1000, 880]]),
  })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  const face = [0, -120, 1000, 880], seat = [180, 0, 780, 400]
  const at = (char, box) => [c.place(c.glyph(char), box, 1, char)]
  const frame = at('𠂇', [100, -100, 200, 700]), inner = at('口', seat)
  expect(c.collide(frame, inner, face, 256)).toBeGreaterThan(0.005)
  expect(c.movedClear(frame, inner, seat, face, 80)).toBe(true)
  const [x0, y0, x1, y1] = inner[0].target
  expect(x0).toBeGreaterThan(200)
  expect(x1 - x0).toBeGreaterThan(500)
  expect(y1 - y0).toBeLessThan(401)
  expect(c.movedClear(at('田', face), at('口', seat), seat, face, 80)).toBe(false)
  // The free place on the far side of a wide frame is no seat of its own.
  const low = [180, 0, 480, 300]
  expect(c.movedClear(at('田', [0, -120, 520, 880]), at('口', low), low, face, 80)).toBe(false)
  const walls = [...at('田', [0, -120, 300, 880]), ...at('田', [700, -120, 1000, 880])]
  expect(c.movedClear(walls, at('口', seat), seat, face, 80)).toBe(false)
})
