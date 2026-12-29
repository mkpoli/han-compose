import { expect, it } from 'bun:test'
import { Composer, parseTree } from '../src/compose.js'
import { arity } from '../src/tree.js'

const REGION = [100, 0, 900, 1000]
const arms = (/** @type {string} */ text, excluded = '') => {
  const composer = Object.assign(Object.create(Composer.prototype), {
    excluded: (/** @type {string} */ ch) => ch === excluded, glyph: () => ({}), flatten: (/** @type {any[][]} */ rows) => rows.flat(),
    node: (/** @type {string} */ ch, /** @type {number[]} */ target) => [{ ch, target }],
  })
  return composer.crossedArms(/** @type {any[]} */ (parseTree(text, arity)).slice(1), REGION)
}

it('gives each arm of the cross in 𦮙 a bracket of its own', () => {
  const parts = arms('⿻屮⿱⿻⿰コ匚一冂'), at = Object.fromEntries(parts.map((/** @type {any} */ p) => [p.ch, p.target]))
  expect(parts.map((/** @type {any} */ p) => p.ch).join('')).toBe('凵丨コ匚一冂')
  expect([at['丨'][1], at['丨'][3], at['一'][0], at['一'][2]]).toEqual([0, 1000, 100, 900])
  // Up, down, left and right of the middle, none reaching into its neighbour's corner.
  expect(at['凵'][1]).toBeGreaterThan(at['コ'][3])
  expect(at['冂'][3]).toBeLessThan(at['匚'][1])
  expect(at['コ'][2]).toBeLessThan(at['凵'][0])
  expect(at['匚'][0]).toBeGreaterThan(at['冂'][2])
})
it('leaves other crossings, and a missing part, to the general overlay', () => {
  expect(arms('⿻屮冂')).toBe(null)
  expect(arms('⿻屮⿱⿰コ匚冂')).toBe(null)
  expect(arms('⿻屮⿱⿻⿰コ匚一冂', '屮')).toBe(null)
})
