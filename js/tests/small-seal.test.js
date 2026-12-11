import { expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { hasSmallSealTemplate, smallSealSource, smallSealTemplatesSource } from '../src/small-seal.js'
import { sourceFor } from '../src/source.js'
import { onlyBundled } from '../src/local.js'
import { compose } from '../src/loader.js'

const outlines = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/small-seal/outlines.json.gz', import.meta.url))))
const chars = Object.keys(outlines.records)
const jade = String.fromCodePoint(0x3D06D)
const sequence = `⿰${jade}${jade}`

it('draws supported seal glyphs locally, including edited descriptions and empty slots', async () => {
  const source = smallSealSource({ load: async () => outlines })
  expect(outlines.font).toBe('Sealie 1.4.0 Regular')
  expect(outlines.license).toBe('OFL-1.1')
  expect(outlines.records[jade]?.G?.v).toBe(1)
  expect(chars.length).toBeGreaterThan(1000)
  expect(onlyBundled(sequence)).toBe(true)
  expect(onlyBundled(`⿰${jade}木`)).toBe(false)
  const exact = await compose(source, sequence)
  expect(exact.d.length).toBeGreaterThan(100)
  const edited = await compose(source, `⿱${jade}${jade}`)
  expect(edited.d.length).toBeGreaterThan(100)
  expect(edited.d).not.toBe(exact.d)
  const partial = await compose(source, `⿰${jade}⬚`)
  expect(partial.slots).toHaveLength(1)
  for (const char of chars.slice(0, 200)) expect(onlyBundled(char)).toBe(true)
  await expect(compose(source, `⿰${jade}${String.fromCodePoint(0x3FC3F)}`)).rejects.toThrow()
})

it('composes any Unicode 18.0 Small Seal character via Sealie Unicode fallback shards', async () => {
  const last = String.fromCodePoint(0x3FC3F)
  const seq = `⿰${jade}${last}`
  expect(onlyBundled(seq, false, true)).toBe(true)
  const source = sourceFor(seq, { bundled: true })
  const drawn = await compose(source, seq)
  expect(drawn.d.length).toBeGreaterThan(100)

  // Recursive Small Seal IDS for 福 (U+3D01E): ⿰𽀒⿱⿱𽀀𽍴𿤒
  const fuSeq = '⿰\u{3D012}⿱⿱\u{3D000}\u{3D374}\u{3F912}'
  expect(onlyBundled(fuSeq, false, true)).toBe(true)
  const fuDrawn = await compose(sourceFor(fuSeq, { bundled: true }), fuSeq)
  expect(fuDrawn.d.length).toBeGreaterThan(100)
  expect(fuDrawn.stroke).toEqual([40, 40])
  const topBar = fuDrawn.parts?.find(p => p.origin === 'glyph \u{3D000}')
  expect(Math.round(topBar?.box[3] ?? 0)).toBe(40)
})

it('composes Sealie reviewed positional Small Seal templates (&SEAL-...;) alongside Unicode Seal glyphs', async () => {
  const tplDoc = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/small-seal/templates.json.gz', import.meta.url))))
  const keys = Object.keys(tplDoc.records)
  expect(keys.length).toBeGreaterThanOrEqual(170)
  expect(tplDoc.license).toBe('OFL-1.1 AND MIT')
  const leftClothes = '&SEAL-300-3E7B5-left-whole-component-cluster-3;'
  expect(keys).toContain(leftClothes)
  expect(hasSmallSealTemplate(leftClothes)).toBe(true)
  expect(hasSmallSealTemplate(jade)).toBe(false)

  const tplOnly = await compose(smallSealTemplatesSource({ load: async () => tplDoc }), leftClothes)
  expect(tplOnly.d.length).toBeGreaterThan(100)

  // Every bundled template key parses cleanly and classifies as locally bundled; unknown keys do not.
  for (const key of keys) {
    expect(onlyBundled(key)).toBe(true)
  }
  expect(onlyBundled('&SEAL-nonexistent-template;')).toBe(false)

  // Longest bundled template key (>49 chars) composes end-to-end without `{ bundled: true }`.
  const longest = keys.reduce((a, b) => (b.length > a.length ? b : a))
  expect(longest.length).toBeGreaterThan(55)
  const mixedSeq = `⿰${longest}${jade}`
  expect(onlyBundled(mixedSeq)).toBe(true)
  const mixed = await compose(sourceFor(mixedSeq), mixedSeq)
  expect(mixed.d.length).toBeGreaterThan(200)
})
