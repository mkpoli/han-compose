import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { THREE, bentPart, bentSeat, bentStroke, bentStrokeParts, bentThreeParts } from '../src/bent-stroke.js'
import { drawnBox } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }
import fixture from './fixtures/bent-strokes.json' with { type: 'json' }

const WAVE = '#(-◟-◞◜◝-◟-◞◜◝)'
const composer = { C: constants, stem0: constants.stem, fontStyle: 'sans', excluded: () => false }

test('reads the family by its bends and leaves every other chain alone', () => {
  for (const [text, bent] of Object.entries(fixture.family)) expect([text, bentStroke(text)]).toEqual([text, bent])
})

test('draws the outlines Python draws', () => {
  for (const { chain, style, fall, ops, light, heavy } of fixture.outlines) {
    const { contours } = bentPart(bentStroke(chain), style, fixture.box, fixture.width, fall ?? undefined)
    expect(contours.flatMap(c => c.ops.map(op => op[0])).join('')).toBe(ops)
    contours.flatMap(c => [...c.light]).forEach((v, i) => expect(v).toBeCloseTo(light[i], 1))
    contours.flatMap(c => [...c.heavy]).forEach((v, i) => expect(v).toBeCloseTo(heavy[i], 1))
  }
})

test('keeps the recorded 3 of 𭥟 in its narrow cell', () => {
  expect(bentThreeParts(composer, THREE, [0, 0, 300, 900])).toBeNull()
  expect(bentThreeParts(composer, THREE, [0, 0, 500, 900])).toHaveLength(1)
  expect(bentStrokeParts({ ...composer, excluded: () => true }, WAVE, [0, 0, 900, 300])).toBeNull()
})

test('draws nothing with a stroke that is excluded', () => {
  for (const key of ['#(PDPD)', '#(丿丶丿丶)']) {
    expect(bentStrokeParts(composer, key, [0, 0, 900, 900])).toHaveLength(1)
    expect(bentStrokeParts({ ...composer, excluded: char => char === '丿' }, key, [0, 0, 900, 900])).toBeNull()
  }
  expect(bentStrokeParts({ ...composer, excluded: char => char === '㇒' }, '#(㇒㇔㇒㇔)', [0, 0, 900, 900])).toBeNull()
})

test('seats a dot inside the upper bowl of the 3', () => {
  const region = [0, 0, 700, 800], [three] = bentStrokeParts(composer, THREE, region), box = drawnBox(three), seat = bentSeat(region)
  expect(seat[0]).toBeGreaterThan(box[0])
  expect(seat[2]).toBeLessThan((box[0] + box[2]) / 2)
  expect(seat[1]).toBeGreaterThan((box[1] + box[3]) / 2)
})

test('brings the last fall of the wave down on the right end of the bar under it', () => {
  const bar = { ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: Float64Array.of(150, 600, 850, 600, 850, 660, 150, 660), heavy: Float64Array.of(150, 600, 850, 600, 850, 660, 150, 660), width: null }
  const part = { contours: [bar, { ...bar, light: Float64Array.of(460, 0, 540, 0, 540, 600, 460, 600), heavy: Float64Array.of(460, 0, 540, 0, 540, 600, 460, 600) }], box: [150, 0, 850, 660] }
  const lower = { part, source: part.box, target: part.box, weight: [0, 0], native: 1, origin: 'glyph 丁' }
  const groups = [bentStrokeParts(composer, WAVE, [100, 660, 900, 900]), [lower]]
  Composer.prototype.fitUnderWave.call(composer, groups, WAVE)
  const wave = drawnBox(groups[0][0]), base = drawnBox(lower)
  expect(Math.abs(wave[0] - base[0])).toBeLessThan(constants.stem[0][0])
  expect(Math.abs(wave[2] - base[2])).toBeLessThan(constants.stem[0][0])
  expect(wave[1]).toBeLessThanOrEqual(base[3])
  expect(wave[3]).toBeGreaterThan(base[3])

  const turned = { ...lower, target: part.box, flips: [{ x: true, y: true, about: [500, 330] }] }
  Composer.prototype.fitUnderWave.call(composer, [bentStrokeParts(composer, WAVE, [100, 660, 900, 900]), [turned]], WAVE)
  expect(turned.target[3]).not.toBe(part.box[3])
  expect(drawnBox(turned)[1]).toBeCloseTo(part.box[1], 6)
})

test('spans two parts side by side without a fall onto either', () => {
  const box = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), width: null })
  const part = { contours: [box(100, 0, 440, 660), box(500, 600, 900, 660), box(660, 0, 740, 600)], box: [100, 0, 900, 660] }
  const lower = { part, source: part.box, target: part.box, weight: [0, 0], native: 1, origin: 'glyph 福' }
  const groups = [bentStrokeParts(composer, WAVE, [100, 660, 900, 900]), [lower]]
  Composer.prototype.fitUnderWave.call(composer, groups, WAVE)
  const wave = drawnBox(groups[0][0]), base = drawnBox(lower)
  expect(wave[1]).toBeGreaterThan(base[3])
  expect(wave[2] - wave[0]).toBeGreaterThan(0.9 * (base[2] - base[0]))
})

test('stands clear of a bar with a dot over it, and of a box beside another part', () => {
  const box = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), width: null })
  const under = (...contours) => {
    const part = { contours, box: [150, 0, 850, 720] }, lower = { part, source: part.box, target: part.box, weight: [0, 0], native: 1, origin: 'glyph 康' }
    const groups = [bentStrokeParts(composer, WAVE, [100, 720, 900, 900]), [lower]]
    Composer.prototype.fitUnderWave.call(composer, groups, WAVE)
    return (drawnBox(groups[0][0])[1] - drawnBox(lower)[3]) / constants.stem[0][0]
  }
  expect(under(box(150, 600, 850, 660), box(460, 0, 540, 600))).toBeLessThan(0.1)
  expect(under(box(150, 600, 850, 660), box(460, 0, 540, 600), box(470, 660, 530, 720))).toBeGreaterThan(0.6)
  expect(under(box(150, 540, 850, 600), box(460, 0, 540, 540), box(750, 650, 780, 720))).toBeGreaterThan(0.6)
  expect(under(box(150, 540, 850, 600), box(460, 0, 540, 540), box(780, 600, 830, 660))).toBeLessThan(0.1)
  expect(under(box(150, 660, 480, 720), box(150, 300, 220, 660), box(480, 660, 850, 720), box(640, 0, 700, 720))).toBeGreaterThan(0.6)
})

test('the wave winds with the bar in every face', async () => {
  const { windingOf, WINDING } = await import('../src/geometry.js')
  for (const face of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const part = bentPart(bentStroke(WAVE), face, [100, 650, 900, 900], [66, 120], [845, 580])
    const direction = windingOf(part.contours.map(c => c.light))
    expect(part.reverse ? -direction : direction).toBe(WINDING)
  }
})

test('the bends stay behind the landing on a short left bar', () => {
  const part = bentPart(bentStroke(WAVE), 'sans', [100, 650, 804, 900], [67, 135], [456, 580])
  expect(part.box[2]).toBeLessThan(510)
})

const FOOT = '#(-◟-◞◜◝-◟-◞)'

test('round lying waves use the width of 一 and leave three quarters of a stack above them', () => {
  const region = [50, 0, 950, 900], face = { ...composer, stem0: [[86, 130], [32, 52]] }
  const box = [50, 390, 950, 900], points = Float64Array.of(50, 390, 950, 390, 950, 900, 50, 900)
  const part = { box, contours: [{ ops: [['M', 1, false], ...Array(3).fill(['L', 1, false])], light: points, heavy: points }] }
  const upper = { part, source: box, target: box, weight: [0, 0], origin: 'glyph 劜' }
  for (const text of [FOOT, WAVE, '#(◜◝-◟-◞)']) {
    const groups = [[{ ...upper }], bentStrokeParts(face, text, [50, 0, 950, 390])]
    Composer.prototype.fitUnderCover.call({ ...face, fitAboveWave: Composer.prototype.fitAboveWave },
      '⿱', [['⿰', '力', '乚'], text], groups, region)
    const [x0, y0, x1, y1] = drawnBox(groups[1][0])
    expect(Math.abs((y1 - y0) / (x1 - x0) - 1 / 6)).toBeLessThan(0.02)
    const top = drawnBox(groups[0][0])
    expect(top[1]).toBeGreaterThan(y1)
    expect(top[3] - top[1]).toBeGreaterThan(0.75 * 900)
    const own = bentPart(bentStroke(text), 'sans', [81.5, 0, 918.5, 139.5], face.stem0[1])
    expect(groups[1][0].part.contours).toEqual(own.contours)
  }
})

test('a sharp zigzag keeps its swing and the upright pen', () => {
  const region = [0, 0, 900, 900], bent = bentStroke('#(DTDT)')
  const [zig] = bentStrokeParts(composer, '#(DTDT)', region)
  const expected = bentPart(bent, 'sans', [0, 299.25, 900, 600.75], composer.stem0[0])
  expect(zig.part.contours).toEqual(expected.contours)
})

test('two waves stay low after the ordinary chain measurement', () => {
  const mock = { ...composer, fitAboveWave: Composer.prototype.fitAboveWave }
  const region = [50, 0, 950, 900]
  const groups = [bentStrokeParts(mock, WAVE, [50, 450, 950, 900]), bentStrokeParts(mock, FOOT, [50, 0, 950, 450])]
  Composer.prototype.fitUnderCover.call(mock, '⿱', [WAVE, FOOT], groups, region)
  const parts = groups.flat()
  Composer.prototype.keepBentExtent.call(mock, '⿱' + WAVE + FOOT, parts, ['⿱', WAVE, FOOT])
  const [top, bottom] = parts.map(p => drawnBox(p))
  for (const [x, y, right, high] of [top, bottom]) expect((high - y) / (right - x)).toBeCloseTo(1 / 6, 1)
  expect(top[1]).toBeGreaterThan(bottom[3])
  expect(top[1] - bottom[3]).toBeLessThan(100)
})
