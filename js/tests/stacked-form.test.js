import { expect, it } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { compose, createSource } from '../src/loader.js'
import { files } from './fixtures/small-export.js'

const source = async () => {
  const source = createSource(async name => {
    const file = files[name]
    return file === undefined ? null : new Blob([file]).arrayBuffer()
  })
  // This small fixture supplies 木 as the stand-in for unrelated leaf outlines.
  await compose(source, '木')
  const store = source.store
  source.store = () => {
    const data = store(), rec = data.rec
    return { ...data, rec: key => rec([...'人八王丷龷由田冂山'].includes(key) ? '木' : key) }
  }
  return source
}

for (const fontStyle of ['sans', 'serif']) {
  it(`${fontStyle} draws a pair of a flat stack from its prepared form`, async () => {
    const src = await source()
    for (const [flat, nested] of [['⿳八⿻王丷人', '⿱⿱八⿻王丷人'], ['⿳人八⿻王丷', '⿱人⿱八⿻王丷']]) {
      const drawn = await compose(src, flat, { fontStyle })
      expect(drawn.d).toBe((await compose(src, nested, { fontStyle })).d)
      expect(drawn.parts.some(p => String(p.origin).endsWith(': ⿱八⿻王丷'))).toBe(true)
    }
  })
}

const GOLD_IDS = '⿳龷由⿳八⿻王丷⿱田⿵冂山'

for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
  it(`${fontStyle} draws 黄金萬兩 whole from its editorial form`, async () => {
    const src = await source()
    for (const separate of [false, true]) {
      const { parts, d } = await compose(src, GOLD_IDS, { fontStyle, separate })
      expect(parts).toHaveLength(4)
      expect(parts.every(p => String(p.origin).startsWith('UHK-HUANG-JIN-WAN-LIANG editorial'))).toBe(true)
      expect(d).not.toMatch(/NaN|Infinity/)
    }
    // The lower 禺 (田+冂+center stem) carries ~40% of height (taller than 金),
    // and 山 sits cleanly inside 冂 with its top capped at 冂's crossbar.
    const [head, gold, lower, shan] = componentParts(GOLD_IDS, undefined, fontStyle).map(p => p.target)
    expect(head[3] - head[1]).toBeGreaterThanOrEqual(240)
    expect(gold[3] - gold[1]).toBeLessThanOrEqual(300)
    expect(lower[3] - lower[1]).toBeGreaterThan(gold[3] - gold[1])
    expect(shan[0]).toBeGreaterThan(lower[0])
    expect(shan[2]).toBeLessThan(lower[2])
    expect(shan[1]).toBeGreaterThan(lower[1])
    expect(shan[3]).toBeLessThan(lower[3] - 150)
  })
}

it('draws distinct 黄金萬兩 editorial forms across all five faces', async () => {
  const src = await source()
  const paths = new Set()
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    paths.add((await compose(src, GOLD_IDS, { fontStyle })).d)
  }
  expect(paths.size).toBe(5)
})
