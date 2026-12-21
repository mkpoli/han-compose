import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { files, shards } from './fixtures/small-export.js'

const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
const glyph = (ch, i) => [ch, {
  k: ch, G: { v: 1, b: [100, 0, 300 + 7 * i, 800], p: [['MLLL', int16([400, 0, 1200 + 28 * i, 0, 1200 + 28 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
  ink: 2000 + i, nl: 1, o: 1,
}]

// As an export keeps them: 訁 under its sequence 言, so 言 names 訁, and 𧨏 under ⿰訁冝.
const fixture = () => {
  const extra = shards('g', [...'訁冝𧨏口唁'].map(glyph).concat([
    ['言', { k: '言', e: '訁', s: '⿳亠二口' }],
    ['⿰訁冝', { k: '⿰訁冝', e: '𧨏' }],
    ['⿰口言', { k: '⿰口言', e: '唁' }],
  ]))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('言 on the left as 訁', () => {
  it('draws ⿰言冝 as the glyph ⿰訁冝 names', async () => {
    const source = fixture()
    const yan = await compose(source, '⿰言冝'), form = await compose(source, '⿰訁冝')
    expect(form.origins).toEqual(['glyph 𧨏'])
    expect(yan.origins).toEqual(['glyph 𧨏'])
    expect(yan.d).toBe(form.d)
  })

  it('keeps a character spelled with 言 itself', async () => {
    expect((await compose(fixture(), '⿰口言')).origins).toEqual(['glyph 唁'])
  })
})
