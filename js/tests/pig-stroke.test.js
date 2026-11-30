import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { constants } from './fixtures/small-export.js'
import regularPig from './fixtures/regular-pig.json' with { type: 'json' }

test('regular (TW-Kai) cuts the middle left-falling stroke out of ㇯豕㇒', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null,
    rec: key => key === '豕' ? { G: regularPig } : null, hosts: () => [], places: () => [] }
  const drawn = new Composer(data, { fontStyle: 'regular' }).compose('㇯豕㇒')
  expect(drawn.map(part => part.origin)).toEqual(['glyph 豕 minus ㇒'])
  expect(drawn[0].part.contours).toHaveLength(1)
  const separated = new Composer(data, { fontStyle: 'regular', separate: true }).compose('㇯豕㇒')
  expect(separated.map(part => [part.origin, Boolean(part.cut)])).toEqual([
    ['glyph 豕 minus ㇒', false],
    ['stroke of 豕', true],
  ])
})
