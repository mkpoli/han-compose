import { expect, it } from 'bun:test'
import { bopomofoSource } from '../src/bopomofo.js'
import { onlyBundled } from '../src/local.js'

it('prefers primary export letters and replaces foreign glyphs only from the requested face', async () => {
  const native = { G: { v: 1 } }, foreign = { G: { v: 0, f: 1 } }
  const sets = ['records', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
  const data = Object.fromEntries(sets.map(key => [key, { 'ㄙ': { G: { v: 1 } } }]))
  for (const key of sets) {
    const style = key === 'records' ? 'sans' : key
    for (const result of [native, null, foreign, { G: { v: 1, f: 1 } }, { G: { v: 1, bundled: true } }, { G: { v: 1, k: 1 } }]) {
      const fallback = { ready: async () => {}, store: () => ({ rec: () => result }) }
      const source = bopomofoSource({ style, load: async () => data, fallback })
      await source.ready()
      expect(source.store().rec('ㄙ')).toBe(result === native ? native : data[key]['ㄙ'])
    }
    expect(onlyBundled('⿱ㄙㄨ', false, false, style, true)).toBeFalse()
    expect(onlyBundled('ㆸ', false, false, style)).toBeTrue()
  }
})
