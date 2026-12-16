import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { EM, pathMask, pathRings, pointsBox, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { files, records, shardOf, shards } from './fixtures/small-export.js'
// Outlines from Noto Sans and Serif CJK, Zhuque FangSong and Kureedo Full (SIL OFL),
// CNS11643 TW-Kai (OGDL 1.0) and Nôm Na Tống (MIT). See data/licences.
import donors from './fixtures/rou-overlay.json' with { type: 'json' }

const sequence = '⿻口禸'
function source(glyphs, fail = () => false) {
  const entries = { ...records, 日: records.口, ...glyphs }
  const data = { ...files, ...shards('g', Object.entries(entries)) }
  return createSource(async name => {
    if (fail(name)) throw new Error('unavailable ' + name)
    return data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer
  })
}

const extent = d => pointsBox(pathRings(d, 32).flat())

for (const [fontStyle, donor] of Object.entries(donors)) {
  test(`only the central stroke of 禸 crosses 口 in ${fontStyle}`, async () => {
    const src = source(donor)
    const cold = await sketch(src, sequence, { fontStyle })
    for (const layout of ['composed', 'cells']) {
      const options = { fontStyle, layout, separate: true }
      const result = await compose(src, sequence, options)
      expect(result.origins).toEqual(['口 from 禺', '禸 from 禺'])
      const [mouth, body] = result.parts
      const size = 384, upper = pathMask(mouth.d, size), lower = pathMask(body.d, size)
      const [x, y, w, h] = mouth.box
      const overlap = []
      for (let i = 0; i < upper.length; i++) {
        if (!upper[i] || !lower[i]) continue
        const u = ((i % size + 0.5) * EM / size - x) / w
        const v = ((Math.floor(i / size) + 0.5) * EM / size - y) / h
        overlap.push([u, v])
      }
      const [left, top, right, bottom] = pointsBox(overlap.flat())
      expect(overlap.length).toBeGreaterThan(0)
      expect(left).toBeGreaterThan(0.3)
      expect(right).toBeLessThan(0.7)
      expect(bottom).toBeGreaterThan(0.7)
      expect(overlap.every(([, v]) => v < 0.3 || v > 0.7)).toBe(true)
      expect(top).toBeLessThan(0.3)
      // Each white counter must stay open across the former middle bar of 日.
      const ink = pathMask(result.d, size)
      for (const u of [0.32, 0.68]) {
        const col = Math.floor((x + w * u) * size / EM)
        for (let row = Math.ceil((y + h * 0.35) * size / EM); row < (y + h * 0.65) * size / EM; row++)
          expect(ink[row * size + col]).toBe(0)
      }
      const reverse = await compose(src, '⿻禸口', options)
      expect(reverse.parts.map(p => p.d)).toEqual([body.d, mouth.d])
      if (layout === 'composed') {
        const plain = new Composer(src.store(), { fontStyle, separate: true, disableRules: ['rou-overlay'] })
        const before = extent(svgPath(plain.compose(sequence)))
        extent(result.d).forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(1))
        expect(cold.map(p => p.box)).toEqual(result.parts.map(p => p.box))
      }
    }
    expect(await sketch(src, sequence, { fontStyle })).toEqual(cold)
  })
}

test('a missing, excluded or different 禺 leaves the generic overlay intact', async () => {
  const { 口, 禸 } = donors.sans
  const original = await compose(source({ 口, 禸 }), sequence)
  expect((await compose(source({ 口, 禸, 禺: records.木 }), sequence)).d).toBe(original.d)
  const src = source(donors.sans)
  expect((await compose(src, sequence, { exclude: ['禺'] })).d).toBe(original.d)
  for (const text of ['⿻[xx,xx]口禸', '⿻口木', '⿻日禸']) {
    expect((await compose(src, text)).d).toBe((await compose(source({ 口, 禸 }), text)).d)
  }
})

test('an unavailable 禺 shard falls back for this drawing and retries on the next', async () => {
  let offline = true
  const src = source(donors.sans, name => offline && name === shardOf('g', '禺'))
  const { 口, 禸 } = donors.sans
  const plain = source({ 口, 禸 })
  expect(await sketch(src, sequence)).toEqual(await sketch(plain, sequence))
  expect((await compose(src, sequence)).d).toBe((await compose(plain, sequence)).d)
  await expect(compose(src, '⿰禺⿻口禸')).rejects.toThrow('unavailable')
  offline = false
  expect((await compose(src, sequence)).origins).toEqual(['口 from 禺', '禸 from 禺'])
})

test('a failed operand read still rejects the overlay', async () => {
  const src = source(donors.sans, name => name === shardOf('g', '口'))
  await expect(compose(src, sequence)).rejects.toThrow('unavailable')
})
