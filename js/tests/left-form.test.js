// A form written only at the left of a character (𧾷, 扌) has no foot for ⿺ to hold a part on.
import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const added = {
  𧾷: character('𧾷', [[100, 500, 500, 560], [100, 740, 500, 800], [270, 100, 330, 500], [50, 60, 560, 120]]),
  足: character('足', [[100, 500, 800, 560], [100, 740, 800, 800], [270, 100, 330, 500], [50, 0, 950, 60]]),
}
const input = { ...files, ...shards('g', Object.entries({ ...records, ...added, 丶: character('丶', [[300, 200, 700, 800]]) })) }
const source = () => createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)

test('𧾷 stands beside the part ⿺ gives it, alone, inside a stack or a row, and with a dot', async () => {
  for (const separate of [false, true]) for (const [held, beside] of [['⿺𧾷木', '⿰𧾷木'], ['⿱⿺𧾷木口', '⿱⿰𧾷木口'], ['⿰口⿺𧾷木', '⿰口⿰𧾷木'], ['⿺𧾷丶', '⿰𧾷丶']]) {
    expect((await compose(source(), held, { separate })).d).toBe((await compose(source(), beside, { separate })).d)
  }
})

test('足, which sweeps under a part, still holds it', async () => {
  expect((await compose(source(), '⿺足木')).d).not.toBe((await compose(source(), '⿰足木')).d)
})

test('the sketch of its boxes agrees', async () => {
  const boxes = async text => {
    const from = source()
    await compose(from, text)
    return new Composer(from.store()).sketch(text).map(leaf => leaf.box)
  }
  expect(await boxes('⿺𧾷木')).toEqual(await boxes('⿰𧾷木'))
})
