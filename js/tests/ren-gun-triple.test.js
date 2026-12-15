import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

function makeFixture({ withHost = true, foreignFirst = false } = {}) {
  const ren = character('亻', [
    [160, 420, 320, 840],
    [180, 0, 260, 560],
  ])
  const gun = { ...character('丨', [[460, 0, 540, 840]]), ink: 3000 }
  const mu = character('木', [
    [120, 520, 880, 600],
    [460, 0, 540, 840],
  ])
  const ri = character('日', [
    [180, 60, 260, 780],
    [740, 60, 820, 780],
    [180, 700, 820, 780],
    [180, 60, 820, 140],
  ])
  const jiu = { ...character('旧', [[180, 40, 260, 800], [420, 60, 860, 780]]), s: '⿰丨日' }
  const pu = character('攵', [
    [220, 500, 780, 820],
    [200, 40, 800, 480],
  ])
  const xin = character('心', [
    [160, 100, 840, 380],
  ])
  // Host 修: 亻 on left [40..320, 0..840], short inset 丨 [300..380, 120..700], right [420..960, 0..840].
  const xiu = {
    ...character('修', [
      [40, 0, 320, 840],
      [300, 120, 380, 700],
      [420, 0, 960, 840],
    ]),
    s: '⿲亻丨㣊',
  }
  const you = {
    ...character('攸', [
      [40, 0, 340, 840],
      [320, 130, 405, 700],
      [360, 0, 960, 840],
    ]),
    s: '⿲亻丨攵',
  }
  const fr = [40, 0, 960, 840]
  const hostShards = withHost
    ? shards('p', [
        ['L\t亻', [
          ...(foreignFirst ? [{ h: '仮', v: 0, d: 0, op: '⿲', ok: ['丨', '木'], c: { k: [0], b: [40, 0, 320, 840] }, fr, si: 3000 }] : []),
          { h: '修', d: 0, op: '⿲', ok: ['丨', '㣊'], c: { k: [0], b: [40, 0, 320, 840] }, fr, r: 0, si: 13000 },
          { h: '攸', d: 0, op: '⿲', ok: ['丨', '攵'], c: { k: [0], b: [40, 0, 340, 840] }, fr, r: 0, si: 9500 },
        ]],
        ['C\t丨', [
          ...(foreignFirst ? [{ h: '仮', v: 0, d: 0, op: '⿲', ok: ['亻', '木'], c: { k: [1], b: [300, 120, 380, 700] }, fr, si: 3000 }] : []),
          { h: '修', d: 0, op: '⿲', ok: ['亻', '㣊'], c: { k: [1], b: [300, 120, 380, 700] }, fr, r: 0, si: 13000 },
          { h: '攸', d: 0, op: '⿲', ok: ['亻', '攵'], c: { k: [1], b: [320, 130, 405, 700] }, fr, r: 0, si: 9500 },
        ]],
        ['R\t攵', [
          { h: '攸', d: 0, op: '⿲', ok: ['亻', '丨'], c: { k: [2], b: [360, 0, 960, 840] }, fr, r: 0, si: 9500 },
        ]],
      ])
    : {}

  const data = {
    ...files,
    ...shards('g', Object.entries({ ...records, 亻: ren, 丨: gun, 木: mu, 日: ri, 旧: jiu, 攵: pu, 心: xin, 修: xiu, 攸: you, ...(foreignFirst ? { 仮: { ...xiu, s: '⿲亻丨木' } } : {}) })),
    ...hostShards,
  }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

it('keeps 丨 short and vertically inset from a shared ⿲亻丨 host in compose and sketch', async () => {
  const src = makeFixture()
  const cold = await sketch(src, '⿲亻丨木')
  const { parts } = await compose(src, '⿲亻丨木', { separate: true })
  expect(parts).toHaveLength(3)
  expect(parts[0].origin).toBe(parts[1].origin)
  expect(['host 修', 'host 攸']).toContain(parts[0].origin)

  const [ren, gun, right] = parts.map(p => p.box)
  const fullH = ren[3]
  const fullW = (right[0] + right[2]) - ren[0]

  // 丨 is vertically inset (not stretched to full height) and slender.
  expect(gun[3]).toBeLessThan(fullH * 0.78)
  expect(gun[1]).toBeGreaterThan(ren[1] + fullH * 0.08)
  expect(gun[1] + gun[3]).toBeLessThan(ren[1] + fullH * 0.92)
  expect(gun[2]).toBeLessThan(fullW * 0.14)

  // Right operand keeps generous width and sits cleanly to the right of 丨.
  expect(right[0]).toBeGreaterThan(gun[0] + gun[2])
  expect(right[2]).toBeGreaterThan(fullW * 0.50)

  // Sketch places 丨 inset vertically as well.
  expect(cold).toHaveLength(3)
  const [sRen, sGun, sRight] = cold.map(s => s.box)
  expect(sGun[3]).toBeLessThan(sRen[3] * 0.78)
  expect(sRight[2]).toBeGreaterThan((sRight[0] + sRight[2] - sRen[0]) * 0.50)
})

it('does not regroup ⿲亻丨日 into ⿰亻旧 and keeps 丨 short and inset', async () => {
  const src = makeFixture()
  const { parts } = await compose(src, '⿲亻丨日', { separate: true })
  expect(parts).toHaveLength(3)
  expect(['host 修', 'host 攸']).toContain(parts[1].origin)
  const [ren, gun, right] = parts.map(p => p.box)
  expect(gun[3]).toBeLessThan(ren[3] * 0.78)
  expect(right[0]).toBeGreaterThan(gun[0] + gun[2])
})

it('applies the inset 丨 layout to ⿸攸心 (respelled to ⿲亻丨⿱攵心) and nested ⿲亻丨木', async () => {
  const src = makeFixture()
  const youXin = await compose(src, '⿸攸心', { separate: true })
  expect(youXin.parts.length).toBeGreaterThanOrEqual(4)
  const ren = youXin.parts[0].box
  const gun = youXin.parts[1].box
  expect(gun[3]).toBeLessThan(ren[3] * 0.78)

  const nested = await compose(src, '⿱⿲亻丨木心', { separate: true })
  expect(nested.parts).toHaveLength(4)
  const nRen = nested.parts[0].box
  const nGun = nested.parts[1].box
  expect(nGun[3]).toBeLessThan(nRen[3] * 0.78)
})

it('falls back to inset 丨 proportions when no shared ⿲亻丨 host exists', async () => {
  const src = makeFixture({ withHost: false })
  const { parts } = await compose(src, '⿲亻丨木', { separate: true })
  expect(parts).toHaveLength(3)
  const [ren, gun, right] = parts.map(p => p.box)
  expect(gun[3]).toBeLessThan(ren[3] * 0.78)
  expect(gun[1]).toBeGreaterThan(ren[1] + ren[3] * 0.08)
  expect(right[0]).toBeGreaterThan(gun[0] + gun[2])
})

it('preserves native 攸 layout for ⿲亻丨攵 with separate: true', async () => {
  const src = makeFixture()
  const { parts } = await compose(src, '⿲亻丨攵', { separate: true })
  expect(parts).toHaveLength(3)
  expect(parts.every(p => p.origin === 'host 攸')).toBe(true)
  expect(parts[1].box[3]).toBeLessThan(parts[0].box[3] * 0.78)
})

it('uses the native right cut in cold and warm sketches', async () => {
  const src = makeFixture()
  const cold = await sketch(src, '⿲亻丨攵')
  const drawn = await compose(src, '⿲亻丨攵', { separate: true })
  const warm = await sketch(src, '⿲亻丨攵')
  expect(cold).toEqual(warm)
  for (let i = 0; i < 4; i++) expect(warm[2].box[i]).toBeCloseTo(drawn.parts[2].box[i], 4)
})

it('keeps compact right operands compact in both separation modes', async () => {
  for (const separate of [false, true]) {
    const { parts } = await compose(makeFixture(), '⿲亻丨口', { separate })
    expect(parts).toHaveLength(3)
    expect(parts[2].box[3]).toBeLessThan(parts[0].box[3] * 0.95)
    expect(parts[1].box[3]).toBeLessThan(parts[0].box[3] * 0.78)
  }
})

it('honors excluded donors and preserves placeholder leaves', async () => {
  for (const right of ['木', '⬚', ' ']) {
    const { parts } = await compose(makeFixture(), `⿲亻丨${right}`, { separate: true, exclude: ['攸', '修'] })
    expect(parts).toHaveLength(right === '⬚' ? 2 : 3)
    expect(parts.some(p => p.origin === 'host 攸' || p.origin === 'host 修')).toBe(false)
    expect(parts.every(p => p.box.every(Number.isFinite))).toBe(true)
  }
})

for (const fontStyle of ['serif', 'sans', 'fangsong', 'kaisho', 'woodblock']) {
  it(`uses shared native cuts in ${fontStyle} in both separation modes`, async () => {
    for (const separate of [false, true]) {
      for (const sequence of ['⿲亻丨木', '⿲亻丨日', '⿲亻丨心', '⿲亻丨⿰木木', '⿲亻丨⿱攵木']) {
        const { parts } = await compose(makeFixture(), sequence, { fontStyle, separate })
        expect(parts[0].origin).toBe(parts[1].origin)
        expect(parts[0].origin.startsWith('host ')).toBe(true)
        expect(parts[1].box[3]).toBeLessThan(parts[0].box[3] * 0.85)
        expect(parts.every(p => p.box.every(Number.isFinite))).toBe(true)
      }
    }
  })
}

it('keeps respelled and explicit right stacks equivalent', async () => {
  for (const separate of [false, true]) {
    const src = makeFixture()
    const explicit = await compose(src, '⿲亻丨⿱攵心', { separate })
    const respelled = await compose(src, '⿸攸心', { separate })
    expect(respelled.d).toBe(explicit.d)
  }
  const src = makeFixture()
  const cold = await sketch(src, '⿸攸心')
  await compose(src, '⿸攸心', { separate: true })
  expect(await sketch(src, '⿸攸心')).toEqual(cold)
  expect(cold).toHaveLength(2)
})


it('leaves small-seal layout to its own forms', async () => {
  const src = makeFixture()
  await src.ready()
  const composer = new Composer(src.store(), { fontStyle: 'small-seal' })
  expect(composer.renGunBoxes(['⿲', '亻', '丨', '木'], [0, 0, 1000, 1000])).toBeNull()
})


it('prefers native shared cuts over an exact foreign-font donor', async () => {
  const src = makeFixture({ foreignFirst: true })
  const { parts } = await compose(src, '⿲亻丨木', { separate: true })
  expect(parts[0].origin).not.toBe('host 仮')
  expect(parts[1].origin).not.toBe('host 仮')
  expect(parts[0].origin).toBe(parts[1].origin)
})
