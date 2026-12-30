import { afterAll, beforeEach, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { addCutForms, componentDrawing, isComponentForm } from '../src/component-forms.js'
import { hasCustomComponent, resetCustomForms, spellKanaComponents } from '../src/custom-forms.js'
import { EM_BOX } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { sourceFor, traitsOf } from '../src/source.js'
import componentDonors from './fixtures/chain-component-donors.json' with { type: 'json' }
import sansChains from './fixtures/sans-chain-turns.json' with { type: 'json' }
import { character, constants, files, records, shards } from './fixtures/small-export.js'

const data = JSON.parse(gunzipSync(readFileSync(new URL('../data/custom-forms.json.gz', import.meta.url))).toString('utf8'))
// &CDP-8958; is 冐 without ⺜ in both faces; #(-𠃍㇉) has a form written by hand.
const ENTITY = '&CDP-8958;'

beforeEach(() => resetCustomForms())
afterAll(() => resetCustomForms())

it('names the sequences that call for the cut forms', () => {
  for (const text of ['⿰木&CDP-8958;', '⿱#(丿𠃊)卩', '⿰亻&X-00011;', '⿱&X-00067;灬', '⿰木&X-00033;']) expect(hasCustomComponent(text)).toBe(true)
  // A numbered component has its own forms, a chain the grammar names is a character, and an entity
  // spelled another way or answered by the bundled variant forms is no CHISE cut: none of them asks for the file.
  for (const text of ['⿰木口', '木', '⿱丿乚', '⿰亻{53}', '⿰亻&VR-5E7A-03;', '⿰亻&GW-u5e7a-g;', '⿰亻#(H)', '⿰亻&#x4E00;']) expect(hasCustomComponent(text)).toBe(false)
  expect(traitsOf('⿰木&CDP-8958;').custom).toBe(true)
  expect(traitsOf('⿰木&X-00033;').custom).toBe(true)
  expect(traitsOf('⿰木口').custom).toBe(false)
})

it('draws a component no code point names from the form cut for it', async () => {
  expect(data.format).toBe('han-compose/custom-forms')
  expect(data.version).toBe(2)
  expect(isComponentForm(ENTITY, 'sans')).toBe(false)
  const handWritten = componentDrawing('#(-𠃍㇉)', 'sans')?.d
  addCutForms(data)
  for (const style of ['sans', 'serif']) {
    expect(isComponentForm(ENTITY, style)).toBe(true)
    expect(componentDrawing(ENTITY, style)?.d).toMatch(/^M/)
  }
  // Kaisho and Fangsong draw only their own forms; a Sans-only form never leaks into them, and a form written by hand is not replaced.
  const sansOnly = Object.keys(data.forms.sans).find(k => !data.forms['pen-writing']?.[k] && !Object.values(data.aliases ?? {}).includes(k))
  expect(sansOnly).toBeDefined()
  expect(isComponentForm(sansOnly, 'pen-writing')).toBe(false)
  expect(componentDrawing('#(-𠃍㇉)', 'sans')?.d).toBe(handWritten)
  const source = createSource(async name => files[name] === undefined ? null : new Uint8Array(Buffer.from(files[name])).buffer)
  const { parts } = await compose(source, `⿰木${ENTITY}`, { fontStyle: 'sans' })
  expect(parts.some(part => part.origin === `${data.forms.sans[ENTITY].face}: ${ENTITY}, cut from ${data.forms.sans[ENTITY].from}`)).toBe(true)
  resetCustomForms()
  expect(isComponentForm(ENTITY, 'sans')).toBe(false)
  expect(componentDrawing('#(-𠃍㇉)', 'sans')?.d).toBe(handWritten)
})

it('draws what it can when the cut forms cannot be read, and asks again next time', async () => {
  const { customFormsSource } = await import('../src/custom-forms.js')
  let calls = 0
  const failing = customFormsSource({ load: async () => { calls++; return {} } })
  await failing.ready()
  const again = customFormsSource({ load: async () => { calls++; throw new Error('offline') } })
  await again.ready()
  expect(calls).toBe(2)
})

it('serves each component host cuts by place, as an export serves an encoded component', async () => {
  const { customFormsSource } = await import('../src/custom-forms.js')
  const { createSource } = await import('../src/loader.js')
  const { files } = await import('./fixtures/small-export.js')
  const fallback = createSource(async name => files[name] === undefined ? null : new Uint8Array(Buffer.from(files[name])).buffer)
  const source = customFormsSource({ fallback, load: async () => data, style: 'sans' })
  await source.ready()
  const store = source.store()
  const places = store.places(ENTITY)
  expect(places).toEqual(Object.keys(data.hosts.sans[ENTITY]))
  const [first] = store.hosts(ENTITY, places[0])
  // Flattened as the export's entries are: the cut's box and outlines beside the host.
  expect(first.c).toBe(true)
  expect(first.h).toBe(data.hosts.sans[ENTITY][places[0]][0].h)
  expect(first.b).toHaveLength(4)
  expect(first.p.length).toBeGreaterThan(0)
  // The layout reads the component's usual boxes and shape from its form's record.
  const { componentRecord } = await import('../src/component-forms.js')
  expect(componentRecord(ENTITY, 'sans').u[places[0]][2]).toBe(data.hosts.sans[ENTITY][places[0]].length)
  expect(componentRecord(ENTITY, 'sans').f).toHaveLength(71)
})

it('draws a description that names one through the source a page asks for', async () => {
  // The source of such a description is the cut forms over the rest: it names the model files of
  // what is beneath, which a description with an operator asks every source for.
  const base = 'https://example.org/export/'
  const fetch = async url => { const file = files[String(url).slice(base.length)]; return file === undefined ? new Response('', { status: 404 }) : new Response(file) }
  const text = `⿰木${ENTITY}`
  const drawn = await compose(sourceFor(text, { base, fetch }), text, { fontStyle: 'sans' })
  expect(drawn.parts.length).toBeGreaterThan(1)
  const { customFormsSource } = await import('../src/custom-forms.js')
  expect(customFormsSource({ load: async () => data }).modelFiles()).toEqual([])
  expect(customFormsSource({ load: async () => data, fallback: { modelFiles: () => ['identity'] } }).modelFiles()).toEqual(['identity'])
})

it('prefers the selected face’s 之 over a cached Plangothic cut on the public source path', async () => {
  const key = '#(㇇乀)'
  const options = { fontStyle: 'sans', read: async () => data }
  const fallback = await compose(sourceFor(key, { ...options, bundled: true }), key)
  expect(fallback.origins).toEqual(['Plangothic P2: #(㇇乀), cut from 𱦍'])

  // Noto Sans CJK JP 2.004 (SIL OFL 1.1), as encoded by format 7.
  const fixture = { ...files, ...shards('g', Object.entries({ ...records, 之: { G: sansChains.之 } })) }
  const exported = createSource(async name => fixture[name] === undefined ? null : new Uint8Array(Buffer.from(fixture[name])).buffer)
  const native = await compose(sourceFor(key, { ...options, exported }), key)
  expect(native.origins).toEqual(['chain #(㇇乀), cut from 之'])
  expect(native.d).not.toBe(fallback.d)
})

it('prefers the native flat turn of 乐 inside a printed row or enclosure', async () => {
  const turn = '#(丿𠃊)', origin = 'chain #(丿𠃊), cut from 乐'
  const fixture = { ...files, ...shards('g', Object.entries({ ...records, 乐: { G: componentDonors.sans.乐 } })) }
  const exported = createSource(async name => fixture[name] === undefined ? null : new Uint8Array(Buffer.from(fixture[name])).buffer)
  for (const ids of ['⿰' + turn + '木', '⿸' + turn + '木']) {
    const source = sourceFor(ids, { fontStyle: 'sans', read: async () => data, exported })
    const drawn = await compose(source, ids)
    expect(drawn.origins).toContain(origin)
    const fallback = await compose(source, ids, { exclude: ['乐'] })
    expect(fallback.origins).toContain('Noto Sans CJK JP: #(丿𠃊), cut from 卬')
  }
})

it('resolves hosted &X-NNNNN; entities directly to their cut forms and positional hosts', async () => {
  addCutForms(data)
  expect(data.aliases['&X-00033;']).toBe('&CDP-8DDF;')
  expect(data.aliases['&X-00067;']).toBe('&CDP-88D4;')
  expect(data.forms.sans['&X-00004;']?.from).toBe('䝉')
  expect(data.aliases['{4}']).toBe('&X-00004;')
  for (const entity of ['&X-00004;', '&X-00033;', '&X-00067;']) {
    expect(isComponentForm(entity, 'sans')).toBe(true)
    expect(componentDrawing(entity, 'sans')?.d).toMatch(/^M/)
  }
  const { customFormsSource } = await import('../src/custom-forms.js')
  const source = customFormsSource({ load: async () => data, style: 'sans' })
  await source.ready()
  const store = source.store()
  expect(store.places('&X-00033;')).toEqual(store.places('&CDP-8DDF;'))
  expect(store.hosts('&X-00033;', store.places('&X-00033;')[0]).length).toBeGreaterThan(0)
  const base = 'https://example.org/export/'
  const fetch = async url => { const file = files[String(url).slice(base.length)]; return file === undefined ? new Response('', { status: 404 }) : new Response(file) }
  const drawn = await compose(sourceFor('⿰木&X-00033;', { base, fetch, read: async () => data }), '⿰木&X-00033;', { fontStyle: 'sans' })
  expect(drawn.parts.length).toBeGreaterThan(1)
})

it('does not register IDS descriptions from custom-forms aliases as component forms', () => {
  expect(data.aliases['⿱囪心']).toBeUndefined()
  addCutForms({ forms: { sans: { [ENTITY]: data.forms.sans[ENTITY] } }, aliases: { '⿱囪心': ENTITY } })
  expect(isComponentForm('⿱囪心', 'sans')).toBe(false)
})

it('ignores stale in-flight loads and reloads existing sources after resetCustomForms', async () => {
  const { customFormsSource } = await import('../src/custom-forms.js')
  let release
  const stale = customFormsSource({ load: () => new Promise(resolve => { release = resolve }) })
  const pending = stale.ready()
  resetCustomForms()
  release(data)
  await pending
  expect(isComponentForm(ENTITY, 'sans')).toBe(false)

  let loads = 0
  const reusable = customFormsSource({ load: async () => { loads++; return data }, style: 'sans' })
  await reusable.ready()
  expect(loads).toBe(1)
  expect(isComponentForm(ENTITY, 'sans')).toBe(true)
  resetCustomForms()
  expect(isComponentForm(ENTITY, 'sans')).toBe(false)
  await reusable.ready()
  expect(loads).toBe(2)
  expect(isComponentForm(ENTITY, 'sans')).toBe(true)
})

it('draws ㇯业一 and &X-00004; from each face’s own cut across all six styles', () => {
  addCutForms(data)
  const styles = ['sans', 'serif', 'woodblock', 'regular', 'fangsong', 'pen-writing']
  for (const style of styles) {
    expect(isComponentForm('㇯业一', style)).toBe(true)
    expect(componentDrawing('㇯业一', style)?.d).toMatch(/^M/)
    expect(isComponentForm('&X-00004;', style)).toBe(true)
    expect(componentDrawing('&X-00004;', style)?.d).toMatch(/^M/)
  }
  // Distinct per-face outlines: non-Sans faces never inherit Sans cuts.
  const sansX4 = componentDrawing('&X-00004;', 'sans')?.d
  for (const style of styles.slice(1)) {
    expect(componentDrawing('&X-00004;', style)?.d).not.toBe(sansX4)
  }
})

it('lifts formerly serif-only forms into native cuts across multiple faces', () => {
  addCutForms(data)
  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'pen-writing']) {
    expect(isComponentForm('&CDP-8CAB;', style)).toBe(true)
    expect(componentDrawing('&CDP-8CAB;', style)?.d).toMatch(/^M/)
  }
  const serifCab = componentDrawing('&CDP-8CAB;', 'serif')?.d
  expect(componentDrawing('&CDP-8CAB;', 'sans')?.d).not.toBe(serifCab)
  for (const style of ['sans', 'serif', 'regular', 'pen-writing']) {
    expect(isComponentForm('&AJ1-18056;', style)).toBe(true)
    expect(componentDrawing('&AJ1-18056;', style)?.d).toMatch(/^M/)
  }
})

it('spells a kana zi.tools names a component by as that component where the component is written', () => {
  // リ is the left of 帅 帰 归 (X-00049), drawn down the whole left of them.
  expect(spellKanaComponents('⿰リ帚')).toBe('⿰&CDP-8968;帚')
  expect(spellKanaComponents('⿱⿰リ巾口')).toBe('⿱⿰&CDP-8968;巾口')
  // ユ is the top of 侯 候 叏 (X-00014), コ the top right of 叚 (X-00050), ス what 辶 surrounds
  // in 𲅋 (X-00813).
  expect(spellKanaComponents('⿰亻⿱ユ矢')).toBe('⿰亻⿱&CDP-8BC8;矢')
  expect(spellKanaComponents('⿱ユ又')).toBe('⿱&CDP-8BC8;又')
  expect(spellKanaComponents('⿱コ又')).toBe('⿱&CDP-8C78;又')
  expect(spellKanaComponents('⿺辶ス')).toBe('⿺辶&CDP-89E1;')
  expect(hasCustomComponent('⿰リ帚')).toBe(true)
  expect(hasCustomComponent('⿰亻⿱ユ矢')).toBe(true)
  // Where its hosts never write the component, beside no Han part, the kana stays.
  for (const text of ['⿰帚リ', '⿰木コ', '⿰木ス', '⿱コト', '⿰⿱コト帚', '⿰⿱リト帚', '⿰イリ', 'リ']) {
    expect(spellKanaComponents(text)).toBe(text)
    expect(hasCustomComponent(text)).toBe(false)
  }
})

it('keeps a kana where the face has no cut for the component it names', async () => {
  expect(spellKanaComponents('⿰リ帚', 'regular')).toBe('⿰リ帚')
  expect(spellKanaComponents('⿱ユ又', 'serif')).toBe('⿱ユ又')
  expect(spellKanaComponents('⿱ユ又', 'regular')).toBe('⿱&CDP-8BC8;又')
  expect(spellKanaComponents('⿱コ又', 'regular')).toBe('⿱コ又')
  expect(spellKanaComponents('⿱コ又', 'serif')).toBe('⿱&CDP-8C78;又')
  expect(spellKanaComponents('⿺辶ス', 'regular')).toBe('⿺辶ス')
  expect(spellKanaComponents('⿺辶ス', 'serif')).toBe('⿺辶&CDP-89E1;')
  // A face without the cut draws the kana itself beside the Han part.
  addCutForms(data)
  const shape = character('kana', [[120, 0, 880, 800]])
  const input = { ...files, ...shards('g', [['木', records.木], ['リ', shape], ['ユ', shape], ['コ', shape], ['ス', shape]]) }
  const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  for (const style of ['sans', 'serif', 'regular', 'fangsong', 'pen-writing', 'woodblock']) {
    for (const text of ['⿰リ木', '⿱ユ木', '⿱コ木', '⿺木ス']) {
      expect((await compose(source, text, { fontStyle: style })).d).toMatch(/^M/)
    }
  }
})

it('places a cut across the row at the centre its recorded box gives it', async () => {
  const entry = structuredClone(data.forms.sans['&CDP-88D7;'])
  entry.g = [[['MLLL', [0, 0, 100, 0, 100, 100, 0, 100]]]]
  entry.record = { ...entry.record, u: { L: [[400, 480, 600, 680], [0, 0, 0, 0], 1] }, P: ['L'] }
  addCutForms({ forms: { sans: { '&CDP-88D7;': entry } }, aliases: {} })
  const input = { ...files, ...shards('g', [['口', records.口]]) }
  const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  const { parts } = await compose(source, '⿰&CDP-88D7;口', { fontStyle: 'sans' })
  const cut = parts.find(part => part.origin.includes('&CDP-88D7;'))
  expect(cut).toBeDefined()
  // The face centre is 379.28; a record box centred at y 580 sits 200/1000 of the em above the
  // em centre 380, which lifts the cut by that share of the cell height.
  const centre = (constants.face[1] + constants.face[3]) / 2
  const span = constants.face[3] - constants.face[1]
  const expected = centre + (580 - (EM_BOX[1] + EM_BOX[3]) / 2) / (EM_BOX[3] - EM_BOX[1]) * span
  expect(880 - cut.box[1] - cut.box[3] / 2).toBeCloseTo(expected, 1)
})

it('a layout loaded after the source is ready reaches the drawing', async () => {
  const { customFormsSource } = await import('../src/custom-forms.js')
  let layout = null
  const missing = new Set()
  const fallback = { manifest: { constants: {}, spelled: [] }, ready: async () => {}, get layout() { return layout },
    store: () => ({ manifest: null, missing, get layout() { if (!layout) missing.add('layout.json'); return layout } }) }
  const source = customFormsSource({ fallback, load: async () => data, style: 'sans' })
  await source.ready()
  expect(source.store().layout).toBeNull()
  expect([...missing]).toEqual(['layout.json'])
  layout = { ops: ['⿱'] }
  expect(source.layout).toBe(layout)
  expect(source.store().layout).toBe(layout)
})
