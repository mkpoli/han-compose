import { describe, expect, test } from 'bun:test'
import { NOTO_VARIANT_SEQUENCES, notoVariantSequence } from '../src/noto-variants.js'
import { compose, createSource, unicodeSource } from '../src/index.js'
import { character, files, shards } from './fixtures/small-export.js'

describe('Noto IVS variant decompositions', () => {
  test('maps audited selector leaves only for Noto Sans and Noto Serif', () => {
    expect(Object.keys(NOTO_VARIANT_SEQUENCES)).toHaveLength(25)
    expect(notoVariantSequence('兼\u{E0105}', 'sans')).toBe('⿱丷秉')
    expect(notoVariantSequence('卻\u{E0102}', 'serif')).toBe('⿰谷卩')
    expect(notoVariantSequence('邦\u{E0104}', 'sans')).toBe('邦')
    expect(notoVariantSequence('呈\u{E0104}', 'serif')).toBe('呈')
    for (const style of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
      expect(notoVariantSequence('兼\u{E0105}', style)).toBeNull()
    }
  })

  test('composes 卻󠄂 from native Noto components instead of Jigmo outlines', async () => {
    const data = {
      ...files,
      ...shards('g', Object.entries({
        '谷': character('谷', [[100, 0, 500, 800]]),
        '卩': character('卩', [[550, 0, 900, 800]]),
        '卻': character('卻', [[100, 0, 900, 800]]),
      })),
    }
    const base = createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
    const src = unicodeSource({ fallback: base, variation: true })
    const res = await compose(src, '卻\u{E0102}', { fontStyle: 'sans' })
    expect(res.parts.length).toBe(2)
    expect(res.parts.every(p => !p.origin.includes('卻\u{E0102}'))).toBe(true)
  })
})
