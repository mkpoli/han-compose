import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const STEM = '\uE000', LEFT = '\uE001', RIGHT = '\uE002'
const T = [[450, 0, 550, 1000], [0, 900, 1000, 1000]]
const INVERTED_T = [[450, 0, 550, 1000], [0, 0, 1000, 100]]
const BARE = [[450, 0, 550, 1000]]
const SQUARE = [[0, 0, 400, 60], [0, 340, 400, 400], [0, 0, 60, 400], [340, 0, 400, 400]]
const WIDE = [[0, 0, 600, 60], [0, 140, 600, 200], [270, 0, 330, 200]]

async function loaded(stem) {
  const records = { [STEM]: character(STEM, stem), [LEFT]: character(LEFT, SQUARE), [RIGHT]: character(RIGHT, WIDE) }
  const input = { ...files, ...shards('g', Object.entries(records)) }
  const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await source.ready()
  await source.load(source.filesOf(Object.keys(records)))
  return source
}

async function composer(stem) {
  const source = await loaded(stem)
  await compose(source, `⿻${STEM}⿰${LEFT}${RIGHT}`, { face: [0, 0, 1000, 1000] })
  return new Composer(source.store(), { face: [0, 0, 1000, 1000], hosted: false })
}

for (const [name, stem, shape] of [
  ['a T', T, 'T'], ['an inverted T', INVERTED_T, '⊥'], ['a bare stem', BARE, '|'],
  ['a cross, roomier under its bar', [[450, 0, 550, 1000], [0, 450, 1000, 550]], 'T'],
  ['two legs (廾)', [[250, 0, 350, 1000], [650, 0, 750, 1000], [0, 600, 1000, 700]], undefined],
  ['山', [[0, 0, 100, 800], [450, 0, 550, 1000], [900, 0, 1000, 800], [0, 0, 1000, 100]], undefined],
  ['a corner', [[0, 0, 100, 1000], [0, 900, 1000, 1000]], undefined],
]) test(`the space beside ${name} opens as ${shape}`, async () => {
  const c = await composer(stem)
  expect(c.stemRooms(STEM, c.face)?.shape).toBe(shape)
})

for (const [stem, seated] of [
  [T, ['⿸', ['⿹', STEM, LEFT], RIGHT]],
  [INVERTED_T, ['⿺', ['⿽', STEM, LEFT], RIGHT]],
  [BARE, ['⿲', LEFT, STEM, RIGHT]],
]) test(`⿻ over ${seated[0]} draws as its halves seated`, async () => {
  const c = await composer(stem)
  const pair = ['⿰', LEFT, RIGHT]
  expect(c.stemSeated([STEM, pair], c.face)).toEqual(seated)
  expect(c.stemSeated([pair, STEM], c.face)).toEqual(seated)
  const source = await loaded(stem)
  const spelled = (await compose(source, seated.flat(2).join(''), { face: [0, 0, 1000, 1000] })).d
  for (const overlay of [`⿻${STEM}⿰${LEFT}${RIGHT}`, `⿻⿰${LEFT}${RIGHT}${STEM}`])
    expect((await compose(source, overlay, { face: [0, 0, 1000, 1000] })).d).toBe(spelled)
})

test('an overlay of other operands is not seated', async () => {
  const c = await composer(T)
  expect(c.stemSeated([STEM, ['⿱', LEFT, RIGHT]], c.face)).toBeNull()
  expect(c.stemSeated([STEM, LEFT], c.face)).toBeNull()
  const noted = Object.assign(['⿰', LEFT, RIGHT], { note: '[1:]' })
  expect(c.stemSeated([STEM, noted], c.face)).toBeNull()
})
