import { expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { partInk, pathRings, pointsBox } from '../src/geometry.js'
import { files, shards } from './fixtures/small-export.js'
// Kureedo Full stroke and net outlines, SIL OFL, export bb67056.
import pen from './fixtures/pen-2a700.json' with { type: 'json' }

const source = () => {
  const data = { ...files, ...shards('g', Object.entries(pen)) }
  return createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
}

it('draws 𪜀 below 罒 with a bar crossing both uprights in Pen (#200)', async () => {
  const src = source(), fontStyle = 'pen-writing'
  const preview = await sketch(src, '⿱罒𪜀', { fontStyle })
  const drawn = await compose(src, '⿱罒𪜀', { fontStyle, separate: true })
  expect(drawn.parts).toHaveLength(2)
  expect(preview.map(p => p.index)).toEqual([0, 1])
  const [left, right, bend, bar] = pathRings(drawn.parts[1].d).map(pointsBox)
  expect(bar[0]).toBeLessThan(left[0])
  expect(bar[2]).toBeGreaterThan(right[2])
  for (const stem of [left, right]) {
    expect(bar[1]).toBeGreaterThan(stem[1])
    expect(bar[3]).toBeLessThan(stem[3])
  }
  expect(bar[1]).toBeGreaterThan(bend[3])
  expect(bend[0]).toBeLessThan(right[2])
  expect(bend[2]).toBeGreaterThan(right[2])
  expect((await compose(src, '𪜀', { fontStyle })).d).toBeTruthy()
  const composer = new Composer(src.store(), { fontStyle })
  expect(composer.outlines('𪜀')).toBe(4)
  expect(composer.ink('𪜀')).toBe(partInk(composer.glyph('𪜀')))
  const excluded = new Composer(src.store(), { fontStyle, exclude: ['㇇'] })
  expect(excluded.glyph('𪜀')).toBeNull()
})
