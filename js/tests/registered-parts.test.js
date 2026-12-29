import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const XUE = '穴\u{E0101}', BI = '鼻\u{E0101}', HE = '曷\u{E0103}'

/** An export of plain boxes for `chars`, and of outlines of another face for `bundled`. */
function sourceFor(chars, bundled = []) {
  const box = [[120, 40, 700, 740]]
  const entries = [...[...chars].map(ch => [ch, character(ch, box)]),
    ...bundled.map(key => { const record = character(key, box); return [key, { ...record, G: { ...record.G, v: 0, bundled: true } }] })]
  const source = { ...files, ...shards('g', entries) }
  return createSource(async name => source[name] ? Uint8Array.from(Buffer.from(source[name])).buffer : null)
}
const origins = async (source, sequence, fontStyle) =>
  (await compose(source, sequence, { fontStyle })).parts.map(p => p.origin.split(' ').at(-1))

it('draws a registered form no outline of the face shows from its description, alone and as a part', async () => {
  for (const fontStyle of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
    expect(await origins(sourceFor('宀八'), XUE, fontStyle)).toEqual(['宀', '八'])
    expect(await origins(sourceFor('宀八工'), `⿱${XUE}工`, fontStyle)).toEqual(['宀', '八', '工'])
  }
})

it('passes over the serif outline that stands in for the form in another style', async () => {
  const source = sourceFor('自畀木', [BI])
  expect(await origins(source, BI, 'sans')).toEqual(['自', '畀'])
  expect(await origins(source, `⿰木${BI}`, 'sans')).toEqual(['木', '自', '畀'])
  expect(await origins(source, BI, 'serif')).toEqual([BI])
})

it('keeps the outline the face itself has of the form', async () => {
  const box = [[120, 40, 700, 740]], source = { ...files, ...shards('g', [[BI, character(BI, box)], ...[...'自畀'].map(ch => [ch, character(ch, box)])]) }
  const own = createSource(async name => source[name] ? Uint8Array.from(Buffer.from(source[name])).buffer : null)
  expect(await origins(own, BI, 'sans')).toEqual([BI])
})

it('names the form where a part of its description is missing too', async () => {
  await expect(compose(sourceFor('日'), HE, { fontStyle: 'fangsong' })).rejects.toThrow()
})

it('takes the serif outline where the description cannot be drawn whole', async () => {
  const source = sourceFor('自木', [BI])
  expect(await origins(source, BI, 'sans')).toEqual([BI])
  expect(await origins(source, `⿰木${BI}`, 'sans')).toEqual(['木', BI])
  const cells = await compose(source, `⿰木${BI}`, { fontStyle: 'sans', layout: 'cells' })
  expect(cells.parts.map(p => p.origin)).toEqual(['cells 木', `cells ${BI}`])
})

it('excludes a part of a description by its whole key', async () => {
  const SUI = '㒸\u{E0100}', BA = '八\u{E0100}'
  const drawing = await compose(sourceFor(['豕', '八', BA]), SUI, { fontStyle: 'fangsong', exclude: ['八'] })
  expect(drawing.parts).toHaveLength(2)
  await expect(compose(sourceFor('宀八'), XUE, { fontStyle: 'fangsong', exclude: ['八'] })).rejects.toThrow()
})

it('takes the serif outline over a description holding a placeholder', async () => {
  const box = [[120, 40, 700, 740]], bundled = character(BI, box)
  const entries = [...[...'自木'].map(ch => [ch, character(ch, box)]), ['畀', { s: '⿰木\u{E000}' }],
    [BI, { ...bundled, G: { ...bundled.G, v: 0, bundled: true } }]]
  const source = { ...files, ...shards('g', entries) }
  const made = createSource(async name => source[name] ? Uint8Array.from(Buffer.from(source[name])).buffer : null)
  expect(await origins(made, BI, 'sans')).toEqual([BI])
  expect((await compose(made, BI, { fontStyle: 'sans', layout: 'cells' })).parts.map(p => p.origin)).toEqual([`cells ${BI}`])
})

it('reports the form as missing from the face in both layouts', async () => {
  const SUI = '㒸\u{E0100}', BA = '八\u{E0100}'
  for (const layout of ['composed', 'cells']) {
    const drawn = await compose(sourceFor('自畀', [BI]), BI, { fontStyle: 'sans', layout })
    expect(drawn.missing).toEqual([BI])
    const nested = await compose(sourceFor('丿乁豕'), SUI, { fontStyle: 'sans', layout })
    expect([...nested.missing].sort()).toEqual([SUI, BA].sort())
  }
})
