import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

const cut = (h, outlines) => ({ h, op: '⿱', k: Array.from({ length: outlines }, (_, i) => i), b: [0, 0, 100, 100], ok: [] })
const hosts = (fontStyle, part, place, list) => new Composer({
  manifest: { constants, spelled: [], style: fontStyle }, layout: null, rec: () => null, places: () => [],
  hosts: (key, at) => key === part && at === place ? list : [],
}, { fontStyle }).hostsOf(part, place).map(h => h.h).join('')

describe('host cuts that leave a dot to the neighbouring part', () => {
  it('takes 雨 with all four dots in Woodblock and Fangsong', () => {
    expect(hosts('woodblock', '雨', 'T', [cut('靄', 4), cut('靂', 5), cut('霾', 4), cut('露', 5)])).toBe('靂露')
    expect(hosts('fangsong', '雨', 'T', [cut('雪', 4), cut('霏', 3), cut('雲', 5)])).toBe('雲')
  })
  it('takes 魚 with all four dots in Wen Kai, and 鰱, whose dot is restored', () => {
    expect(hosts('pen-writing', '魚', 'L', [cut('魞', 9), cut('鰱', 9), cut('魦', 10)])).toBe('鰱魦')
  })
  it('keeps what there is where no cut is whole, and other styles and places as they are', () => {
    expect(hosts('woodblock', '雨', 'T', [cut('靄', 4), cut('霾', 4)])).toBe('靄霾')
    expect(hosts('sans', '雨', 'T', [cut('靄', 4), cut('靂', 5)])).toBe('靄靂')
    expect(hosts('woodblock', '雨', 'B', [cut('靄', 4), cut('靂', 5)])).toBe('靄靂')
  })
})
