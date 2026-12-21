import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { constants } from './fixtures/small-export.js'

const store = exclude => new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [] }, { exclude })
const withUsage = composer => {
  composer.rec = key => key === '𤣩' ? { u: { L: [[34, 38, 361, 766], [0, 0, 0, 0], 468] } } : null
  return composer
}

test('𤣩 is laid out as 王 where the layout has no box for it', () => {
  const composer = withUsage(store([]))
  expect(composer.layoutAlias('𤣩', 'B')).toBe('王')
  expect(composer.layoutAlias('𤣩', 'L')).toBeNull()
  expect(composer.layoutAlias('王', 'B')).toBeNull()
})

test('an excluded 王 lends 𤣩 no layout', () => {
  expect(withUsage(store(['王'])).layoutAlias('𤣩', 'B')).toBeNull()
})
