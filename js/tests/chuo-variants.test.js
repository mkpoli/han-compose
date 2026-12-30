import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'

it('enclosedRoomShare and keptRoom inherit 辶 room for ⻌, ⻍, and ⻎ under ⿺ (hosted and glyph-drawn)', () => {
  const share = [0.26, 0.14, 0.99, 1.03]
  const fake = Object.create(Composer.prototype)
  fake.rooms = { '⿺\t辶': share }
  const hosted = [{ origin: 'learned 遮', target: [40, -70, 960, 810] }]
  const box = [200, 100, 900, 800]
  const expected = fake.keptRoom('⿺', '辶', hosted, box)
  expect(expected).not.toBeNull()
  for (const ch of ['⻌', '⻍', '⻎']) {
    expect(fake.enclosedRoomShare('⿺', ch)).toEqual(share)
    expect(fake.keptRoom('⿺', ch, hosted, box)).toEqual(expected)
    expect(fake.keptRoom('⿺', ch, [{ origin: `glyph ${ch}`, target: [40, -70, 960, 810] }], box)).toEqual(expected)
    expect(fake.enclosedRoomShare('⿰', ch)).toBeUndefined()
    expect(fake.keptRoom('⿰', ch, hosted, box)).toBeNull()
  }
})
