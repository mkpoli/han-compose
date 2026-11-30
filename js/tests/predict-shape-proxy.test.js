import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { commands, makePart, placed } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'
import ghostDonors from './fixtures/ghost-outlines.json' with { type: 'json' }

it('predicts designed compound operands using their donor shape proxy when not excluded', async () => {
  const customGhost = {
    ...ghostDonors.sans,
    u: { R: [[260, -80, 960, 840], [10, 10, 10, 10], 50] },
  }
  const input = {
    ...files,
    ...shards('g', Object.entries({
      ...records,
      鬼: customGhost,
      云: records.木,
      田: records.口,
      儿: records.木,
      厶: records.口,
      器: { ...character('器', [[100, 0, 900, 800]]), u: { R: [[300, 0, 950, 820], [5, 5, 5, 5], 20] } },
      𢦏: { ...character('𢦏', [[100, 0, 900, 800]]), u: { R: [[280, 0, 950, 820], [5, 5, 5, 5], 20] } },
      哉: { ...character('哉', [[100, 0, 900, 800]]), u: { R: [[280, 0, 950, 820], [5, 5, 5, 5], 20] } },
    })),
  }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '⿰云⿱田⿺儿厶', { fontStyle: 'sans' })
  const c = new Composer(src.store(), { fontStyle: 'sans' })
  const ghostNode = c.parse('⿱田⿺儿厶', true)
  expect(c.shapeProxy(ghostNode)).toBe('鬼')
  expect(c.shapeProxy(c.parse('⿳吅犬𫩏', true))).toBe('器')
  expect(c.shapeProxy(c.parse('⿽弋十', true))).toBe('𢦏')
  expect(c.shapeProxy(c.parse('⿹⿽弋十口', true))).toBe('哉')

  const cExcluded = new Composer(src.store(), { fontStyle: 'sans', exclude: ['鬼'] })
  expect(cExcluded.shapeProxy(ghostNode)).toBeNull()

  // Sketch and compose agree for both R+07C5 spellings using the shape proxy.
  for (const style of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    expect(await sketch(src, '⿰云⿱田⿺儿厶', { fontStyle: style }))
      .toEqual(await sketch(src, '⿰云⿷⿱田儿厶', { fontStyle: style }))
  }
  expect(designedSources(['⿰', '木', ['⿽', '弋', '十']], 'fangsong')).toContain('𢦏')
})

it('opens a grazing overlap by Python default FACING_LEAST (12) instead of the 72-unit median when export omits FACING_LEAST', async () => {
  const input = { ...files, ...shards('g', Object.entries(records)) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await src.ready()
  const composer = new Composer(src.store(), { fontStyle: 'sans' })
  composer.C.FACING_LEAST = undefined
  const rect = (x0, y0, x1, y1) => ({
    ops: commands('MLLL'),
    light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    width: [60, 45],
  })
  // Left block ends at x=400 with a narrow spur reaching to x=504; right block starts at x=500.
  // Median gap is 100 (> 72), while the spur overlaps by 4 units (gaps.min = -4).
  const left = placed(makePart([rect(100, 0, 400, 800), rect(400, 50, 504, 90)]), [100, 0, 504, 800], [100, 0, 504, 800], 0, 'test')
  const right = placed(makePart([rect(500, 0, 860, 800)]), [500, 0, 860, 800], [500, 0, 860, 800], 0, 'test')
  composer.space(0, [[left], [right]])
  // Should open the 4-unit overlap to ~12 units (total shift ~16), not jump to 72 units!
  const newSpurGap = right.target[0] - left.target[2]
  expect(newSpurGap).toBeGreaterThanOrEqual(8)
  expect(newSpurGap).toBeLessThan(28)
})
