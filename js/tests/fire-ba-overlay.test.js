import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { constants, records } from './fixtures/small-export.js'

const box = (x0, y0, x1, y1) => [x0, y0, x1, y1]
const rect = (x0, y0, x1, y1) => {
  const pts = new Int16Array([x0 * 4, y0 * 4, x1 * 4, y0 * 4, x1 * 4, y1 * 4, x0 * 4, y1 * 4])
  const b64 = Buffer.from(pts.buffer).toString('base64')
  const zero = Buffer.alloc(pts.byteLength).toString('base64')
  return ['MLLL', b64, zero]
}

const fakeStore = (exclude = []) => {
  const custom = {
    人: { G: { b: box(40, -70, 960, 810), p: [rect(40, -70, 960, 810)], v: 1 }, ink: 40000 },
    丶: { G: { b: box(380, 320, 620, 560), p: [rect(380, 320, 620, 560)], v: 1 }, ink: 12000 },
    丷: { G: { b: box(160, 240, 840, 560), p: [rect(160, 240, 380, 560), rect(600, 240, 840, 560)], v: 1 }, ink: 20000 },
    火: { G: { b: box(50, -80, 950, 820), p: [rect(50, -80, 950, 820)], v: 1 }, ink: 45000 },
    癶: { G: { b: box(40, 350, 960, 840), p: [rect(40, 350, 960, 840)], v: 1 }, ink: 35000 },
  }
  const store = {
    manifest: { constants, spelled: [] },
    layout: null,
    missing: new Set(),
    rec: key => custom[key] ?? records[key] ?? null,
    hosts: () => [],
    places: () => [],
  }
  return new Composer(store, { exclude })
}

it('preloads 人, 丷, and 癶 for ⿻火丷 and ⿻丷火', () => {
  for (const tree of [['⿻', '火', '丷'], ['⿻', '丷', '火']]) {
    const needed = designedSources(tree, 'sans')
    expect(needed).toContain('人')
    expect(needed).toContain('丷')
    expect(needed).toContain('癶')
  }
})

it('maps ⿻火丷 and ⿻丷火 to 癶 via shapeProxy', () => {
  const composer = fakeStore()
  expect(composer.shapeProxy(['⿻', '火', '丷'])).toBe('癶')
  expect(composer.shapeProxy(['⿻', '丷', '火'])).toBe('癶')
  expect(fakeStore(['癶']).shapeProxy(['⿻', '火', '丷'])).toBeNull()
})

it('places four non-overlapping flanking dots around 人 for ⿻火丷 and preserves leaf separation', () => {
  const composer = fakeStore()
  composer.separate = true
  const region = [40, -80, 960, 840]
  const parts = composer.fireBaOverlay(['火', '丷'], region)
  expect(parts).not.toBeNull()
  expect(parts).toHaveLength(5)
  const dots = parts.filter(p => p.origin === 'overlay 丶' || p.origin === 'overlay 丷')
  expect(dots).toHaveLength(4)

  const left = dots.filter(p => (p.target[0] + p.target[2]) / 2 < 500).sort((a, b) => a.target[1] - b.target[1])
  const right = dots.filter(p => (p.target[0] + p.target[2]) / 2 > 500).sort((a, b) => a.target[1] - b.target[1])
  expect(left).toHaveLength(2)
  expect(right).toHaveLength(2)
  // Upper and lower dots on each side stay vertically separated.
  expect(left[0].target[3]).toBeLessThan(left[1].target[1])
  expect(right[0].target[3]).toBeLessThan(right[1].target[1])

  // Leaf indices map 火 -> 0 (人 + lower pair) and 丷 -> 1 (upper pair).
  expect(parts.filter(p => p.leaf === 0)).toHaveLength(3)
  expect(parts.filter(p => p.leaf === 1)).toHaveLength(2)

  // Regular nudges 人 right and pulls right-side dots inward to compensate for Regular 人's leftward apex.
  const regular = fakeStore()
  regular.fontStyle = 'regular'
  const regParts = regular.fireBaOverlay(['火', '丷'], region)
  const sansRen = parts.find(p => p.origin === 'overlay 人')
  const regRen = regParts.find(p => p.origin === 'overlay 人')
  expect(regRen.target[0]).toBeGreaterThan(sansRen.target[0])
  const sansRightX = Math.max(...parts.filter(p => p.origin === 'overlay 丷').map(p => p.target[2]))
  const regRightX = Math.max(...regParts.filter(p => p.origin === 'overlay 丷').map(p => p.target[2]))
  expect(regRightX).toBeLessThan(sansRightX)
})
