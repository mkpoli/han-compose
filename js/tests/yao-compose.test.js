import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { componentRecord } from '../src/component-forms.js'
import { composerPreview } from '../src/index.js'
import { createSource } from '../src/loader.js'
import { u26201Forms } from '../src/yao-forms.js'
import { character, files, identityOf, records, shards } from './fixtures/small-export.js'

test('canonical 幺 forms and their source spellings draw standalone and at either operand', async () => {
  const draw = composerPreview({ base: '', separate: true })
  const paths = new Set()
  const siblings = new Set()
  for (const form of u26201Forms) {
    const canonical = await draw(form.text)
    paths.add(canonical.d)
    expect(canonical.parts).toHaveLength(1)
    for (const alias of form.aliases) expect((await draw(alias)).d).toBe(canonical.d)
    const compound = await draw('⿰' + form.text + u26201Forms[0].text)
    expect(compound.parts).toHaveLength(2)
    siblings.add(compound.parts[1].d)
  }
  expect(paths.size).toBe(4)
  expect(siblings.size).toBe(1)
})

test('edited silk components retain their numbered dots in either stored spelling', async () => {
  const draw = composerPreview({ base: '', separate: true, fontStyle: 'serif' })
  const prefix = '⿱&VR-5E7A-03;'
  const result = await draw(prefix + '{86}')
  expect(result.d.length).toBeGreaterThan(100)
  expect((await draw(prefix + '&X-00086;')).d).toBe(result.d)
  const folded = await draw('⿱&VR-5E7A-02;{86}')
  expect(folded.d).not.toBe(result.d)
})

test('{88} cuts native top of 合 across all styles (with 亼 fallback) instead of BabelStone Serif', async () => {
  for (const style of ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']) {
    expect(componentRecord('{88}', style)?.G).toBeUndefined()
  }
  const he = character('合', [[30, 410, 970, 840], [250, 445, 750, 515], [200, -80, 810, 320]])
  const ji = character('亼', [[100, 400, 900, 800], [200, 300, 800, 380]])
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, 合: he, 亼: ji })), ...shards('g', [['合', he], ['亼', ji]]) }
  const source = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  await source.ready()
  await source.load(source.filesOf(['合', '亼']))
  for (const fontStyle of ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']) {
    const c = new Composer(source.store(), { fontStyle })
    const top = c.rec('{88}')
    // Cuts the upper 2 contours (𠆢 + short 一) from 合, excluding the lower 口.
    expect(top?.G?._part?.contours).toHaveLength(2)
    expect(top?.G?.b[1]).toBeGreaterThan(350)
    // Falls back to 亼 when 合 is excluded.
    const fb = new Composer(source.store(), { fontStyle, exclude: ['合'] })
    expect(fb.rec('{88}')?.G).toEqual(fb.rec('亼')?.G)
  }
})

test('{43}, {42}, {20}, {35} resolve to native Unicode counterparts across faces (with 彐 fallback for {43})', async () => {
  const styles = ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']
  for (const key of ['{43}', '{42}', '{20}', '{35}']) {
    for (const style of styles) expect(componentRecord(key, style)?.G).toBeUndefined()
  }
  const extra = {
    '⺕': character('⺕', [[120, 620, 820, 760], [100, 380, 920, 480], [120, 140, 820, 240]]),
    '彐': character('彐', [[140, 620, 800, 760], [160, 380, 800, 480], [100, 140, 900, 240]]),
    '丸': character('丸', [[120, 100, 880, 800]]),
    '𲋄': character('𲋄', [[140, 100, 860, 800]]),
  }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...extra })), ...shards('g', Object.entries(extra)) }
  const source = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  await source.ready()
  await source.load(source.filesOf(Object.keys(extra)))
  for (const fontStyle of styles) {
    const c = new Composer(source.store(), { fontStyle })
    for (const [num, alias, target] of [['{43}', '&X-00043;', '⺕'], ['{42}', '&X-00042;', '彐'], ['{20}', '&X-00020;', '丸'], ['{35}', '&X-00035;', '𲋄']]) {
      expect(c.rec(num)?.G).toEqual(c.rec(target)?.G)
      expect(c.rec(alias)?.G).toEqual(c.rec(target)?.G)
    }
  }
  // When a face lacks U+2E95 ⺕ (as woodblock does), {43} falls back to native 彐.
  const noU2e95 = { ...files, 'identity.json': identityOf(Object.entries({ ...records, 彐: extra['彐'] })), ...shards('g', [['彐', extra['彐']]]) }
  const wbSource = createSource(async k => noU2e95[k] === undefined ? null : new Uint8Array(Buffer.from(noU2e95[k])).buffer)
  await wbSource.ready()
  await wbSource.load(wbSource.filesOf(['彐']))
  const wb = new Composer(wbSource.store(), { fontStyle: 'woodblock' })
  expect(wb.rec('{43}')?.G).toEqual(wb.rec('彐')?.G)
})
