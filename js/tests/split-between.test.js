import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { files, shards } from './fixtures/small-export.js'

const SEQUENCES = { 林: '⿰木𬺰', 排: '⿰扌非', 早: '⿱日十', 好: '⿰女子', 墨: '⿱黒土', 厘: '⿸厂里', 礼: '⿰礻乚', 勹: '⿰㇒𠃌', 厂: '⿱一丿', 匕: '⿺乚丿', 道: '⿺辶首' }
const PLACES = { 礼: ['⿺0'] }
const CHARS = '木口日十女子土黒厂里礻乚丿一㇒𠃌排扌非早好墨厘礼勹匕林道辶首'

const fixture = (places = PLACES) => {
  const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
  const extra = shards('g', [...CHARS].map((ch, i) => [ch, {
    k: ch, G: { v: 1, b: [100, 0, 300 + i, 800], p: [['MLLL', int16([400, 0, 1200 + 4 * i, 0, 1200 + 4 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
    ink: 2000, nl: 1, o: 1, ...(SEQUENCES[ch] ? { s: SEQUENCES[ch] } : {}), ...(places[ch] ? { P: places[ch] } : {}),
  }]))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}
const inkOnly = drawing => ({ ...drawing, parts: drawing.parts.map(({ leaf: _leaf, ...part }) => part) })

const cases = [
  ['⿴排', '⿲扌{inner}非'], ['⿴墨', '⿳黒{inner}土'], ['⿸早', '⿱日⿰十{inner}'],
  ['⿸排', '⿰扌⿱非{inner}'], ['⿹好', '⿰⿱女{inner}子'], ['⿷厘', '⿸厂⿱{inner}里'], ['⿺道', '⿺辶⿰首{inner}'],
]

it('stands an enclosed part between the parts of its enclosing character', async () => {
  const source = fixture()
  for (const [prefix, layout] of cases) for (const inner of ['木', '⬚', '⿱木⬚']) {
    const text = prefix + inner, explicit = layout.replace('{inner}', inner)
    for (const separate of [false, true])
      expect(inkOnly(await compose(source, text, { separate }))).toEqual(inkOnly(await compose(source, explicit, { separate })))
    // The enclosing character stays one editable leaf, before what it encloses.
    const leaves = await sketch(source, text)
    const inside = (await sketch(source, explicit)).length - 2
    expect(leaves).toHaveLength(1 + inside)
    expect(leaves.filter(leaf => leaf.empty)).toHaveLength(inner.includes('⬚') ? 1 : 0)
    const drawing = await compose(source, text, { separate: true })
    const groups = groupParts(drawing.parts, leaves)
    expect(groups).not.toBeNull()
    expect(drawing.parts.filter(part => part.leaf === 0)).toHaveLength(2)
  }
})

it('keeps frames, attested enclosures and other operators as they are', async () => {
  const source = fixture()
  await compose(source, '⿴排木')
  const c = new Composer(source.store())
  // Strokes spell a frame; 礼 is written round other characters; 木 has no sequence.
  for (const text of ['⿹勹木', '⿸厂木', '⿺匕木', '⿵排木', '⿺礼木', '⿺好木', '⿴木口', '⿴⿰扌非木'])
    expect(c.splitEnclosure(c.parse(text))).toBeNull()
  // A numbered pocket is placed by its number, and 𬺰 has neither glyph nor sequence here.
  expect(c.splitBetween(c.parse('⿴[1]排木'))).toBeNull()
  await compose(source, '⿴好木')
  const undrawable = new Composer(source.store())
  expect(undrawable.splitBetween(undrawable.parse('⿹好木'))).not.toBeNull()
  expect(undrawable.splitBetween(undrawable.parse('⿴林木'))).toBeNull()
  expect(c.splitEnclosure(c.parse('⿴排木'))).toEqual({ tree: ['⿲', '扌', '木', '非'], innerIndex: 1 })

  const written = fixture({ ...PLACES, 好: ['⿹0'], 早: ['⿸0'], 道: ['⿺0'] })
  for (const text of ['⿹好木', '⿸早木', '⿺道木']) await compose(written, text)
  const held = new Composer(written.store())
  for (const text of ['⿹好木', '⿸早木', '⿺道木']) expect(held.splitEnclosure(held.parse(text))).toBeNull()
})

it('holds the part in a right half that is a frame', async () => {
  const written = { 疒: ['⿸0'], 㕧: ['⿸0'], 倝: ['⿸0'] }
  const spelled = { 扩: '⿰扌广', 疒: '⿰冫广', 㕧: '⿰口尸', 垟: '⿰土羊', 倝: '⿰𠦝人' }
  const source = fixture()
  await compose(source, '⿴排木')
  const c = Object.assign(new Composer(source.store()), { sequenceOf: ch => spelled[ch] ?? null, drawnGlyph: () => ({}) })
  c.data = { places: ch => written[ch] ?? [] }
  const split = node => c.splitBetween(node)
  expect(split(['⿸', '扩', '木'])).toEqual({ tree: ['⿰', '扌', ['⿸', '广', '木']], innerIndex: 2 })
  expect(split(['⿸', '㕧', '毛'])?.tree).toEqual(['⿰', '口', ['⿸', '尸', '毛']])
  // 疒 is a frame of its own, however it is spelled, and characters are written round 倝.
  expect(split(['⿸', '疒', '木'])).toBeNull()
  expect(split(['⿸', '倝', '羽'])).toBeNull()
  // Any other right half stands above the part.
  expect(split(['⿸', '垟', '工'])?.tree).toEqual(['⿰', '土', ['⿱', '羊', '工']])
  // A spelled-out right half (e.g. 𰮤 = ⿰月⿻丷夫) folds to its named arch component (龹).
  const srcWithArch = createSource(async name => {
    const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
    const extra = shards('g', [
      ['𰮤', { k: '𰮤', G: { v: 1, b: [100, 0, 900, 800], p: [['MLLL', int16([400, 0, 3600, 0, 3600, 3200, 400, 3200]), int16(Array(8).fill(0))]] }, ink: 2000, nl: 1, o: 1, s: '⿰月⿻丷夫' }],
      ['月', { k: '月', G: { v: 1, b: [100, 0, 350, 800], p: [['MLLL', int16([400, 0, 1400, 0, 1400, 3200, 400, 3200]), int16(Array(8).fill(0))]] }, ink: 1000, nl: 1, o: 1 }],
      ['龹', { k: '龹', G: { v: 1, b: [100, 0, 600, 600], p: [['MLLL', int16([400, 0, 2400, 0, 2400, 2400, 400, 2400]), int16(Array(8).fill(0))]] }, ink: 1000, nl: 1, o: 1, s: '⿻丷夫' }],
      ['米', { k: '米', G: { v: 1, b: [100, 0, 600, 600], p: [['MLLL', int16([400, 0, 2400, 0, 2400, 2400, 400, 2400]), int16(Array(8).fill(0))]] }, ink: 1000, nl: 1, o: 1 }],
    ])
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
  await compose(srcWithArch, '𰮤')
  await compose(srcWithArch, '月')
  await compose(srcWithArch, '龹')
  await compose(srcWithArch, '米')
  const archComposer = new Composer(srcWithArch.store())
  expect(archComposer.splitBetween(['⿸', '𰮤', '米'])?.tree).toEqual(['⿰', '月', ['⿱', '龹', '米']])
})
