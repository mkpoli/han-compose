import { describe, expect, it } from 'bun:test'
import { Composer, keyOf, parseTree } from '../src/compose.js'
import { emojiTransform } from '../src/drawing-svg.js'
import { emojiSlots } from '../src/emoji.js'
import { drawnBox, drawnContours, placed, runsBack } from '../src/geometry.js'
import { arity, parseDescription, turnAngle, writeDescription } from '../src/tree.js'
import { tokens } from '../src/tokens.js'
import { balanceUpright, turnInto, turnParts, turnedRoom, boxOf } from '../src/turned-parts.js'

const region = [0, 0, 100, 200]
const part = (points, target = [0, 0, 200, 100]) => {
  const light = Float64Array.from(points)
  return placed({ contours: [{ ops: [], light, heavy: light.map(v => v + 4) }], box: [0, 0, 200, 100] }, [0, 0, 200, 100], target, 0, 'glyph 足', [0.1, 0.3])
}

describe('the angle after ⿿', () => {
  it('reads 90 clockwise, a minus the other way, and no angle as a half turn', () => {
    expect(['', undefined, '90', '-90', '180', '±180', '270', '45', '±45', '45d', '360', '0'].map(turnAngle))
      .toEqual([180, 180, 90, 270, 180, 180, 270, 45, 45, 45, 0, 0])
  })
  it('is kept as written, and read by every reader', () => {
    for (const text of ['⿿[90]足', '⿰木⿿[-90]足', '⿱艹⿿[±45]屮', '⿿[45d]足', '⿿足']) expect(writeDescription(parseDescription(text))).toBe(text)
    expect(tokens('⿿[90]足').map(token => token.text)).toEqual(['⿿[90]', '足'])
    expect(parseTree('⿿[90]足', arity).note).toBe('90')
    expect(parseTree('⿿[±180]足', arity)).toEqual(['⿿', '足'])
  })
  it('refuses what is no angle', () => {
    for (const text of ['⿿[400]足', '⿿[x]足', '⿿[1:]足', '⿿[]足']) expect(() => parseTree(text, arity)).toThrow()
  })
  it('adds turns in a row up', () => {
    const composer = Object.create(Composer.prototype)
    const one = text => keyOf(composer.cancelTransforms(parseTree(text, arity)))
    expect(['⿿[90]⿿[90]足', '⿿⿿[180]足', '⿿[45]⿿[90]足', '⿿[90]⿿[-90]足', '⿿[0]足', '⿿[-90]足', '⿿[90]⿾⿿[90]足'].map(one))
      .toEqual(['⿿足', '足', '⿿[135]足', '足', '足', '⿿[270]足', '⿿[90]⿾⿿[90]足'])
  })
})

describe('turning placed parts', () => {
  it('composes a quarter turn on its side, so the turned part fills the region', () => {
    expect(turnedRoom(region, 90)).toEqual([-50, 50, 150, 150])
    expect(turnedRoom(region, 45)).toBe(region)
    expect(boxOf(turnInto(region, 90, []), turnedRoom(region, 90))).toEqual(region)
  })
  it('takes the top to the right at 90 and to the left at 270', () => {
    for (const [angle, x] of [[90, 100], [270, 0]]) {
      // The middle of the top edge, y up.
      const p = part([100, 100, 100, 100], turnedRoom(region, angle))
      p.weight = [0, 0]
      turnParts([p], region, angle)
      expect([...drawnContours(p)[0]].slice(0, 2)).toEqual([x, 100])
      expect(drawnBox(p)).toEqual(region)
    }
  })
  it('keeps the winding, and exchanges the weight along the axes', () => {
    const p = part([0, 0, 200, 0, 200, 100], turnedRoom(region, 90)), back = runsBack(p)
    turnParts([p], region, 90)
    expect(p.weight).toEqual([0.3, 0.1])
    expect(runsBack(p)).toBe(back)
  })
  it('keeps a slot its size and inside the region between the axes', () => {
    const ink = part([0, 0, 200, 0, 200, 100, 0, 100], [50, 50, 100, 150])
    const slot = { ...placed({ contours: [], box: [0, 50, 50, 150] }, [0, 50, 50, 150], [0, 50, 50, 150], 0, 'empty'), empty: 0 }
    turnParts([slot, ink], region, 45)
    const [x0, y0, x1, y1] = drawnBox(slot)
    expect((y1 - y0) / (x1 - x0)).toBeCloseTo(2, 6)
    expect((x0 + x1) / 2).toBeGreaterThan(0)
    expect((x0 + x1) / 2).toBeLessThan((drawnBox(ink)[0] + drawnBox(ink)[2]) / 2)
  })
  it('is fitted by what is seen', () => {
    const run = extra => { const p = part([0, 0, 200, 0, 200, 100, 0, 100], [0, 50, 100, 150]); turnParts([p, ...extra], region, 45); return drawnBox(p) }
    expect(run([{ ...part([0, 0, 200, 0, 200, 100], [0, 0, 100, 200]), operandOnly: true }])).toEqual(run([]))
  })
  it('weighs a part upright through a mirror and a second turn', () => {
    const p = part([0, 0, 200, 0, 200, 100, 0, 100], turnedRoom(region, 90))
    turnParts([p], region, 90)
    p.flips.push({ x: true, y: false, about: [50, 100] })
    turnParts([p], region, 45)
    const upright = p.part.contours[0].upright.light
    balanceUpright([p], ([view]) => { expect(view.part.contours[0].light).toBe(upright); view.weight = [0, 0] })
    // Still a rectangle twice as wide as high, whatever way it lies.
    expect((upright[2] - upright[0]) / (upright[5] - upright[3])).toBeCloseTo(2, 6)
  })
  it('fits any other angle inside the region', () => {
    const p = part([0, 0, 200, 0, 200, 100, 0, 100], [0, 50, 100, 150])
    p.weight = [0, 0]
    turnParts([p], region, 45)
    const [x0, y0, x1, y1] = drawnBox(p)
    expect(x1 - x0).toBeCloseTo(100, 6)
    expect((y0 + y1) / 2).toBeCloseTo(100, 6)
  })
})

it('turns an Emoji, the other way inside a mirror', () => {
  const [plain] = emojiSlots('⿿[90]👩').emoji, [mirrored] = emojiSlots('⿾⿿[90]👩').emoji
  expect([plain.flip, plain.turn]).toEqual([undefined, 90])
  expect([mirrored.flip, mirrored.turn]).toEqual([[true, false], 270])
  expect(emojiTransform({ box: [0, 0, 100, 200], turn: 90 })).toBe('rotate(90 50 100)')
})
