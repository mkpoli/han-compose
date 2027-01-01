import { describe, expect, test } from 'vitest'
import { Composer } from '../src/compose.js'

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
})
