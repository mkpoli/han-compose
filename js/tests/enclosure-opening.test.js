import { describe, expect, it } from 'bun:test'
import { insetOpening, shrunk } from '../src/geometry.js'

describe('insetOpening', () => {
  const box = [100, 100, 900, 900]

  it('matches shrunk() when all four sides are closed (⿴)', () => {
    expect(insetOpening(box, 'LRTB', 0.85)).toEqual(shrunk(box, 0.85))
  })

  it('leaves open sides flush on partial enclosures', () => {
    // ⿵ (LRT): bottom stays at 100
    expect(insetOpening(box, 'LRT', 0.85)).toEqual([160, 100, 840, 840])
    // ⿶ (LRB): top stays at 900
    expect(insetOpening(box, 'LRB', 0.85)).toEqual([160, 160, 840, 900])
    // ⿷ (LTB): right stays at 900
    expect(insetOpening(box, 'LTB', 0.85)).toEqual([160, 160, 900, 840])
    // ⿸ (LT): bottom and right stay flush
    expect(insetOpening(box, 'LT', 0.85)).toEqual([160, 100, 900, 840])
    // ⿹ (RT): left and bottom stay flush
    expect(insetOpening(box, 'RT', 0.85)).toEqual([100, 100, 840, 840])
    // ⿺ (LB): right and top stay flush
    expect(insetOpening(box, 'LB', 0.85)).toEqual([160, 160, 900, 900])
  })
})
