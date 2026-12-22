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

test('{88} resolves to native 亼 across all styles instead of BabelStone Serif fallback', async () => {
  for (const style of ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']) {
    expect(componentRecord('{88}', style)?.G).toBeUndefined()
  }
  const ji = character('亼', [[100, 400, 900, 800], [200, 300, 800, 380]])
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, 亼: ji })), ...shards('g', [['亼', ji]]) }
  const source = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  await source.ready()
  await source.load(source.filesOf(['亼']))
  for (const fontStyle of ['sans', 'serif', 'regular', 'fangsong', 'woodblock', 'pen-writing']) {
    const c = new Composer(source.store(), { fontStyle })
    const rec = c.rec('{88}')
    expect(rec?.G).toBeDefined()
    expect(rec?.G).toEqual(c.rec('亼')?.G)
  }
})
