import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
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
