import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { drawnBox, partOf, placed } from '../src/geometry.js'
import { character, constants } from './fixtures/small-export.js'

const part = (boxes, origin) => {
  const drawn = partOf(character('', boxes).G)
  return placed(drawn, drawn.box, drawn.box.slice(), 1, origin)
}
/** The white left between a floor whose top is at 100 and a box that starts at `low`, after settling. */
const settled = (low, origin = 'swept glyph 人') => {
  const inner = part([[500, low, 900, 800]], 'learned 扣')
  const pair = [[part([[0, 0, 1000, 100], [0, 0, 100, 1000]], origin)], [inner]]
  Composer.prototype.settleSweeps.call({ C: constants, stroke: [40, 40], sweeps: [pair] })
  return { white: drawnBox(inner)[1] - 100, box: inner.target }
}

it('a part that nearly touches a swept foot stands clear of it, inside the box it had', () => {
  const { white, box } = settled(105)
  expect(white).toBeGreaterThanOrEqual(32)
  expect(box[2]).toBeLessThanOrEqual(910)
  expect(box[3]).toBeLessThanOrEqual(810)
  expect(box[3] - box[1]).toBeGreaterThan(600)
})

it('a small part on the foot is made as small as it must be', () => {
  const inner = part([[500, 95, 580, 180]], 'learned 扣')
  const pair = [[part([[0, 0, 1000, 100], [0, 0, 100, 1000]], 'swept glyph 人')], [inner]]
  Composer.prototype.settleSweeps.call({ C: constants, stroke: [40, 40], sweeps: [pair] })
  expect(drawnBox(inner)[1]).toBeGreaterThanOrEqual(132)
})

it('a part that stands clear is left where it is', () => {
  expect(settled(150).box).toEqual([500, 150, 900, 800])
})

it('a frame that is no swept foot asks for the clearance of a stroke only', () => {
  expect(settled(125, 'host 起').box).toEqual([500, 125, 900, 800])
  expect(settled(125, null).box).toEqual([500, 125, 900, 800])
  expect(settled(125).white).toBeGreaterThanOrEqual(32)
})

it('a pair whose held part was never drawn is passed over', () => {
  const pair = [[part([[0, 0, 1000, 100]], 'swept glyph 人')]]
  expect(() => Composer.prototype.settleSweeps.call({ C: constants, stroke: [40, 40], sweeps: [pair] })).not.toThrow()
})
