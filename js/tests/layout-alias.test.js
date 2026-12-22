import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { onlyBundled } from '../src/local.js'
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

test('X-00103 (U+ECF9) and X-00021 (U+F101) borrow 癶 arch layout', () => {
  const composer = store([])
  for (const key of ['\uECF9', '&X-00103;', '{104}', '\uF101', '&X-00021;', '{21}']) {
    expect(composer.layoutAlias(key, 'T')).toBe('癶')
  }
  expect(store(['癶']).layoutAlias('\uECF9', 'T')).toBeNull()
})

test('compounds with 天 keep the export layout when native hosts are available', () => {
  expect(onlyBundled('⿱\uECF9天', false, false, 'sans', true)).toBe(false)
  expect(onlyBundled('⿱\uECF9天', false, false, 'sans', false)).toBe(true)
  expect(onlyBundled('天', false, false, 'sans', true)).toBe(true)
})
