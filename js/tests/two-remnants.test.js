// ⿻ of what ㇯ leaves of two characters: the foot of 丈 in the place 小 had in 东 (L2/26-014, no. 6).
import { describe, expect, it, test } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { commands, makePart } from '../src/geometry.js'
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'
import { groupedStrokes } from '../src/subtract.js'

const box = (/** @type {number[]} */ ...[x0, y0, x1, y1]) => {
  const points = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return { ops: commands('MLLL'), light: points, heavy: points }
}
/** @param {string} style @param {string} sequence */
async function drawn(style, sequence) {
  const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
  await source.ready()
  const { parts } = await compose(source, sequence, { fontStyle: style })
  return parts.map(({ origin, d }) => {
    const ys = [...d.matchAll(/-?[\d.]+[ ,](-?[\d.]+)/g)].map(match => Number(match[1]))
    return { origin, top: Math.min(...ys), foot: Math.max(...ys) }
  })
}

test('a part drawn apart in a glyph is found as a group, one stroke of it missing', () => {
  // A stem between two short ones, and the same half as tall under a bar, its stem drawn with the bar.
  const part = makePart([box(480, 0, 540, 800), box(100, 100, 160, 400), box(860, 100, 920, 400)])
  const whole = makePart([box(100, 600, 920, 660), box(860, 50, 920, 200), box(100, 50, 160, 200), box(480, 0, 540, 400)])
  expect(groupedStrokes(whole, part)).toEqual({ at: [3, 2, 1], missing: null, room: null })
  const joined = makePart([box(100, 600, 920, 660), box(860, 50, 920, 200), box(100, 50, 160, 200)])
  const found = groupedStrokes(joined, part)
  expect(found?.at).toEqual([2, 1])
  expect(found?.missing).toBe(0)
  expect(found?.room?.map(Math.round)).toEqual([480, 0, 540, 400])
  expect(groupedStrokes(makePart([box(100, 600, 920, 660), box(100, 50, 160, 200)]), part)).toBeNull()
})

test('a counter is no stroke of a group', () => {
  const hole = (/** @type {number[]} */ ...at) => { const { ops, light } = box(...at), back = Float64Array.from([light[0], light[1], light[6], light[7], light[4], light[5], light[2], light[3]]); return { ops, light: back, heavy: back } }
  const part = makePart([box(100, 100, 160, 400), box(860, 100, 920, 400)])
  const whole = makePart([box(0, 0, 1000, 500), hole(100, 100, 160, 400), hole(860, 100, 920, 400)])
  expect(groupedStrokes(whole, part)).toBeNull()
  // An outline of no size encloses nothing and is enclosed by none.
  const plain = makePart([box(0, 600, 1000, 660), box(100, 100, 160, 400), box(860, 100, 920, 400), box(0, 0, 0, 0)])
  expect(groupedStrokes(plain, part)?.at).toEqual([1, 2])
})

test('one remnant by itself is not looked for by likeness', async () => {
  for (const sequence of ['⿱㇯釆木目', '㇯釆木'])
    expect((await drawn('sans', sequence)).map(part => part.origin)).not.toContain('glyph 釆')
})

describe('what is left of two characters, drawn across each other', () => {
  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'])
    it(`sets the foot of 丈 where 东 had its 小 in ${style}`, async () => {
      const [whole] = await drawn(style, '东')
      const height = whole.foot - whole.top
      for (const [sequence, foot, head] of /** @type {[string, number, number][]} */ ([['⿻㇯丈一㇯东小', 0, 1], ['⿻[:]㇯丈一㇯东小', 0, 1], ['⿻㇯东小㇯丈一', 1, 0]])) {
        const parts = await drawn(style, sequence)
        expect(parts.map(part => part.origin).sort()).toEqual(['glyph 丈', 'glyph 东'])
        expect(Math.abs(parts[head].top - whole.top)).toBeLessThan(height * 0.02)
        expect(parts[head].foot).toBeLessThan(whole.top + height * 0.7)
        // The long stroke starts between the two bars and the foot ends where the character does.
        expect(parts[foot].top).toBeGreaterThan(whole.top + height * 0.2)
        expect(parts[foot].top).toBeLessThan(parts[head].foot)
        expect(Math.abs(parts[foot].foot - whole.foot)).toBeLessThan(height * 0.05)
      }
    })
})
