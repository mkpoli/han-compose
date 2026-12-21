import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, fromUrl } from '../src/loader.js'
import { files, shards } from './fixtures/small-export.js'

const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
const rectContour = (x0, y0, x1, y1) => [
  'MLLL',
  int16([x0 * 4, y0 * 4, x1 * 4, y0 * 4, x1 * 4, y1 * 4, x0 * 4, y1 * 4]),
  int16(Array(8).fill(0)),
]

const syntheticFixture = () => {
  // 尸-like frame: closed top box y∈[520,820] x∈[200,860] + long left stroke y∈[40,820].
  const shi = [
    rectContour(140, 40, 210, 820),
    rectContour(140, 760, 880, 820),
    rectContour(820, 520, 880, 820),
    rectContour(140, 520, 880, 580),
  ]
  // 日-like frame: two closed counters (ambiguous for ⿴).
  const ri = [
    rectContour(160, 80, 220, 820),
    rectContour(780, 80, 840, 820),
    rectContour(160, 760, 840, 820),
    rectContour(160, 420, 840, 480),
    rectContour(160, 80, 840, 140),
  ]
  // 厂-like frame: zero closed counters.
  const chang = [
    rectContour(140, 40, 210, 820),
    rectContour(140, 760, 880, 820),
  ]
  const yi = [rectContour(120, 400, 880, 470)]
  const extra = shards('g', [
    ['尸', { k: '尸', G: { v: 1, b: [140, 40, 880, 820], p: shi }, ink: 3000, nl: 1, o: 1 }],
    ['日', { k: '日', G: { v: 1, b: [160, 80, 840, 820], p: ri }, ink: 3500, nl: 1, o: 1 }],
    ['厂', { k: '厂', G: { v: 1, b: [140, 40, 880, 820], p: chang }, ink: 2000, nl: 1, o: 1 }],
    ['一', { k: '一', G: { v: 1, b: [120, 400, 880, 470], p: yi }, ink: 1000, nl: 1, o: 1 }],
  ])
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('single-box ⿴ surround layout', () => {
  it('places ⿴尸一 inside the sole closed box and skips ambiguous or open frames', async () => {
    const src = syntheticFixture()
    await src.ready()
    await src.load(src.filesOf(['尸', '日', '厂', '一']))
    const c = new Composer(src.store(), { fontStyle: 'sans' })
    const shiCavity = c.singleClosedCavity(c.node('尸', c.face), c.face)
    expect(shiCavity).not.toBeNull()
    expect(shiCavity[1]).toBeGreaterThan(550)
    expect(shiCavity[3]).toBeLessThan(790)
    expect(c.singleClosedCavity(c.node('日', c.face), c.face)).toBeNull()
    expect(c.singleClosedCavity(c.node('厂', c.face), c.face)).toBeNull()

    const composed = await compose(src, '⿴尸一', { fontStyle: 'sans', debug: true })
    // SVG y increases downward: top box y∈[520,820] in font coords is ~[60,360] in SVG.
    const inner = composed.parts[1]
    expect(inner.box[1]).toBeGreaterThan(100)
    expect(inner.box[1] + inner.box[3]).toBeLessThan(380)
  })

  const sansExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/sans-6290a89')
  const DATA = resolve(import.meta.dirname, '..', 'data')
  it.if(existsSync(join(sansExport, 'manifest.json')))('places inner operands inside single-counter frames on native Noto Sans glyphs', async () => {
    const fetchFile = async url => {
      const text = decodeURIComponent(String(url))
      const name = text.startsWith(`${sansExport}/`)
        ? text.slice(sansExport.length + 1)
        : text.slice(text.indexOf('/data/') + '/data/'.length)
      const file = text.startsWith(`${sansExport}/`) ? join(sansExport, name) : join(DATA, name)
      if (!existsSync(file)) return new Response('{}', { status: 404 })
      return new Response(readFileSync(file))
    }
    const src = fromUrl(`${sansExport}/`, { fetch: fetchFile })
    await src.ready()
    for (const seq of ['⿴尸一', '⿴尸丨', '⿴尸十', '⿴尸口', '⿴巳一', '⿴烏一']) {
      const res = await compose(src, seq, { fontStyle: 'sans', debug: true })
      const inner = res.parts[1]
      // Top counter of 尸, 巳, 烏 lies in the upper half of the em square (SVG y < 420).
      expect(inner.box[1] + inner.box[3]).toBeLessThan(420)
    }
  })
})
