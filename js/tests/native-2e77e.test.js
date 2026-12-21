import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const glyph = (key, boxes = [[100, 0, 900, 800]]) => [key, { k: key, ...character(key, boxes) }]
const sourceOf = entries => {
  const extra = shards('g', entries)
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('face-native 𮝾 synthesis', () => {
  it('synthesizes 𮝾 from 辰 and undistorted 丨 when 𮝾 is missing', async () => {
    const source = sourceOf([
      glyph('丨', [[470, 50, 530, 800]]),
      glyph('辰', [[100, 700, 900, 760], [200, 540, 800, 600], [200, 380, 850, 440]]),
    ])
    const res = await compose(source, '𮝾', { fontStyle: 'regular' })
    expect(res.origins).toEqual(['glyph 𮝾'])

    await source.ready()
    const c = new Composer(source.store(), { fontStyle: 'regular' })
    const native = c.native2e77e()
    expect(native).not.toBeNull()
    expect(c.ink('𮝾')).toBeGreaterThan(c.ink('辰'))
    expect(c.outlines('𮝾')).toBeGreaterThan(c.outlines('辰'))
  })

  it('keeps a native 𮝾 glyph untouched when the face already draws it', async () => {
    const source = sourceOf([glyph('𮝾')])
    const res = await compose(source, '𮝾', { fontStyle: 'sans' })
    expect(res.origins).toEqual(['glyph 𮝾'])
  })
})
