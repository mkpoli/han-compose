import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { files, shards } from './fixtures/small-export.js'

const CHARS = '髟⾽耂⺹宀⼧冖⼍穴⽳雨⾬⻗癶⽨艹⺾⺿⻀卝艹艹𥫗⺮爫⺤⺥罒⺲龸覀⻃襾⾑龰兆充木子日口厂广尸戶戸户疒虍辰麻鹿虎'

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

describe('upper-left cover radicals (⿸ -> ⿱)', () => {
  it('rewrites top-only cover radicals under ⿸ to ⿱ across compose, sketch, slots, and nesting', async () => {
    const source = fixture()
    for (const cover of [
      '髟', '⾽', '耂', '⺹', '宀', '⼧', '冖', '⼍', '穴', '⽳',
      '雨', '⾬', '⻗', '癶', '⽨', '艹', '⺾', '⺿', '⻀', '卝',
      '艹', '艹', '艹\uFE00', '艹\uFE01', '艹\u{E0100}', '艹\u{E0101}',
      '艹\u{E0102}', '艹\u{E0103}', '艹\u{E0104}', '艹\u{E0105}',
      '𥫗', '⺮', '爫', '⺤', '⺥', '罒', '⺲', '龸', '覀', '⻃', '襾', '⾑',
    ]) {
      for (const inner of ['龰', '⬚', '⿰口木']) {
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
    // Nested ⿸髟 inside ⿰ preserves leaf order and matches ⿰口⿱髟龰.
    for (const separate of [false, true]) {
      expect(inkOnly(await compose(source, '⿰口⿸髟龰', { separate }))).toEqual(inkOnly(await compose(source, '⿰口⿱髟龰', { separate })))
    }
    expect(await sketch(source, '⿰口⿸髟龰')).toEqual(await sketch(source, '⿰口⿱髟龰'))
  })

  it('resolves native glyphs for ⿸髟龰 (𩬄) and ⿸髟兆 (𩬱) and honours exclude and separate', async () => {
    const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
    const glyph = (char, width) => [char, {
      k: char, G: { v: 1, b: [0, 0, width, 800], p: [['MLLL', int16([0, 0, width * 4, 0, width * 4, 3200, 0, 3200]), int16(Array(8).fill(0))]] },
      ink: 3000, nl: 1, o: 1,
    }]
    const source = fixture([
      glyph('𩬄', 780), ['⿱髟龰', { k: '⿱髟龰', e: '𩬄' }],
      glyph('𩬱', 820), ['⿱髟兆', { k: '⿱髟兆', e: '𩬱' }],
    ])
    for (const [alias, explicit, native] of [['⿸髟龰', '⿱髟龰', '𩬄'], ['⿸髟兆', '⿱髟兆', '𩬱']]) {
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

  it('keeps genuine ⿸ frames and non-⿸ operators untouched', async () => {
    const source = fixture()
    await source.ready()
    const c = new Composer(source.store())
    for (const frame of ['厂', '广', '尸', '戶', '戸', '户', '疒', '虍', '辰', '麻', '鹿', '虎']) {
      expect(c.requestedEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
      expect(c.splitEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
    }
    for (const op of ['⿰', '⿱', '⿵', '⿴', '⿺', '⿹', '⿷', '⿶']) {
      expect(c.requestedEnclosure(c.parse(`${op}髟龰`))).toBeNull()
    }
    const noted = Object.assign(['⿸', '髟', '龰'], { note: 'custom' })
    expect(c.requestedEnclosure(noted)).toBeNull()
  })

  const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
  const sansDir = path.join(exportsDir, 'sans-6290a89')
  it.if(fs.existsSync(sansDir))('uses native 髟 top hosts for ⿸髟龰 and ⿸髟充 in local export', async () => {
    const src = createSource(async name => {
      const p = path.join(sansDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    for (const [alias, explicit] of [['⿸髟龰', '⿱髟龰'], ['⿸髟兆', '⿱髟兆'], ['⿸髟充', '⿱髟充']]) {
      for (const separate of [false, true]) {
        const a = await compose(src, alias, { fontStyle: 'sans', separate })
        const b = await compose(src, explicit, { fontStyle: 'sans', separate })
        expect(a.path).toBe(b.path)
        expect(a.origins).toEqual(b.origins)
      }
      const leaves = await sketch(src, alias, { fontStyle: 'sans' })
      // `sketch` returns SVG [x, y, w, h] y-down: 髟 occupies the upper band and the inner spans below it.
      expect(leaves[0].box[1] + leaves[0].box[3]).toBeLessThanOrEqual(leaves[1].box[1] + 40)
      expect(leaves[1].box[2]).toBeGreaterThan(600)
    }
  })
})
