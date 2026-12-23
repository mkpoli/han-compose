import { expect, test } from 'bun:test'
import { Composer, parseTree } from '../src/compose.js'
import { componentParts, componentRecord, isComponentForm } from '../src/component-forms.js'
import { hasCustomComponent } from '../src/custom-forms.js'
import { commands, makePart } from '../src/geometry.js'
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

test('{35} and its aliases forcibly normalize to Unicode 𲋄 (U+322C4) on parse and skip custom-forms', () => {
  const arity = op => (op === '⿰' || op === '⿱' ? 2 : 0)
  for (const token of ['{35}', '&X-00035;', '\u{F0023}', '\u{F2C3}']) {
    expect(parseTree(`⿰冫${token}`, arity)).toEqual(['⿰', '冫', '𲋄'])
    expect(hasCustomComponent(`⿰冫${token}`)).toBe(false)
  }
  for (const style of ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']) {
    expect(componentRecord('{35}', style)?.G).toBeUndefined()
    expect(componentRecord('&X-00035;', style)?.G).toBeUndefined()
  }
  // Regular and Fangsong provide native 𲋄 cut from 𠖵's right contour.
  for (const style of ['regular', 'fangsong']) {
    expect(isComponentForm('𲋄', style)).toBe(true)
    expect(componentParts('𲋄', undefined, style)).toHaveLength(1)
  }
})

test('{42} resolves to 彐, {43} resolves to ⺕ (cutting 雪 bottom when absent), and {20} cuts 執 right across all faces', async () => {
  const styles = ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']
  for (const key of ['{42}', '{43}', '{20}']) {
    for (const style of styles) expect(componentRecord(key, style)?.G).toBeUndefined()
  }
  const extra = {
    '彐': character('彐', [[140, 620, 800, 760], [160, 380, 800, 480], [100, 140, 900, 240]]),
    '⺕': character('⺕', [[120, 620, 820, 760], [100, 380, 920, 480], [120, 140, 820, 240]]),
    '丸': character('丸', [[120, 100, 880, 800]]),
    '執': character('執', [[60, 100, 460, 780], [420, -60, 940, 780], [520, 260, 740, 440]]),
    '雪': character('雪', [[80, 520, 920, 840], [140, 40, 880, 360]]),
  }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...extra })), ...shards('g', Object.entries(extra)) }
  const source = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  await source.ready()
  await source.load(source.filesOf(Object.keys(extra)))
  for (const fontStyle of styles) {
    const c = new Composer(source.store(), { fontStyle })
    expect(c.rec('{42}')?.G).toEqual(c.rec('彐')?.G)
    expect(c.rec('&X-00042;')?.G).toEqual(c.rec('彐')?.G)
    expect(c.rec('{43}')?.G).toEqual(c.rec('⺕')?.G)
    expect(c.rec('&X-00043;')?.G).toEqual(c.rec('⺕')?.G)
    // {20} cuts the right 2 contours of 執, excluding left 幸.
    const zhiRight = c.rec('{20}')
    expect(zhiRight?.G?._part?.contours).toHaveLength(2)
    expect(zhiRight?.G?.b[0]).toBeGreaterThan(400)
    expect(c.rec('&X-00020;')?.G?._part?.contours).toHaveLength(2)
    // Falls back to 丸 when 執 is excluded.
    const fb20 = new Composer(source.store(), { fontStyle, exclude: ['執'] })
    expect(fb20.rec('{20}')?.G).toEqual(fb20.rec('丸')?.G)
  }
  // When a face lacks U+2E95 ⺕ (Woodblock), {43} cuts the bottom contour of 雪.
  const { '⺕': _drop, ...noU2e95Recs } = extra
  const noU2e95 = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...noU2e95Recs })), ...shards('g', Object.entries(noU2e95Recs)) }
  const wbSource = createSource(async k => noU2e95[k] === undefined ? null : new Uint8Array(Buffer.from(noU2e95[k])).buffer)
  await wbSource.ready()
  await wbSource.load(wbSource.filesOf(Object.keys(noU2e95Recs)))
  const wb = new Composer(wbSource.store(), { fontStyle: 'woodblock' })
  const xueBot = wb.rec('{43}')
  expect(xueBot?.G?._part?.contours).toHaveLength(1)
  // Reframed into 彐's em-box so overlay placement matches standalone ⺕.
  expect(xueBot?.G?.b).toEqual(wb.rec('彐')?.G?.b)
})

test('⿺𲋄X lifts the sweeping-floor 半包圍 frame from native 𫗀/𫖿/𫖼', async () => {
  // Synthetic 𫗀 with a single L-shaped sweeping floor contour (left + bottom + upward hook tip) and an inner contour.
  const floorPts = [40, 800, 120, 800, 120, 40, 880, 40, 880, 160, 940, 160, 940, -60, 40, -60]
  const innerPts = [540, 200, 880, 200, 880, 760, 540, 760]
  const hostPart = makePart([
    { ops: commands('MLLLLLLL'), light: floorPts, heavy: floorPts },
    { ops: commands('MLLL'), light: innerPts, heavy: innerPts },
  ])
  const outer = { ...character('𲋄', [[80, -40, 880, 760]]), P: [] }
  const host = { s: '⿺𲋄海', G: { b: hostPart.box, p: [], v: 1, _part: hostPart } }
  const mo = character('末', [[120, -40, 880, 780]])
  const input = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, '𲋄': outer, '𫗀': host, '末': mo })),
    ...shards('g', [['𲋄', outer], ['𫗀', host], ['末', mo]]),
  }
  const source = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  await source.ready()
  await source.load(source.filesOf(['𲋄', '𫗀', '末']))
  source.store().rec('𫗀', true).G._part = hostPart
  const c = new Composer(source.store(), { fontStyle: 'sans' })
  const hooked = c.hookFrame(['⿺', '𲋄', '末'], [0, -120, 1000, 880], true)
  expect(hooked).not.toBeNull()
  // The lifted frame spans the full width (proper 半包圍) and seats 末 above the floor.
  expect(hooked.parts[0].target[2] - hooked.parts[0].target[0]).toBeGreaterThan(800)
  expect(hooked.room[1]).toBeGreaterThan(hooked.parts[0].target[1])
})
