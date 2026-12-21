import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, constants, files, records, shards } from './fixtures/small-export.js'

const composer = new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [] })
composer.bySequence = key => key === '⿱冖儿' ? '㓁' : key === '⿱⿱士冖亚' ? '壸' : null

test('a cover holds the part below it, whatever stands above the cover', () => {
  expect(composer.coverHolds(['⿱', ['⿱', '士', '冖'], '亞'])).toEqual(['⿱', '士', ['⿱', '冖', '亞']])
  expect(composer.coverHolds(['⿰', ['⿱', ['⿱', '士', '冖'], '王'], '殳'])).toEqual(['⿰', ['⿱', '士', ['⿱', '冖', '王']], '殳'])
  expect(composer.coverHolds(['⿱', ['⿱', '丶', '宀'], '子'])).toEqual(['⿱', '丶', ['⿱', '宀', '子']])
})

test('a compound crown, a cover that spells a character with the part below, and other stacks stay as written', () => {
  const crown = ['⿱', ['⿱', ['⿴', '𦥑', '同'], '冖'], '火']
  expect(composer.coverHolds(crown)).toEqual(crown)
  const mai = ['⿱', ['⿱', '士', '冖'], '儿']
  expect(composer.coverHolds(mai)).toEqual(mai)
  const rain = ['⿱', ['⿱', '一', '雨'], '口']
  expect(composer.coverHolds(rain)).toEqual(rain)
  expect(composer.coverHolds(['⿳', '士', '冖', '亚'])).toEqual(['⿳', '士', '冖', '亚'])
})

test('a crown with a layout of its own keeps it', () => {
  const krm = ['⿱', ['⿱', '⺊', '冖'], '人']
  expect(composer.coverHolds(krm)).toEqual(krm)
  const crown = ['⿱', ['⿱', '士', '冖'], '一']
  expect(composer.coverHolds(crown)).toEqual(crown)
})

test('a stack that is a character draws as that character unless it is excluded', () => {
  const hu = ['⿱', ['⿱', '士', '冖'], '亚']
  expect(composer.coverHolds(hu)).toEqual(hu)
  const without = new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [] }, { exclude: ['壸'] })
  without.bySequence = composer.bySequence
  expect(without.coverHolds(hu)).toEqual(['⿱', '士', ['⿱', '冖', '亚']])
  const noted = Object.assign(['⿱', ['⿱', '士', '冖'], '亞'], { note: 'x' })
  expect(composer.coverHolds(noted)).toEqual(noted)
  expect(composer.coverHolds(noted).note).toBe('x')
})

test('a description that names a character still draws its glyph after coverHolds regroups the stack', async () => {
  const sequence = '⿰⿱⿱士冖𤣩殳'
  const record = { ...character('㲄', [[100, 0, 900, 800]]), s: sequence }
  const input = { ...files, ...shards('g', Object.entries({ ...records, 㲄: record, [sequence]: { e: '㲄' } })) }
  const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  const drawn = await compose(source, sequence, { fontStyle: 'sans' })
  expect(drawn.origins).toEqual(['glyph 㲄'])
})
