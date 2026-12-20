import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const glyph = (key, sequence) => [key, { k: key, ...(sequence ? { s: sequence } : {}), ...character(key, [[100, 0, 900, 800]]) }]
const sourceOf = entries => {
  const extra = shards('g', entries)
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('spelling aliases', () => {
  it('draws an atomic variant as the character it is written as', async () => {
    const source = sourceOf([
      glyph('雨'), glyph('辰'), glyph('曲'), glyph('農', '⿱曲辰'), glyph('𩅽', '⿱雨農'),
      ['⿱曲辰', { k: '⿱曲辰', e: '農' }],
      ['⿱雨農', { k: '⿱雨農', e: '𩅽' }],
    ])
    expect((await compose(source, '⿱雨⿱曲𮝾')).origins).toEqual(['glyph 𩅽'])
    await source.ready()
    const c = new Composer(source.store())
    expect(c.ink(c.parse('⿱雨⿱曲𮝾'))).toBe(c.ink('𩅽'))
    expect(c.outlines(c.parse('⿱雨⿱曲𮝾'))).toBe(c.outlines('𩅽'))
  })
  it('draws an attested description as its character', async () => {
    const source = sourceOf([glyph('爽')])
    expect((await compose(source, '⿱亠⿻人⿱从丛')).origins).toEqual(['glyph 爽'])
    await source.ready()
    const c = new Composer(source.store())
    expect(c.ink(c.parse('⿱亠⿻人⿱从丛'))).toBe(c.ink('爽'))
    expect(c.outlines(c.parse('⿱亠⿻人⿱从丛'))).toBe(c.outlines('爽'))
  })
  it('keeps a literal operand identity before folding atomic variants', async () => {
    const source = sourceOf([
      glyph('吕'), glyph('呂'), glyph('丨'), glyph('心'), glyph('串', '⿻吕丨'), glyph('患', '⿱串心'),
      ['⿻吕丨', { k: '⿻吕丨', e: '串' }],
      ['⿱串心', { k: '⿱串心', e: '患' }],
    ])
    expect((await compose(source, '⿱⿻吕丨心')).origins).toEqual(['glyph 患'])
  })
  it('skips joined glyph metrics when a description is spelled out', async () => {
    const source = sourceOf([
      glyph('雨'), glyph('辰'), glyph('曲'), glyph('𮝾'), glyph('農', '⿱曲辰'), glyph('𩅽', '⿱雨農'),
      ['⿱曲辰', { k: '⿱曲辰', e: '農' }],
      ['⿱雨農', { k: '⿱雨農', e: '𩅽' }],
    ])
    await source.ready()
    const c = new Composer(source.store(), { spelled: new Set(['⿱雨⿱曲𮝾']) })
    const node = c.parse('⿱雨⿱曲𮝾')
    expect(c.ink(node)).toBe(c.ink('雨') + c.ink(c.parse('⿱曲𮝾')))
    expect(c.outlines(node)).toBe(c.outlines('雨') + c.outlines(c.parse('⿱曲𮝾')))
  })
})
