import { expect, test } from 'bun:test'
import { Composer, setInto } from '../src/compose.js'

const EM = [0, 0, 1000, 1000]
const own = { box: EM, opening: [700, 100, 950, 400] }, cut = { box: EM, opening: [450, 150, 1000, 1000] }
const asks = (record, glyph = own, more = {}) => Composer.prototype.opensInCuts.call({
  face: EM, partial: false, excluded: () => false, forced: () => false, glyph: () => glyph,
  host: () => record && { record, piece: cut }, room: (op, [frame]) => frame.part.opening, ...more }, '⿺', ['是', '扌'])

test('a frame that only a cut leaves open is taken from the cut', () => {
  expect(asks({ op: '⿺' })).toBe(true)
  expect(asks({ op: '⿺' }, { box: EM, opening: null })).toBe(true)
  expect(asks({ op: '⿺' }, own, { partial: true })).toBe(true)
})

test('a frame open by itself, or without a cut of its kind, stays as it is', () => {
  expect(asks({ op: '⿺' }, { box: EM, opening: [400, 150, 1000, 1000] })).toBe(false)
  expect(asks({ op: '⿰' })).toBe(false)
  expect(asks(null)).toBe(false)
  expect(asks({ op: '⿺' }, own, { forced: () => true })).toBe(false)
  expect(Composer.prototype.opensInCuts.call({}, '⿸', ['广', '木'])).toBe(false)
})

test('a mirrored part stays in its place when the pair is set into a smaller cell', () => {
  const frame = { target: [0, 0, 1000, 1000] }, held = { target: [500, 200, 900, 800], flips: [{ x: true, y: false, about: [700, 500] }] }
  const [, set] = setInto([frame, held], [600, 0, 1000, 400])
  expect(set.target).toEqual([800, 80, 960, 320])
  expect(set.flips).toEqual([{ x: true, y: false, about: [880, 200] }])
})
