import { expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { fill, pathRings } from '../src/geometry.js'
import { files, records, shards } from './fixtures/small-export.js'
// Noto Sans CJK, Noto Serif CJK, Zhuque FangSong, and Kureedo (SIL OFL), TW-Kai (CNS11643, OGDL 1.0), Nôm Na Tống (MIT).
import donors from './fixtures/ghost-outlines.json' with { type: 'json' }

const id = '⿷⿱田儿厶'
const mask = d => fill(pathRings(d, 16), 256, [0, -120, 1000, 880])

for (const [fontStyle, donor] of Object.entries(donors)) {
  it(`removes only the upper stroke of the native ${fontStyle} 鬼`, async () => {
    const input = { ...files, ...shards('g', Object.entries({ 鬼: donor, 田: records.口, 儿: records.木, 厶: records.口 })) }
    const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const cold = await sketch(src, id, { fontStyle })
    const native = mask((await compose(src, '鬼', { fontStyle })).d)
    for (const layout of ['cells', 'composed']) {
      const result = await compose(src, id, { fontStyle, layout, separate: true })
      expect(result.parts.map(p => p.origin)).toEqual(['田 from 鬼', '儿 from 鬼', '厶 from 鬼'])
      const revised = mask(result.d)
      expect(revised.some((v, i) => v > native[i])).toBe(false)
      expect(revised.some((v, i) => v < native[i])).toBe(true)
      expect(revised.subarray(85 * 256)).toEqual(native.subarray(85 * 256))
    }
    expect(await sketch(src, id, { fontStyle })).toEqual(cold)
    expect((await compose(src, id, { fontStyle, exclude: ['鬼'] })).origins).not.toContain('田 from 鬼')
  })
}


for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing', 'woodblock']) {
  it(`renders both R+07C5 groupings alike in ${fontStyle}`, async () => {
    const input = { ...files, ...shards('g', Object.entries({
      ...(donors[fontStyle] ? { 鬼: donors[fontStyle] } : {}),
      云: records.木, 田: records.口, 儿: records.木, 厶: records.口,
    })) }
    const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const written = '⿰云⿱田⿺儿厶', equivalent = '⿰云' + id
    for (const layout of ['cells', 'composed']) {
      for (const separate of [false, true]) {
        const options = { fontStyle, layout, separate }
        expect((await compose(src, written, options)).parts).toEqual((await compose(src, equivalent, options)).parts)
      }
    }
    expect(await sketch(src, written, { fontStyle })).toEqual(await sketch(src, equivalent, { fontStyle }))
  })
}

it('fills the nested region with the headless ink box rather than leaving top-stroke air', async () => {
  for (const [fontStyle, donor] of Object.entries(donors)) {
    const input = { ...files, ...shards('g', Object.entries({ 鬼: donor, 云: records.木, 田: records.口, 儿: records.木, 厶: records.口 })) }
    const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const composed = await compose(src, '⿰云⿱田⿺儿厶', { fontStyle })
    const ghostBoxes = composed.parts.slice(1).map(p => p.box)
    const top = Math.min(...ghostBoxes.map(b => b[1]))
    const bottom = Math.max(...ghostBoxes.map(b => b[1] + b[3]))
    expect(bottom - top).toBeGreaterThan(750)
  }
})

it('uses native 鬼 legs and tail for UCV 441 鬼 head and dot variants', async () => {
  const input = { ...files, ...shards('g', Object.entries({
    鬼: donors.sans, 田: records.口, 由: records.口, 𦥓: records.口, 儿: records.木, 厶: records.口, 丶: records.口,
  })) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  for (const seq of ['⿱田⿺儿丶', '⿱由⿺儿厶', '⿱𦥓⿺儿厶']) {
    const result = await compose(src, seq, { fontStyle: 'sans', separate: true })
    expect(result.parts.map(p => p.origin)).toContain('儿 from 鬼')
    if (seq.endsWith('厶')) expect(result.parts.map(p => p.origin)).toContain('厶 from 鬼')
    else expect(result.parts.map(p => p.origin)).not.toContain('厶 from 鬼')
  }
})
