import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const FORM = '巷\u{E0104}'
const own = {
  共: character('共', [[100, 0, 900, 700]]),
  㔾: character('㔾', [[200, 0, 800, 800]]),
  石: character('石', [[100, 0, 900, 750]]),
  巷: character('巷', [[100, 0, 900, 300], [100, 400, 900, 800]]),
}

/** A source of `entries` beside the fixture's own characters. @param {Record<string, any>} entries */
const source = entries => {
  const map = { ...files, ...shards('g', Object.entries({ ...records, ...entries })) }
  return createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
}
const draw = async (entries, text, options = {}) => (await compose(source(entries), text, { fontStyle: 'fangsong', ...options })).parts

it('draws a part with a selector the face lacks from the components of its form', async () => {
  expect((await draw(own, `⿰石${FORM}`)).map(p => p.origin)).toEqual(['glyph 石', 'glyph 共', 'glyph 㔾'])
  expect((await draw(own, FORM)).map(p => p.d)).toEqual((await draw(own, '⿱共㔾', { exclude: ['巷'] })).map(p => p.d))
})

it('keeps the glyph a face has for the form', async () => {
  const parts = await draw({ ...own, [FORM]: character(FORM, [[300, 0, 700, 800]]) }, FORM)
  expect(parts).toHaveLength(1)
  expect(parts[0].origin).toBe(`glyph ${FORM}`)
})

it('refuses a form it has no sequence for instead of drawing the plain character', async () => {
  await expect(draw(own, '⿰石巷\u{E0102}')).rejects.toThrow('No glyph or sequence draws 巷\u{E0102}.')
})

it('counts the pieces of a form as the one operand they draw in separate parts', async () => {
  const labels = async text => (await draw(own, text, { separate: true })).map(p => p.leaf)
  expect(await labels(`⿲石${FORM}石`)).toEqual([0, 1, 1, 2])
})

it('draws the form in the face\'s own strokes where only another typeface has its glyph', async () => {
  const other = character(FORM, [[300, 0, 700, 800]])
  const parts = await draw({ ...own, [FORM]: { ...other, G: { ...other.G, v: 0 } } }, FORM)
  expect(parts.map(p => p.d)).toEqual((await draw(own, FORM)).map(p => p.d))
})

it('composes a form whose sequence also names the plain character', async () => {
  const named = { ...own, 巷: { ...own.巷, s: '⿱共㔾' }, '⿱共㔾': { e: '巷' } }
  expect((await draw(named, '⿱共㔾')).map(p => p.origin)).toEqual(['glyph 巷'])
  for (const separate of [false, true]) {
    const parts = await draw(named, `⿰石${FORM}`, { separate })
    expect(parts.map(p => p.origin)).toEqual(['glyph 石', 'glyph 共', 'glyph 㔾'])
  }
})

it('refuses a form in a brush style that has only a Sans outline for one of its parts', async () => {
  const bundled = { ...own.㔾, G: { ...own.㔾.G, v: 0 } }
  const parts = fontStyle => draw({ ...own, 㔾: bundled }, FORM, { fontStyle })
  await expect(parts('woodblock')).rejects.toThrow(`No glyph or sequence draws ${FORM}.`)
  expect(await parts('sans')).toHaveLength(2)
})

it('keeps the glyph of a described neighbour where the face has its own glyph of the form', async () => {
  const entries = { ...own, 巷: { ...own.巷, s: '⿱共㔾' }, '⿱共㔾': { e: '巷' }, [FORM]: character(FORM, [[300, 0, 700, 800]]) }
  expect((await draw(entries, `⿰${FORM}⿱共㔾`)).map(p => p.origin)).toEqual([`glyph ${FORM}`, 'glyph 巷'])
})

it('draws the part next to a form as large as next to the plain character', async () => {
  const stone = async text => (await draw(own, text)).find(p => p.origin.endsWith('石'))?.d
  for (const op of ['⿰石_', '⿰_石', '⿱石_', '⿱_石']) {
    const plain = await stone(op.replace('_', '巷'))
    expect(plain).toBeString()
    expect(await stone(op.replace('_', FORM))).toBe(plain)
  }
})

it('refuses a frame with a Sans outline in it, whether written out or whole', async () => {
  const box = (ch, v) => { const entry = character(ch, [[100, 100, 900, 900]]); return v === 0 ? { ...entry, G: { ...entry.G, v } } : entry }
  const entries = { 凶: box('凶'), 又: box('又', 0), 凵: character('凵', [[0, 0, 100, 800], [0, 0, 900, 100], [800, 0, 900, 800]]) }
  const described = { ...entries, 又: { ...entries.又, s: '⿰木口' } }
  const undrawable = { ...entries, 又: { ...entries.又, s: '⿰甲乙' } }
  const nested = { ...entries, 又: { s: '⿰木甲' }, 甲: { ...box('甲', 0), s: '⿰乙丙' } }
  for (const separate of [false, true]) {
    for (const [held, fontStyle] of [[nested, 'fangsong'], [nested, 'woodblock'], [entries, 'woodblock'], [described, 'woodblock'], [undrawable, 'woodblock'], [entries, 'fangsong'], [undrawable, 'fangsong']])
      await expect(draw(held, '凶\u{E0102}', { fontStyle, separate })).rejects.toThrow('No glyph or sequence draws')
    // Fangsong draws the part from its sequence, in its own strokes.
    expect((await draw(described, '凶\u{E0102}', { separate })).map(p => p.origin)).toEqual(['glyph 凵', 'glyph 木', 'glyph 口'])
  }
})

it('draws a form as if it had no sequence in a style that shows another shape', async () => {
  const form = '舀\u{E0105}', part = ch => character(ch, [[100, 100, 900, 900]])
  const entries = { 舀: part('舀'), '⺤': part('⺤'), 𦥑: part('𦥑') }
  await expect(draw(entries, form, { fontStyle: 'serif' })).rejects.toThrow(`No glyph or sequence draws ${form}.`)
  expect(await draw(entries, form, { fontStyle: 'sans' })).toHaveLength(2)
})

it('leaves an excluded form undrawn', async () => {
  await expect(draw(own, `⿰石${FORM}`, { exclude: [FORM] })).rejects.toThrow(`No glyph or sequence draws ${FORM}.`)
})

it('lays a frame round a form as round the plain character', async () => {
  const entries = { ...own, 門: character('門', [[0, 0, 80, 1000], [920, 0, 1000, 1000], [80, 900, 920, 1000]]) }
  const frame = async text => (await draw(entries, text)).find(p => p.origin.endsWith('門'))?.d
  expect(await frame(`⿵門${FORM}`)).toBe(await frame('⿵門巷'))
})

it('keeps a fallback glyph where the sequence would make two forms of one character alike', async () => {
  const form = '荂\u{E0103}', glyph = character(form, [[300, 0, 700, 800]])
  const entries = { ...own, '⺿': character('⺿', [[100, 600, 900, 800]]), 夸: character('夸', [[100, 0, 900, 600]]) }
  const origins = async held => (await draw(held, `⿰石${form}`)).map(p => p.origin)
  expect(await origins({ ...entries, [form]: { ...glyph, G: { ...glyph.G, v: 0 } } })).toEqual(['glyph 石', `glyph ${form}`])
  expect(await origins(entries)).toEqual(['glyph 石', 'Zhuque Fangsong: ⺿', 'glyph 夸'])
})
