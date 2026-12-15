import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { spellingTwins } from '../src/normalization.js'
import { files, shards } from './fixtures/small-export.js'

const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
const glyph = (ch, i) => [ch, {
  k: ch, G: { v: 1, b: [100, 0, 300 + 7 * i, 800], p: [['MLLL', int16([400, 0, 1200 + 28 * i, 0, 1200 + 28 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
  ink: 2000 + i, nl: 1, o: 1,
}]

// One sequence per character, as an export keeps them: 麋 under its J/K spelling ⿱鹿米, 攗 and 蘪
// over 麋, 鏖 under its G/J/K/P spelling ⿸鹿金, and truly stacked 麤 under ⿱鹿𱋁.
const fixture = () => {
  const extra = shards('g', [...'鹿米扌艹金𱋁麋攗蘪鏖麤'].map(glyph).concat([
    ['⿱鹿米', { k: '⿱鹿米', e: '麋' }],
    ['⿰扌麋', { k: '⿰扌麋', e: '攗' }],
    ['⿱艹麋', { k: '⿱艹麋', e: '蘪' }],
    ['⿸鹿金', { k: '⿸鹿金', e: '鏖' }],
    ['⿱鹿𱋁', { k: '⿱鹿𱋁', e: '麤' }],
  ]))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

describe('⿸鹿 → ⿱鹿 twin spellings', () => {
  it('respells each ⿸鹿 frame to ⿱鹿 at any depth, without rewriting ⿱鹿 to ⿸鹿', () => {
    expect(spellingTwins('⿸鹿米')).toEqual(['⿱鹿米'])
    expect(spellingTwins('⿰扌⿸鹿米')).toEqual(['⿰扌⿱鹿米'])
    expect(spellingTwins('⿰月⿸鹿灬')).toEqual(['⿰月⿱鹿灬'])
    expect(spellingTwins('⿰⿸鹿米⿸鹿几').sort()).toEqual(['⿰⿱鹿米⿸鹿几', '⿰⿸鹿米⿱鹿几', '⿰⿱鹿米⿱鹿几'].sort())
    expect(spellingTwins('⿰⿸鹿米⿱鹿金')).toEqual(['⿰⿱鹿米⿱鹿金'])
    for (const key of ['鹿', '⿱鹿米', '⿱鹿金', '⿰鹿米', '⿸广米', '⿸麻米', '⿲⿸鹿一⿸鹿二⿸鹿三⿸鹿四']) {
      expect(spellingTwins(key)).toEqual([])
    }
  })

  it('contracts enclosing ⿸鹿 spellings to the native glyph and preserves truly stacked 麤', async () => {
    const source = fixture()
    for (const [text, native] of [
      ['⿸鹿米', '麋'],
      ['⿰扌⿸鹿米', '攗'], ['⿰扌麋', '攗'],
      ['⿱艹⿸鹿米', '蘪'],
      ['⿸鹿金', '鏖'],
      ['⿱鹿𱋁', '麤'],
    ]) {
      const drawing = await compose(source, text)
      expect(drawing.origins).toEqual([`glyph ${native}`])
      expect(drawing.d).toBeTruthy()
      expect(drawing.d).toBe((await compose(source, native)).d)
    }
  })

  it('keeps stacked ⿱鹿米, ⿰扌⿱鹿米, and ⿱鹿金 distinct from enclosed 麋, 攗, and 鏖', async () => {
    const source = fixture()
    for (const [stackedText, enclosedText, native] of [
      ['⿱鹿米', '⿸鹿米', '麋'],
      ['⿰扌⿱鹿米', '⿰扌⿸鹿米', '攗'],
      ['⿱鹿金', '⿸鹿金', '鏖'],
    ]) {
      const enclosed = await compose(source, enclosedText)
      const stacked = await compose(source, stackedText)
      expect(enclosed.origins).toEqual([`glyph ${native}`])
      expect(stacked.origins).not.toEqual([`glyph ${native}`])
      expect(stacked.d).not.toBe(enclosed.d)
    }
    const enclosedCu = await compose(source, '⿸鹿𱋁')
    expect(enclosedCu.origins).not.toEqual(['glyph 麤'])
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

  it('rejects enclosing-deer and enclosing-depth 鹿 T cuts so stacked ⿱鹿… falls back to compact stacked cuts', async () => {
    const contour = (x0, y0, x1, y1) => ['MLLL', int16([x0, y0, x1, y0, x1, y1, x0, y1].map(v => v * 4)), int16(Array(8).fill(0))]
    const multiGlyph = (ch, boxes) => [ch, {
      k: ch,
      G: { v: 1, b: [Math.min(...boxes.map(x => x[0])), Math.min(...boxes.map(x => x[1])), Math.max(...boxes.map(x => x[2])), Math.max(...boxes.map(x => x[3]))], p: boxes.map(b => contour(...b)) },
      ink: 4000, nl: boxes.length, o: boxes.length,
    }]
    const hostCut = (h, b, g) => ({ h, b, g, v: 1, j: 1, p: [contour(b[0], b[3] - 80, b[2], b[3]), contour(b[0], b[1], b[0] + 80, b[3]), contour(b[0] + 140, b[1] + 120, b[2] - 40, b[3] - 160)] })
    const makeSource = tHosts => {
      const manifest = JSON.parse(files['manifest.json'])
      manifest.files.hosts = { places: ['T\t鹿', 'B\t鹿', 'B\t金'] }
      const extra = {
        'manifest.json': JSON.stringify(manifest),
        ...shards('g', [
          multiGlyph('鹿', [[100, 700, 900, 780], [100, 0, 180, 780], [260, 200, 860, 620]]),
          multiGlyph('金', [[120, 0, 880, 80], [460, 0, 540, 760], [160, 420, 840, 780]]),
          ...['麌', '麕', '麑', '麤', '麓', '䥢'].map(glyph),
        ]),
        ...shards('p', [
          ['T\t鹿', tHosts],
          ['B\t鹿', [hostCut('麓', [80, -67, 925, 514], -83)]],
          ['B\t金', [hostCut('䥢', [131, -44, 895, 358], -51)]],
        ]),
      }
      return createSource(async name => {
        const body = extra[name] ?? files[name]
        return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
      })
    }
    const mixed = makeSource([
      hostCut('麌', [97, -56, 880, 830], -429),
      hostCut('麕', [116, 55, 888, 835], -295),
      hostCut('麑', [33, 288, 945, 841], -49),
      hostCut('麤', [33, 288, 945, 841], -49),
    ])
    await compose(mixed, '⿱鹿金', { fontStyle: 'regular' })
    const mixedComposer = new Composer(mixed.store(), { fontStyle: 'regular' })
    expect(mixedComposer.hostsOf('鹿', 'T').map(h => h.h)).toEqual(['麤'])

    const enclosingOnly = makeSource([
      hostCut('麌', [97, -56, 880, 830], -429),
      hostCut('麕', [116, 55, 888, 835], -295),
    ])
    const drawn = await compose(enclosingOnly, '⿱鹿金', { fontStyle: 'regular' })
    const regularComposer = new Composer(enclosingOnly.store(), { fontStyle: 'regular' })
    expect(regularComposer.hostsOf('鹿', 'T')).toEqual([])
    expect(drawn.origins[0]).toMatch(/麓/)
    expect(drawn.origins[0]).not.toMatch(/[麌麕]/)
  })

  it('filters R\\t⿱鹿米 enclosing cuts even on rebuilt exports without a stacked e entry', async () => {
    const contour = (x0, y0, x1, y1) => ['MLLL', int16([x0, y0, x1, y0, x1, y1, x0, y1].map(v => v * 4)), int16(Array(8).fill(0))]
    const hostCut = (h, b, g) => ({ h, b, g, v: 1, j: 1, p: [contour(...b)] })
    const manifest = JSON.parse(files['manifest.json'])
    manifest.files.hosts = { places: ['R\t⿱鹿米'] }
    const extra = {
      'manifest.json': JSON.stringify(manifest),
      ...shards('g', [
        ...[...'鹿米扌麋攗𢥐'].map(glyph),
        // Rebuilt export shape: ⿸鹿米 → 麋, no e entry on ⿱鹿米.
        ['⿸鹿米', { k: '⿸鹿米', e: '麋' }],
        ['⿰扌麋', { k: '⿰扌麋', e: '攗' }],
      ]),
      ...shards('p', [['R\t⿱鹿米', [hostCut('𢥐', [320, -60, 960, 840], 20)]]]),
    }
    const source = createSource(async name => {
      const body = extra[name] ?? files[name]
      return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
    })
    await compose(source, '⿰扌⿱鹿米')
    const composer = new Composer(source.store())
    expect(composer.hostsOf('⿱鹿米', 'R')).toEqual([])
  })

  const exportSource = dir => createSource(async name => {
    const file = path.join(dir, name)
    if (!fs.existsSync(file)) return null
    const buf = fs.readFileSync(file)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })

  for (const [fontStyle, folder] of [['sans', 'sans-6290a89'], ['serif', 'serif-6290a89']]) {
    const dir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7', folder)
    it.if(fs.existsSync(dir))(`draws ${fontStyle} enclosing ⿸鹿 natively and keeps stacked ⿱鹿米/⿰扌⿱鹿米/⿱鹿金 clear and distinct`, async () => {
      const source = exportSource(dir)
      for (const [text, native] of [['⿸鹿米', '麋'], ['⿰扌⿸鹿米', '攗'], ['⿱艹⿸鹿米', '蘪'], ['⿰月⿸鹿灬', '臕'], ['⿱鹿𱋁', '麤']]) {
        expect((await compose(source, text, { fontStyle })).origins).toEqual([`glyph ${native}`])
      }
      for (const [stackedText, enclosedText, native] of [
        ['⿱鹿金', '⿸鹿金', '鏖'],
        ['⿱鹿米', '⿸鹿米', '麋'],
        ['⿰扌⿱鹿米', '⿰扌⿸鹿米', '攗'],
      ]) {
        const enclosed = await compose(source, enclosedText, { fontStyle })
        const stacked = await compose(source, stackedText, { fontStyle })
        expect(enclosed.origins).toEqual([`glyph ${native}`])
        expect(stacked.origins).not.toEqual([`glyph ${native}`])
        expect(stacked.d).not.toBe(enclosed.d)
      }
      const composer = new Composer(source.store(), { fontStyle })
      for (const stackedText of ['⿱鹿金', '⿱鹿米']) {
        const parts = composer.compose(stackedText)
        expect(parts.length).toBe(2)
        expect(parts[1].target[3]).toBeGreaterThan(parts[0].target[1])
        expect(composer.collide([parts[0]], [parts[1]], composer.face, 256)).toBe(0)
      }
      if (fontStyle === 'serif') {
        await compose(source, '⿱艹⿱一𧘇', { fontStyle })
        const nested = new Composer(source.store(), { fontStyle }).compose('⿱艹⿱一𧘇')
        expect(nested.length).toBe(3)
        expect(nested[2].target[3]).toBeGreaterThan(nested[1].target[1])
      }
      if (fontStyle === 'sans') {
        await compose(source, '⿳土口𧘇', { fontStyle, separate: true })
        const yuan = new Composer(source.store(), { fontStyle, separate: true }).compose('⿳土口𧘇')
        expect(yuan.length).toBe(3)
        expect(yuan[2].target[3]).toBeGreaterThan(yuan[1].target[1])
      }
    })
  }

  const fangsongDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7/fangsong-b53713c')
  it.if(fs.existsSync(path.join(fangsongDir, 'manifest.json')))('keeps fangsong ⿱鹿金 tightly nested with zero stroke collision', async () => {
    const source = exportSource(fangsongDir)
    await compose(source, '⿱鹿金', { fontStyle: 'fangsong' })
    const composer = new Composer(source.store(), { fontStyle: 'fangsong' })
    const parts = composer.compose('⿱鹿金')
    expect(parts.length).toBe(2)
    expect(parts[1].target[3]).toBeGreaterThan(parts[0].target[1])
    expect(composer.collide([parts[0]], [parts[1]], composer.face, 256)).toBe(0)
  })
})
