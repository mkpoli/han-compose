import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import {
  consensusAspectPenalty,
  consensusLogAspect,
  logAspect,
  preferOwnOverStretchedHost,
  stretchPenalty,
} from '../src/donor-scoring.js'
import { character, files, records, shards } from './fixtures/small-export.js'

it('penalizes host cuts that exceed STRETCH and leaves undeformed cuts at zero', () => {
  const target = [120, 330, 880, 415] // 760 x 85
  const wideCut = [130, 620, 870, 710] // 740 x 90, stretch ~1.09
  const shortCut = [320, 640, 680, 730] // 360 x 90, stretch ~2.24
  expect(stretchPenalty(wideCut, target, 1.6)).toBe(0)
  expect(stretchPenalty(shortCut, target, 1.6)).toBeGreaterThan(0.5)
})

it('penalizes aspect outliers relative to native slot consensus unless the target matches the outlier', () => {
  const wideTarget = [120, 330, 880, 415]
  const shortTarget = [320, 640, 680, 730]
  const entries = [
    { v: 1, box: [120, 620, 880, 705] },
    { v: 1, box: [130, 620, 870, 710] },
    { v: 1, box: [110, 625, 890, 710] },
    { v: 1, box: [320, 640, 680, 730] }, // outlier short bar
  ]
  const consensus = consensusLogAspect(entries)
  expect(consensus).not.toBeNull()
  // Wide target matches consensus: short outlier is penalized.
  expect(consensusAspectPenalty(logAspect(entries[3].box), logAspect(wideTarget), consensus)).toBeGreaterThan(0.2)
  // Short target matches outlier: no penalty for selecting the attested short form.
  expect(consensusAspectPenalty(logAspect(entries[3].box), logAspect(shortTarget), consensus)).toBe(0)
  // Fewer than 3 native cuts: no consensus penalty.
  expect(consensusLogAspect(entries.slice(0, 2))).toBeNull()
})

it('prefers own native glyph over a host cut that exceeds STRETCH', () => {
  const target = [120, 330, 880, 415]
  const ownWide = [100, 420, 900, 500]
  const shortHost = [320, 640, 680, 730]
  const wideHost = [130, 620, 870, 710]
  expect(preferOwnOverStretchedHost(shortHost, ownWide, target, 1.6)).toBe(true)
  expect(preferOwnOverStretchedHost(wideHost, ownWide, target, 1.6)).toBe(false)
})

it('ranks wide consensus cuts ahead of a short outlier in ranked() and falls back to own glyph in host()', async () => {
  const wideBar = character('一', [[100, 420, 900, 500]])
  const shortHost = character('元', [[320, 640, 680, 730], [100, 0, 900, 500]])
  const wideHost1 = character('丙', [[120, 620, 880, 705], [150, 0, 850, 500]])
  const wideHost2 = character('丁', [[130, 620, 870, 710], [450, 0, 550, 500]])
  const wideHost3 = character('亘', [[110, 625, 890, 710], [150, 0, 850, 500]])
  const frame = character('冂', [[120, -60, 880, 760]])

  const input = {
    ...files,
    ...shards('g', Object.entries({ ...records, 一: wideBar, 元: shortHost, 丙: wideHost1, 丁: wideHost2, 亘: wideHost3, 冂: frame })),
  }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '⿱一冂', { fontStyle: 'regular' })
  for (const ch of ['元', '丙', '丁', '亘']) await compose(src, ch, { fontStyle: 'regular' })

  const hostEntries = [
    { h: '元', k: [0], b: [320, 640, 680, 730], op: '⿱', s: ['儿'], ok: ['儿'], si: 400, d: 0, j: 1, v: 1, wh: 1 },
    { h: '丙', k: [0], b: [120, 620, 880, 705], op: '⿱', s: ['内'], ok: ['内'], si: 400, d: 0, j: 1, v: 1, wh: 1 },
    { h: '丁', k: [0], b: [130, 620, 870, 710], op: '⿱', s: ['亅'], ok: ['亅'], si: 400, d: 0, j: 1, v: 1, wh: 1 },
    { h: '亘', k: [0], b: [110, 625, 890, 710], op: '⿱', s: ['旦'], ok: ['旦'], si: 400, d: 0, j: 1, v: 1, wh: 1 },
  ]
  const c = new Composer(src.store(), { fontStyle: 'regular' })
  c.hostsOf = (written, place) => written === '一' && place === 'T' ? hostEntries : []
  const target = [120, 330, 880, 415]
  const ranked = c.ranked('⿱', 0, '一', ['冂'], target, false)
  expect(ranked.length).toBeGreaterThanOrEqual(3)
  // Consensus wide cuts beat the short outlier 元.
  expect(ranked[0][1].record.h).not.toBe('元')

  // When all wide hosts are excluded and only short 元 remains, host() returns null so own glyph 一 wins.
  const cOnlyShort = new Composer(src.store(), { fontStyle: 'regular', exclude: ['丙', '丁', '亘'] })
  cOnlyShort.hostsOf = (written, place) => written === '一' && place === 'T' ? hostEntries : []
  expect(cOnlyShort.host('⿱', 0, '一', ['冂'], target, false)).toBeNull()
})

it('ranks a donor whose neighbours overlap the part’s neighbours ahead and reads a lone neighbour string', async () => {
  const a = character('甲', [[100, 0, 900, 100]])
  const b = character('乙', [[100, 0, 900, 100]])
  const input = { ...files, ...shards('g', Object.entries({ ...records, 甲: a, 乙: b })) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '甲', { fontStyle: 'regular' })
  await compose(src, '乙', { fontStyle: 'regular' })
  await compose(src, '木', { fontStyle: 'regular' })

  const hostEntries = [
    { h: '乙', k: [0], b: [120, 620, 880, 705], op: '⿱', s: ['儿'], ok: '儿', si: 400, d: 0, j: 1, v: 1, wh: 1 },
    { h: '甲', k: [0], b: [120, 620, 880, 705], op: '⿱', s: ['儿'], ok: ['木', '儿'], si: 400, d: 0, j: 1, v: 1, wh: 1 },
  ]
  const c = new Composer(src.store(), { fontStyle: 'regular' })
  c.hostsOf = (written, place) => written === '一' && place === 'T' ? hostEntries : []
  const ranked = c.ranked('⿱', 0, '一', ['木'], [120, 330, 880, 415], false)
  expect(ranked.length).toBeGreaterThanOrEqual(2)
  expect(ranked[0][1].record.h).toBe('甲')

  // An exact neighbour spelling outranks a better-fitting cut that only shares some neighbours,
  // and an empty sibling list leaves the ranking without a neighbour term.
  const exactHosts = [
    { h: '乙', k: [0], b: [120, 620, 880, 705], op: '⿱', s: ['儿'], ok: ['儿'], si: 4000, d: 0, j: 1, v: 1, wh: 1 },
    { h: '甲', k: [0], b: [120, 620, 880, 705], op: '⿱', s: ['木'], ok: '木', si: 1000, d: 0, j: 1, v: 1, wh: 1 },
  ]
  c.hostsOf = (written, place) => written === '一' && place === 'T' ? exactHosts : []
  expect(c.ranked('⿱', 0, '一', ['木'], [120, 330, 880, 415], false)[0][1].record.h).toBe('甲')
  expect(Array.isArray(c.ranked('⿱', 0, '一', [], [120, 330, 880, 415], false))).toBe(true)
})
