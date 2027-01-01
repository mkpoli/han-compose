import { expect, it } from 'bun:test'
import { Composer, parseTree } from '../src/compose.js'
import { arity } from '../src/tree.js'

const REGION = [100, 0, 900, 1000]
const arms = (/** @type {string} */ text, excluded = '', missing = '') => {
  const composer = Object.assign(Object.create(Composer.prototype), {
    excluded: (/** @type {string} */ ch) => ch === excluded, glyph: (/** @type {string} */ ch) => ch === missing ? null : {}, flatten: (/** @type {any[][]} */ rows) => rows.flat(),
    node: (/** @type {string} */ ch, /** @type {number[]} */ target) => [{ ch, target }],
  })
  return composer.crossedArms(/** @type {any[]} */ (parseTree(text, arity)).slice(1), REGION)
}

it('gives each arm of the cross in 𦮙 a bracket of its own', () => {
  const parts = arms('⿻屮⿱⿻⿰コ匚一冂'), at = Object.fromEntries(parts.map((/** @type {any} */ p) => [p.ch, p.target]))
  expect(parts.map((/** @type {any} */ p) => p.ch).join('')).toBe('凵丨コ匚一冂')
  expect([at['丨'][1], at['丨'][3], at['一'][0], at['一'][2]]).toEqual([0, 1000, 100, 900])
  // The cup and the stem are one leaf of the description, 屮.
  expect(parts.map((/** @type {any} */ p) => Boolean(p.sameLeaf))).toEqual([false, true, false, false, false, false])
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
  for (const ch of '丨一凵冂コ匚') expect(arms('⿻屮⿱⿻⿰コ匚一冂', '', ch)).toBe(null)
})
it('gives every leaf the seat it is drawn in before it is drawn', () => {
  const kids = /** @type {any[]} */ (parseTree('⿻屮⿱⿻⿰コ匚一冂', arity)).slice(1)
  const composer = Object.assign(Object.create(Composer.prototype), { excluded: () => false, glyph: () => ({}) })
  const [cup, stem, ...rest] = /** @type {number[][]} */ (composer.crossedArmBoxes(kids, REGION))
  const drawn = arms('⿻屮⿱⿻⿰コ匚一冂').map((/** @type {any} */ p) => p.target)
  expect(drawn).toEqual([cup, stem, ...rest])
  for (const ch of '丨一凵冂コ匚') {
    const missing = Object.assign(Object.create(Composer.prototype), { excluded: () => false, glyph: (/** @type {string} */ k) => k === ch ? null : {} })
    expect(missing.crossedArmBoxes(kids, REGION)).toBe(null)
  }
})
