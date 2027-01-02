import { describe, expect, test } from 'vitest'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shardOf, shards } from './fixtures/small-export.js'

describe('IVS surround split', () => {
  test('splits IVS and compatibility variants of 衣, 行, 林, 㗊, and 𨺅 in ⿴ surrounds', () => {
    const c = Object.create(Composer.prototype)
    c.requestedEnclosure = () => null
    expect(c.splitEnclosure(['⿴', '衣\u{E0101}', '𦥑'])).toEqual({
      tree: ['⿳', '亠', '𦥑', '𧘇'],
      innerIndex: 1,
    })
    expect(c.splitEnclosure(['⿴', '行\u{E0100}', '口'])).toEqual({
      tree: ['⿲', '彳', '口', '亍'],
      innerIndex: 1,
    })
    expect(c.splitEnclosure(['⿴', '林\u{E0100}', '夕'])).toEqual({
      tree: ['⿲', '木', '夕', '木'],
      innerIndex: 1,
    })
    expect(c.splitEnclosure(['⿴', '㗊\u{E0100}', '口'])).toEqual({
      tree: ['⿳', '吅', '口', '吅'],
      innerIndex: 1,
    })
    expect(c.splitEnclosure(['⿴', '𨺅\u{E0100}', '口'])).toEqual({
      tree: ['⿲', '𨸏', '口', ['⿾', '𨸏']],
      innerIndex: 1,
    })
    expect(c.splitEnclosure(['⿴', '\uFA08', '口'])).toEqual({
      tree: ['⿲', '彳', '口', '亍'],
      innerIndex: 1,
    })
  })

  test('baseSurround normalizes split IVS and compatibility outers for native glyph lookup', () => {
    const c = Object.create(Composer.prototype)
    c.requestedEnclosure = () => null
    c.splitBetween = () => null
    expect(c.baseSurround(['⿴', '衣\u{E0101}', '𦥑'])).toEqual(['⿴', '衣', '𦥑'])
    expect(c.baseSurround(['⿴', '\uFA08', '圭'])).toEqual(['⿴', '行', '圭'])
    // Plain outers and unsplit enclosures stay untouched.
    expect(c.baseSurround(['⿴', '衣', '𦥑'])).toBeNull()
    expect(c.baseSurround(['⿴', '囗\u{E0100}', '木'])).toBeNull()
    // Modified nodes (.note or GA-IDS .ga) never collapse to an unmodified base surround.
    const noted = ['⿴', '衣\u{E0101}', '𦥑']
    noted.note = '1'
    expect(c.baseSurround(noted)).toBeNull()
    const ga = ['⿴', '衣\u{E0101}', '𦥑']
    ga.ga = [{ kind: 'contact', code: 'c0' }]
    expect(c.baseSurround(ga)).toBeNull()
  })

  test('resolves native glyph for split IVS surround, respects exclude/separate/GA-IDS, and avoids unneeded preloads', async () => {
    const extras = shards('g', [
      ...['衣', '亠', '𧘇', '衷', '衣\u{E0101}', '囗\u{E0100}'].map(ch => [ch, character(ch, [[100, 0, 900, 800]])]),
      ['⿴衣口', { e: '衷' }],
    ])
    const makeSource = (blocked = null) => createSource(async name => {
      if (name === blocked) throw new Error(`unexpected shard read: ${name}`)
      const body = extras[name] ?? files[name]
      return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
    })

    const src = makeSource()
    const native = await compose(src, '⿴衣\u{E0101}口')
    expect(native.origins).toEqual(['glyph 衷'])

    const excluded = await compose(src, '⿴衣\u{E0101}口', { exclude: ['衷'] })
    expect(excluded.origins).toEqual(['glyph 亠', 'glyph 口', 'glyph 𧘇'])

    const separated = await compose(src, '⿴衣\u{E0101}口', { separate: true })
    expect(separated.origins).toEqual(['glyph 亠', 'glyph 口', 'glyph 𧘇'])

    const gaModified = await compose(src, '⿴[@c0]衣\u{E0101}口')
    expect(gaModified.origins).toEqual(['glyph 亠', 'glyph 口', 'glyph 𧘇'])

    // Unsplit enclosures and non-enclosure operators must not preload normalized base shards.
    const sideBySide = await compose(makeSource(shardOf('g', '⿰衣口')), '⿰衣\u{E0101}口')
    expect(sideBySide.origins).toEqual(['glyph 衣\u{E0101}', 'glyph 口'])

    const unsplit = await compose(makeSource(shardOf('g', '⿴囗木')), '⿴囗\u{E0100}木')
    expect(unsplit.origins).toEqual(['glyph 囗\u{E0100}', 'glyph 木'])
  }, 20000)
})
