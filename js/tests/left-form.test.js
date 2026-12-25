// A form written only at the left of a character (𧾷, 扌) has no foot for ⿺ to hold a part on.
import { expect, test } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const added = {
  𧾷: character('𧾷', [[100, 500, 500, 560], [100, 740, 500, 800], [270, 100, 330, 500], [50, 60, 560, 120]]),
  足: character('足', [[100, 500, 800, 560], [100, 740, 800, 800], [270, 100, 330, 500], [50, 0, 950, 60]]),
}
const input = { ...files, ...shards('g', Object.entries({ ...records, ...added })) }
const source = () => createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)

test('𧾷 stands beside the part ⿺ gives it, whole or inside a stack', async () => {
  for (const separate of [false, true]) for (const [held, beside] of [['⿺𧾷木', '⿰𧾷木'], ['⿱⿺𧾷木口', '⿱⿰𧾷木口']]) {
    expect((await compose(source(), held, { separate })).d).toBe((await compose(source(), beside, { separate })).d)
  }
})

test('足, which sweeps under a part, still holds it', async () => {
  expect((await compose(source(), '⿺足木')).d).not.toBe((await compose(source(), '⿰足木')).d)
})
