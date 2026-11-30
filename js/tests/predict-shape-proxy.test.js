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
  expect(new Composer(src.store(), { fontStyle: 'sans', exclude: ['田'] }).shapeProxy(ghostNode)).toBeNull()
  expect(new Composer(src.store(), { fontStyle: 'sans', exclude: ['十'] }).shapeProxy(c.parse('⿽弋十', true))).toBeNull()
  expect(new Composer(src.store(), { fontStyle: 'sans', exclude: ['口'] }).shapeProxy(c.parse('⿹⿽弋十口', true))).toBeNull()
  expect(new Composer(src.store(), { fontStyle: 'fangsong', exclude: ['戴'] }).shapeProxy(c.parse('⿽弋十', true))).toBeNull()

  // Sketch and compose agree for both R+07C5 spellings using the shape proxy.
  for (const style of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    expect(await sketch(src, '⿰云⿱田⿺儿厶', { fontStyle: style }))
      .toEqual(await sketch(src, '⿰云⿷⿱田儿厶', { fontStyle: style }))
  }
  expect(designedSources(['⿰', '木', ['⿽', '弋', '十']], 'fangsong')).toContain('𢦏')
})

it('uses Python default FACING_LEAST (12) in space() and clear() when export omits FACING_LEAST', async () => {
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
  // Grazing overlap (-4px) with wide median (100px): opens to ~12px instead of jumping to 72px.
  const left = placed(makePart([rect(100, 0, 400, 800), rect(400, 50, 504, 90)]), [100, 0, 504, 800], [100, 0, 504, 800], 0, 'test')
  const right = placed(makePart([rect(500, 0, 860, 800)]), [500, 0, 860, 800], [500, 0, 860, 800], 0, 'test')
  composer.space(0, [[left], [right]])
  const newSpurGap = right.target[0] - left.target[2]
  expect(newSpurGap).toBeGreaterThanOrEqual(8)
  expect(newSpurGap).toBeLessThan(28)

  // Narrow positive gap (4px < 12px) with wide median (100px): also opens to ~12px, matching Python.
  const leftNear = placed(makePart([rect(100, 0, 400, 800), rect(400, 50, 496, 90)]), [100, 0, 496, 800], [100, 0, 496, 800], 0, 'test')
  const rightNear = placed(makePart([rect(500, 0, 860, 800)]), [500, 0, 860, 800], [500, 0, 860, 800], 0, 'test')
  composer.space(0, [[leftNear], [rightNear]])
  expect(rightNear.target[0] - leftNear.target[2]).toBeGreaterThanOrEqual(8)

  // clear() also applies the default 12-unit floor when weighting closes the gap below 12.
  const c2 = new Composer(src.store(), { fontStyle: 'sans' })
  c2.C.FACING_LEAST = undefined
  const wLeft = placed(makePart([rect(100, 0, 400, 800), rect(400, 50, 496, 90)]), [100, 0, 496, 800], [100, 0, 496, 800], 0, 'test', [0.5, 0])
  const wRight = placed(makePart([rect(500, 0, 860, 800)]), [500, 0, 860, 800], [500, 0, 860, 800], 0, 'test')
  c2.spaced.push([0, [wLeft], [wRight]])
  c2.clear([wLeft, wRight])
  expect(wRight.target[0] - wLeft.target[2]).toBeGreaterThanOrEqual(8)
})
