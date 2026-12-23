import { expect, test } from 'bun:test'
import { Composer, parseTree } from '../src/compose.js'
import { componentParts, componentRecord, isComponentForm } from '../src/component-forms.js'
import { hasCustomComponent } from '../src/custom-forms.js'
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
