import { expect, it } from 'bun:test'
import { bopomofoSource } from '../src/bopomofo.js'
import { onlyBundled } from '../src/local.js'

it('uses native Zhuyin before the paired brush face', async () => {
  const native = { G: { v: 1 } }, paired = { G: { v: 1, fixed: true } }
  const fallback = { ready: async () => {}, store: () => ({ rec: () => native }) }
  const source = bopomofoSource({ style: 'fangsong', fallback, load: async () => ({ fangsong: { 'ㄙ': paired } }) })
  await source.ready()
  expect(source.store().rec('ㄙ')).toBe(native)
  native.G.v = 0
  expect(source.store().rec('ㄙ')).toBe(paired)
  expect(onlyBundled('ㆸ', false, false, 'fangsong')).toBeFalse()
  expect(onlyBundled('ㄙ', false, false, 'fangsong')).toBeTrue()
})

it('draws the letters of the face over an export in every style', async () => {
  const native = { G: { v: 1 } }, shared = { G: { v: 1 } }, borrowed = { G: { v: 0, f: 1 } }
  const load = async () => ({ records: { 'ㄙ': shared }, fangsong: { 'ㄙ': borrowed }, woodblock: { 'ㄙ': borrowed } })
  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const over = rec => bopomofoSource({ style, load, fallback: { ready: async () => {}, store: () => ({ rec: () => rec }) } })
    const own = over(native), lacking = over(null)
    await Promise.all([own.ready(), lacking.ready()])
    expect(own.store().rec('ㄙ')).toBe(native)
    expect(lacking.store().rec('ㄙ')).toBe(['fangsong', 'woodblock'].includes(style) ? borrowed : shared)
    expect(onlyBundled('⿱ㄙㄨ', false, false, style, true)).toBeFalse()
  }
})
