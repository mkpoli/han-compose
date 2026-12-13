import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { spellingTwins } from '../src/normalization.js'
import { files, shards } from './fixtures/small-export.js'

const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
const glyph = (ch, i) => [ch, {
  k: ch, G: { v: 1, b: [100, 0, 300 + 7 * i, 800], p: [['MLLL', int16([400, 0, 1200 + 28 * i, 0, 1200 + 28 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
  ink: 2000 + i, nl: 1, o: 1,
}]

// One sequence per character, as an export keeps them: 麋 under its J/K spelling ⿱鹿米, 攗 and 蘪
// over 麋, and 鏖 under its G/J/K/P spelling ⿸鹿金.
const fixture = () => {
  const extra = shards('g', [...'鹿米扌艹金麋攗蘪鏖'].map(glyph).concat([
    ['⿱鹿米', { k: '⿱鹿米', e: '麋' }],
    ['⿰扌麋', { k: '⿰扌麋', e: '攗' }],
    ['⿱艹麋', { k: '⿱艹麋', e: '蘪' }],
    ['⿸鹿金', { k: '⿸鹿金', e: '鏖' }],
  ]))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('⿸鹿 and ⿱鹿 spellings', () => {
  it('respells each 鹿 frame written with ⿸ or ⿱, at any depth', () => {
    expect(spellingTwins('⿸鹿米')).toEqual(['⿱鹿米'])
    expect(spellingTwins('⿱鹿米')).toEqual(['⿸鹿米'])
    expect(spellingTwins('⿰扌⿸鹿米')).toEqual(['⿰扌⿱鹿米'])
    expect(spellingTwins('⿸疒⿸鹿足')).toEqual(['⿸疒⿱鹿足'])
    expect(spellingTwins('⿰⿸鹿米⿱鹿金').sort()).toEqual(['⿰⿱鹿米⿱鹿金', '⿰⿸鹿米⿸鹿金', '⿰⿱鹿米⿸鹿金'].sort())
    for (const key of ['鹿', '⿰鹿米', '⿸广米', '⿸麻米', '⿲⿸鹿一⿸鹿二⿸鹿三⿸鹿四']) expect(spellingTwins(key)).toEqual([])
  })

  it('contracts either spelling at both levels to the native glyph', async () => {
    const source = fixture()
    for (const [text, native] of [
      ['⿸鹿米', '麋'], ['⿱鹿米', '麋'],
      ['⿰扌⿸鹿米', '攗'], ['⿰扌⿱鹿米', '攗'], ['⿰扌麋', '攗'],
      ['⿱艹⿸鹿米', '蘪'], ['⿱艹⿱鹿米', '蘪'],
      ['⿸鹿金', '鏖'], ['⿱鹿金', '鏖'],
    ]) {
      const drawing = await compose(source, text)
      expect(drawing.origins).toEqual([`glyph ${native}`])
      expect(drawing.d).toBeTruthy()
      expect(drawing.d).toBe((await compose(source, native)).d)
    }
  })

  it('keeps exclusion and separate drawing from taking the twin glyph', async () => {
    const source = fixture()
    const excluded = await compose(source, '⿰扌⿸鹿米', { exclude: ['攗', '麋'] })
    expect(excluded.origins).not.toContain('glyph 攗')
    expect(excluded.origins).not.toContain('glyph 麋')
    const outer = await compose(source, '⿰扌⿸鹿米', { exclude: ['攗'] })
    expect(outer.origins).toContain('glyph 麋')
    const separated = await compose(source, '⿰扌⿸鹿米', { separate: true })
    expect(separated.origins).not.toContain('glyph 攗')
  })

  const sansDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7/sans-6290a89')
  it.if(fs.existsSync(sansDir))('draws the regional spellings of 攗, 蘪, 鏖, 臕 and 𤼗 natively from a local export', async () => {
    const source = createSource(async name => {
      const file = path.join(sansDir, name)
      if (!fs.existsSync(file)) return null
      const buf = fs.readFileSync(file)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    for (const [text, native] of [['⿸鹿米', '麋'], ['⿰扌⿸鹿米', '攗'], ['⿰扌⿱鹿米', '攗'], ['⿱艹⿸鹿米', '蘪'], ['⿱鹿金', '鏖'], ['⿰月⿸鹿灬', '臕'], ['⿸疒⿱鹿足', '𤼗']]) {
      expect((await compose(source, text, { fontStyle: 'sans' })).origins).toEqual([`glyph ${native}`])
    }
  })
})
