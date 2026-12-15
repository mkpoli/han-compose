import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { files, shards } from './fixtures/small-export.js'

const CHARS = '耂⺹子日匕丂毛口木厂广尸戶戸户疒虍辰麻鹿虎雨宀髟'

const fixture = (records = []) => {
  const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
  const extra = shards('g', [...new Set(CHARS)].map((ch, i) => [ch, {
    k: ch, G: { v: 1, b: [100, 0, 300 + i, 800], p: [['MLLL', int16([400, 0, 1200 + 4 * i, 0, 1200 + 4 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
    ink: 2000, nl: 1, o: 1,
  }]).concat(records))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

const inkOnly = drawing => ({ ...drawing, parts: drawing.parts.map(({ leaf: _leaf, ...part }) => part) })

describe('⿸耂 -> ⿱耂 normalization', () => {
  it('rewrites ⿸耂 and ⿸⺹ to ⿱ across compose, sketch, slots, and nesting', async () => {
    const source = fixture()
    for (const cover of ['耂', '⺹']) {
      for (const inner of ['子', '⬚', '⿰口木']) {
        const alias = `⿸${cover}${inner}`, explicit = `⿱${cover}${inner}`
        for (const separate of [false, true]) {
          expect(inkOnly(await compose(source, alias, { separate }))).toEqual(inkOnly(await compose(source, explicit, { separate })))
        }
        const leaves = await sketch(source, alias)
        expect(leaves).toEqual(await sketch(source, explicit))
        const separated = await compose(source, alias, { separate: true })
        const groups = groupParts(separated.parts, leaves)
        expect(groups).not.toBeNull()
        expect(groups.length).toBe(leaves.filter(leaf => !leaf.empty).length)
      }
    }
    for (const separate of [false, true]) {
      expect(inkOnly(await compose(source, '⿰口⿸耂子', { separate }))).toEqual(inkOnly(await compose(source, '⿰口⿱耂子', { separate })))
    }
    expect(await sketch(source, '⿰口⿸耂子')).toEqual(await sketch(source, '⿰口⿱耂子'))
  })

  it('resolves native glyphs for ⿸耂子 (孝) and ⿸耂匕 (老) and honours exclude and separate', async () => {
    const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
    const glyph = (char, width) => [char, {
      k: char, G: { v: 1, b: [0, 0, width, 800], p: [['MLLL', int16([0, 0, width * 4, 0, width * 4, 3200, 0, 3200]), int16(Array(8).fill(0))]] },
      ink: 3000, nl: 1, o: 1,
    }]
    const source = fixture([
      glyph('孝', 780), ['⿱耂子', { k: '⿱耂子', e: '孝' }],
      glyph('老', 820), ['⿱耂匕', { k: '⿱耂匕', e: '老' }],
    ])
    for (const [alias, explicit, native] of [['⿸耂子', '⿱耂子', '孝'], ['⿸耂匕', '⿱耂匕', '老']]) {
      const drawing = await compose(source, alias)
      expect(drawing.origins).toEqual([`glyph ${native}`])
      expect(drawing).toEqual(await compose(source, explicit))
      const excluded = await compose(source, alias, { exclude: [native] })
      expect(excluded.origins).not.toContain(`glyph ${native}`)
      expect(inkOnly(excluded)).toEqual(inkOnly(await compose(source, explicit, { exclude: [native] })))
      const separated = await compose(source, alias, { separate: true })
      expect(separated.origins).not.toContain(`glyph ${native}`)
      expect(inkOnly(separated)).toEqual(inkOnly(await compose(source, explicit, { separate: true })))
    }
  })

  it('keeps other ⿸ frames and non-⿸ operators untouched', async () => {
    const source = fixture()
    await source.ready()
    const c = new Composer(source.store())
    for (const frame of ['厂', '广', '尸', '戶', '戸', '户', '疒', '虍', '辰', '麻', '鹿', '虎', '雨', '宀', '髟']) {
      expect(c.requestedEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
      expect(c.splitEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
    }
    for (const op of ['⿰', '⿱', '⿵', '⿴', '⿺', '⿹', '⿷', '⿶']) {
      expect(c.requestedEnclosure(c.parse(`${op}耂子`))).toBeNull()
    }
    const noted = Object.assign(['⿸', '耂', '子'], { note: 'custom' })
    expect(c.requestedEnclosure(noted)).toBeNull()
  })

  const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
  const sansDir = path.join(exportsDir, 'sans-6290a89')
  const fangsongDir = path.join(exportsDir, 'fangsong-b53713c')
  it.if(fs.existsSync(sansDir))('matches ⿱耂X and seats ⿸耂木 collision-free in local sans export', async () => {
    const src = createSource(async name => {
      const p = path.join(sansDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    for (const [alias, explicit] of [['⿸耂子', '⿱耂子'], ['⿸耂日', '⿱耂日'], ['⿸耂匕', '⿱耂匕'], ['⿸耂木', '⿱耂木']]) {
      for (const separate of [false, true]) {
        const a = await compose(src, alias, { fontStyle: 'sans', separate })
        const b = await compose(src, explicit, { fontStyle: 'sans', separate })
        expect(a.path).toBe(b.path)
        expect(a.origins).toEqual(b.origins)
      }
      const leaves = await sketch(src, alias, { fontStyle: 'sans' })
      expect(leaves).toEqual(await sketch(src, explicit, { fontStyle: 'sans' }))
    }
    await src.ready()
    const c = new Composer(src.store(), { fontStyle: 'sans' })
    const parts = c.compose('⿸耂木')
    expect(c.collide(parts.slice(0, 1), parts.slice(1), c.face, 256)).toBe(0)
  })

  it.if(fs.existsSync(fangsongDir))('cuts native Fangsong 耂 from 考 and honours donor exclusion', async () => {
    const src = createSource(async name => {
      const p = path.join(fangsongDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    const drawn = await compose(src, '⿸耂木', { fontStyle: 'fangsong' })
    expect(drawn.origins[0]).toBe('glyph 耂')
    expect(drawn.origins).not.toContain('glyph 土')
    const excluded = await compose(src, '⿸耂木', { fontStyle: 'fangsong', exclude: ['考'] })
    expect(excluded.origins).toContain('glyph 土')
    // Single-stroke lower parts (一, 丶 in CHISE ⿱⿸耂丶日) and dense lower parts (龜) keep natural height.
    await compose(src, '⿱耂一', { fontStyle: 'fangsong' })
    await compose(src, '⿱耂龜', { fontStyle: 'fangsong' })
    const c = new Composer(src.store(), { fontStyle: 'fangsong' })
    const bar = c.compose('⿱耂一').at(-1).target
    expect(bar[3] - bar[1]).toBeLessThan(200)
    const turtle = c.compose('⿱耂龜').at(-1).target
    expect(turtle[3] - turtle[1]).toBeGreaterThan(480)
  })
})
