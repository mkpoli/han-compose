import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { stretchOf } from '../src/geometry.js'
import { character, files, records, shards } from './fixtures/small-export.js'

it('takes the closest cut the predicted box does not stretch too far', async () => {
  // 夭 under 竹 fills the lower three quarters of 笑; beside 口 in 㗛 the same 夭 is half as wide.
  const whole = character('笑', [[41, -117, 960, 630], [41, 660, 960, 880]])
  const nested = character('㗛', [[290, -118, 962, 616], [290, 660, 962, 880], [40, 200, 250, 600]])
  const input = { ...files, ...shards('g', Object.entries({ ...records, 笑: whole, 㗛: nested, 𡗗: character('𡗗', [[40, 140, 970, 880]]), 夭: character('夭', [[60, -100, 940, 800]]) })) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '⿱𡗗夭', { fontStyle: 'woodblock' })
  for (const ch of ['笑', '㗛']) await compose(src, ch, { fontStyle: 'woodblock' })
  const hosts = [
    { h: '笑', k: [0], b: [41, -117, 960, 630], op: '⿱', i: 1, s: ['𥫗'], ok: ['𥫗'], si: 4372, d: 0, j: 1, v: 1, wh: 1 },
    { h: '㗛', k: [0], b: [290, -118, 962, 616], op: '⿱', i: 1, s: ['𥫗'], ok: ['𥫗'], si: 4372, d: 1, j: 1, v: 1 },
  ]
  // The exclusion keeps the face's own 夭 from standing in for a cut.
  const composer = new Composer(src.store(), { fontStyle: 'woodblock', exclude: ['夭'] })
  composer.hostsOf = (written, place) => written === '夭' && place === 'B' ? hosts : []
  const box = [63, -124, 939, 405]
  // Ranked by nearness to the box, the nested cut leads although the box stretches it past the limit.
  const ranked = composer.ranked('⿱', 1, '夭', ['𡗗'], box, true)
  expect(ranked[0][1].record.h).toBe('㗛')
  expect(stretchOf(ranked[0][1].piece.box, box)).toBeGreaterThan(composer.C.STRETCH)
  expect(composer.host('⿱', 1, '夭', ['𡗗'], box, true)?.record.h).toBe('笑')
  // A cut set in a place of its own keeps the order of the ranking.
  expect(composer.host('⿱', 1, '夭', ['𡗗'], box, false)?.record.h).toBe(composer.ranked('⿱', 1, '夭', ['𡗗'], box, false)[0][1].record.h)
})

it('keeps the closest cut when every cut is stretched too far', async () => {
  const nested = character('㗛', [[290, -118, 962, 616], [290, 660, 962, 880], [40, 200, 250, 600]])
  const input = { ...files, ...shards('g', Object.entries({ ...records, 㗛: nested, 𡗗: character('𡗗', [[40, 140, 970, 880]]), 夭: character('夭', [[60, -100, 940, 800]]) })) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '⿱𡗗夭', { fontStyle: 'woodblock' })
  await compose(src, '㗛', { fontStyle: 'woodblock' })
  const composer = new Composer(src.store(), { fontStyle: 'woodblock', exclude: ['夭'] })
  composer.hostsOf = (written, place) => written === '夭' && place === 'B' ? [{ h: '㗛', k: [0], b: [290, -118, 962, 616], op: '⿱', i: 1, s: ['𥫗'], ok: ['𥫗'], si: 4372, d: 1, j: 1, v: 1 }] : []
  expect(composer.host('⿱', 1, '夭', ['𡗗'], [63, -124, 939, 405], true)?.record.h).toBe('㗛')
})
