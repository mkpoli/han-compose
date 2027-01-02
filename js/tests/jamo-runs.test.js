// A run of conjoining jamo no code point spells is set letter by letter where a syllable puts each.
import { pathRings, pointsBox } from '../src/geometry.js'
import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compose, createSource } from '../src/loader.js'
import { unicodeSource } from '../src/unicode.js'

import { files, shards } from './fixtures/small-export.js'
// Vowel outlines from the Sans, Serif, Fangsong and Regular exports c66fb03, bdfd736 and bb67056.
import vowels from './fixtures/jamo-vowels.json' with { type: 'json' }

const read = path => JSON.parse(gunzipSync(readFileSync(new URL(`../data/${path}`, import.meta.url))))
const source = fallback => unicodeSource({ fallback, load: async name => read(`unicode/outlines/${name.slice('unicode/'.length)}.json.gz`) })
// Real Fangsong exports supply Hangul jamo from their non-bundled Jujak Batang companion
// (bundled Sans Hangul is rejected in Fangsong per #1082).
const fangsongJamo = () => {
  const jamo = read('unicode/outlines/011.json.gz')
  const marks = read('unicode/outlines/030.json.gz')
  const raw = { ...jamo, '〮': marks['〮'], '〯': marks['〯'] }
  return Object.fromEntries(Object.entries(raw).map(([k, r]) => [k, { ...r, G: r?.G ? { ...r.G, v: 0 } : r?.G }]))
}
// Boxes are [x, y, width, height], y down in the drawing's 1000-unit box.
const right = part => part.box[0] + part.box[2]
const bottom = part => part.box[1] + part.box[3]

describe('a run of jamo', () => {
  it('draws every initial of a run, side by side at the initial\'s place', async () => {
    const drawn = await compose(source(), '\u1100\u1100\u1165')
    expect(drawn.origins).toEqual(['glyph \u1100', 'glyph \u1100', 'glyph \u1165'])
    const [first, second, medial] = drawn.parts
    expect(right(first)).toBeLessThanOrEqual(second.box[0] + 1)
    expect(right(second)).toBeLessThanOrEqual(medial.box[0] + 30)
    // One initial alone takes the place the two share.
    const single = await compose(source(), '\u1140\u1165')
    expect(single.origins).toEqual(['glyph \u1140', 'glyph \u1165'])
    expect(right(single.parts[0])).toBeGreaterThanOrEqual(right(first))
  })

  it('sets ᄋᆞ above 라 with clean separation, round ㅇ, and balanced ㅏ stem (#213)', async () => {
    for (const fontStyle of ['woodblock', 'pen-writing']) {
      const src = source()
      const { parts, d } = await compose(src, '⿱ᄋᆞ〯라〮', { fontStyle })
      const [ieung, dot, , initial, vowel] = parts
      // Circular ㅇ is not squashed into a wide pancake (width/height <= 1.25).
      expect(ieung.box[2] / ieung.box[3]).toBeLessThanOrEqual(1.25)
      // Upper araea dot sits strictly above lower 라 (zero vertical collision).
      expect(bottom(dot)).toBeLessThan(vowel.box[1])
      expect(bottom(dot)).toBeLessThan(initial.box[1])
      // Upright of ㅏ clears ㄹ and keeps a balanced stem-to-arm ratio.
      const [stem, arm] = pathRings(vowel.d).map(pointsBox)
      expect(stem[0]).toBeGreaterThan(right(initial) + 10)
      expect(stem[2] - stem[0]).toBeLessThan((arm[3] - arm[1]) * 1.5)
      expect((await compose(src, '⿱ᄋᆞ〯라〮', { fontStyle })).d).toBe(d)
    }
  })

  it('still draws a lone letter as itself', async () => {
    const drawn = await compose(source(), '\u1100')
    expect(drawn.origins).toEqual(['glyph \u1100'])
  })
})

it('leaves the dot vowel and horizontal bar clear of their neighbours in a column (#213)', async () => {
  const jamo = fangsongJamo()
  for (const fontStyle of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const records = fontStyle === 'fangsong' ? { ...jamo, ...(vowels[fontStyle] ?? {}) } : (vowels[fontStyle] ?? {})
    const data = { ...files, ...shards('g', Object.entries(records)) }
    const src = source(createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null))
    const drawn = await compose(src, '⿱ᄃᆞ륵〮', { fontStyle })
    expect(drawn.origins).toEqual(['glyph ᄃ', 'glyph ᆞ', 'glyph ᄅ', 'glyph ᅳ', 'glyph ᆨ', 'mark 〮'])
    const { parts } = drawn
    for (const i of [1, 3]) {
      const [x, y, width, height] = parts[i].box
      const prev = parts[i - 1].box
      expect(y - prev[1] - prev[3]).toBeGreaterThan(10)
      expect(parts[i + 1].box[1] - y - height).toBeGreaterThan(10)
      expect(x).toBeGreaterThan(right(parts[5]))
      if (i === 1) expect(width).toBeCloseTo(height, 0)
      if (i === 3) expect(height).toBeLessThan(95)
    }
    const decomposed = await compose(src, '⿱ᄃᆞ륵〮', { fontStyle })
    expect(decomposed.d).toBe(drawn.d)
  }
})

it('keeps the compound vowel ᆟ wider than the single dot in a column', async () => {
  const src = source()
  const compound = await compose(src, '⿱ᄃᆟ륵')
  const dot = await compose(src, '⿱ᄃᆞ륵')
  expect(compound.parts[1].box[2]).toBeGreaterThan(2 * dot.parts[1].box[2])
})

it('balances stacked consonant weights without fixing compound vowels', async () => {
  const { Composer } = await import('../src/compose.js')
  const data = { ...files, ...shards('g', Object.entries({ ...fangsongJamo(), ...(vowels.fangsong ?? {}) })) }
  const src = source(createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null))
  await compose(src, '⿱ᄃᆟ륵', { fontStyle: 'fangsong' })
  const c = new Composer(src.store(), { fontStyle: 'fangsong' })
  const parts = c.compose('⿱ᄃᆟ륵')
  expect(parts[0].fixed).toBe(true)         // ᄃ consonant balanced directly
  expect(parts[1].fixed).toBeFalsy()        // ᆟ compound vowel left unconstrained
  expect(parts[2].fixed).toBe(true)         // ᄅ consonant balanced directly
})

it('keeps below-vowel ㅜ bar weight balanced in stacked columns like ⿱구르', async () => {
  const { Composer } = await import('../src/compose.js')
  const src = source()
  await compose(src, '⿱구르')
  for (const fontStyle of ['sans', 'woodblock', 'pen-writing']) {
    const c = new Composer(src.store(), { fontStyle })
    const [, vowel] = c.compose('⿱구르')
    expect(vowel.weight[1]).toBeLessThanOrEqual(0.1)
  }
})
