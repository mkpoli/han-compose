import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { files, shards } from './fixtures/small-export.js'

const CHARS = '髟⾽镸彡龰兆皿犬首者尚充口木厂广尸戶戸户疒虍辰麻鹿'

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

describe('⿸髟 -> ⿰镸⿱彡 split enclosure (#629)', () => {
  it('opens ⿸髟, ⿸⾽, and ⿸⿰镸彡 as ⿰镸⿱彡 while preserving editable leaf ownership', async () => {
    const source = fixture()
    for (const inner of ['龰', '兆', '⬚', '⿱木⬚']) {
      const expanded = `⿰镸⿱彡${inner}`
      for (const outer of ['髟', '⾽', '⿰镸彡']) {
        const text = `⿸${outer}${inner}`
        for (const separate of [false, true]) {
          expect(inkOnly(await compose(source, text, { separate }))).toEqual(inkOnly(await compose(source, expanded, { separate })))
        }
        const leaves = await sketch(source, text)
        const renderedLeaves = await sketch(source, expanded)
        const count = renderedLeaves.length - 2
        const first = outer === '⿰镸彡' ? 2 : 1
        expect(leaves).toHaveLength(first + count)
        expect(leaves.slice(first)).toEqual(renderedLeaves.slice(2, 2 + count).map((leaf, i) => ({ ...leaf, index: first + i })))
        const separated = await compose(source, text, { separate: true })
        const groups = groupParts(separated.parts, leaves)
        expect(groups).not.toBeNull()
        expect(groups.length).toBe(leaves.filter(leaf => !leaf.empty).length)
        if (outer !== '⿰镸彡') expect(separated.parts.filter(part => part.leaf === 0)).toHaveLength(2)
      }
    }
  })

  it('resolves native ⿰镸⿱彡X glyphs (𩬬, 𩯢) and honours exclude, separate, and nesting', async () => {
    const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
    const glyph = (char, width) => [char, {
      k: char, G: { v: 1, b: [0, 0, width, 800], p: [['MLLL', int16([0, 0, width * 4, 0, width * 4, 3200, 0, 3200]), int16(Array(8).fill(0))]] },
      ink: 3000, nl: 1, o: 1,
    }]
    const source = fixture([
      glyph('𩬬', 780), ['⿰镸⿱彡皿', { k: '⿰镸⿱彡皿', e: '𩬬' }],
      glyph('𩯢', 840), ['⿱⿰镸⿱彡犬首', { k: '⿱⿰镸⿱彡犬首', e: '𩯢' }],
    ])
    for (const [alias, explicit, native] of [['⿸髟皿', '⿰镸⿱彡皿', '𩬬'], ['⿱⿸髟犬首', '⿱⿰镸⿱彡犬首', '𩯢']]) {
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

  it('leaves non-⿸ operators, noted nodes, and genuine ⿸ frames untouched', async () => {
    const source = fixture()
    await source.ready()
    const c = new Composer(source.store())
    for (const op of ['⿰', '⿱', '⿵', '⿴', '⿺', '⿹', '⿷', '⿶']) {
      expect(c.requestedEnclosure(c.parse(`${op}髟龰`))).toBeNull()
    }
    for (const frame of ['厂', '广', '尸', '戶', '戸', '户', '疒', '虍', '辰', '麻', '鹿']) {
      expect(c.requestedEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
    }
    const noted = Object.assign(['⿸', '髟', '龰'], { note: 'custom' })
    expect(c.requestedEnclosure(noted)).toBeNull()
  })

  const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
  const sansDir = path.join(exportsDir, 'sans-6290a89')
  it.if(fs.existsSync(sansDir))('matches ⿰镸⿱彡X and resolves native 𩬬/𩯢 in local export', async () => {
    const src = createSource(async name => {
      const p = path.join(sansDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    for (const [alias, explicit] of [['⿸髟龰', '⿰镸⿱彡龰'], ['⿸髟兆', '⿰镸⿱彡兆'], ['⿸髟皿', '⿰镸⿱彡皿'], ['⿱⿸髟犬首', '⿱⿰镸⿱彡犬首']]) {
      for (const separate of [false, true]) {
        const a = await compose(src, alias, { fontStyle: 'sans', separate })
        const b = await compose(src, explicit, { fontStyle: 'sans', separate })
        expect(a.path).toBe(b.path)
        expect(a.origins).toEqual(b.origins)
      }
    }
    expect((await compose(src, '⿸髟皿', { fontStyle: 'sans' })).origins).toEqual(['glyph 𩬬'])
    expect((await compose(src, '⿱⿸髟犬首', { fontStyle: 'sans' })).origins).toEqual(['glyph 𩯢'])
  })
})
