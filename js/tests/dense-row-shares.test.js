import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'

const DENSE = ['⿳', ['⿲', '糹', '言', '糹'], ['⿲', '長', '馬', '長'], '心']
/** Usual widths by side, in a face 1000 wide. @type {Record<string, number>} */
const USUAL = { '0月': 320, '1戈': 480, '1見': 600 }
const self = {
  face: [0, 0, 1000, 1000],
  layoutKey: (/** @type {string} */ _, /** @type {number} */ side, /** @type {any} */ kid) => `${side}${kid}`,
  slot: (/** @type {string} */ op, /** @type {number} */ side) => op + side,
  rec: (/** @type {string} */ key) => USUAL[key] ? { u: { [`⿰${key[0]}`]: [[0, 0, USUAL[key], 1000]] } } : null,
}
const shares = (/** @type {any[]} */ ...kids) => Composer.prototype.sideShares.call(self, kids)

describe('a row of single parts and a dense one', () => {
  it('gives 月 less than its usual width and the dense part the rest', () => {
    const [moon, dense] = shares('月', DENSE)
    expect(moon).toBeCloseTo(0.272)
    expect(moon + dense).toBeCloseTo(1)
  })
  it('gives no single part more than an equal share', () => {
    expect(shares(DENSE, '見')).toEqual([0.5, 0.5])
    expect(shares('龍', DENSE)).toEqual([0.5, 0.5])
  })
  it('leaves the dense part half of three columns', () => {
    const [moon, dense, halberd] = shares('月', DENSE, '戈')
    expect(dense).toBeCloseTo(0.5)
    expect(moon).toBeLessThan(halberd)
    const [left, middle] = shares('月', '月', DENSE)
    expect(middle).toBeCloseTo(left)
  })
  it('leaves other rows alone', () => {
    expect(shares('月', ['⿱', '口', '心'])).toBeNull()
    expect(shares(DENSE, DENSE)).toBeNull()
    expect(shares(['⿱', '口', '心'], DENSE)).toBeNull()
  })
})
