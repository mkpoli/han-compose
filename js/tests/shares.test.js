import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { unicodeSource } from '../src/unicode.js'
import { character, files, identityOf, records, shards } from './fixtures/small-export.js'

const sourceOf = map => createSource(async name => {
  const file = map[name]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

// ⿴弜⿳羔䒑夫 draws 弜 as a row of two 弓 round a narrow middle. The row of three must keep the
// old shares, not the crossed pair an export also carries for nested unreadable compounds.
const host = {
  弓: character('弓', [[100, 0, 900, 100], [100, 0, 200, 1000], [800, 0, 900, 1000]]),
  羔: character('羔', [[100, 0, 900, 100], [100, 600, 900, 700]]),
  䒑: character('䒑', [[100, 0, 900, 100]]),
  夫: character('夫', [[100, 0, 900, 100], [450, 0, 550, 800]]),
}
const drawn = { ...records, ...host, 弜: character('弜', [[100, 0, 400, 1000], [600, 0, 900, 1000]]) }
const exportFiles = {
  ...files,
  'identity.json': identityOf(Object.entries(drawn)),
  ...shards('g', Object.entries(host)),
  ...shards('g', [['弜', drawn.弜]]),
}

it('splits 弜 round its inner part and shares the row of three evenly', async () => {
  const out = await compose(sourceOf(exportFiles), '⿴弜⿳羔䒑夫', { separate: true })
  expect(out.parts).toHaveLength(5)
  const [left, top, middle, bottom, right] = out.parts
  expect(left.origin).toBe('glyph 弓')
  expect(right.origin).toBe('glyph 弓')
  // The middle column takes about a third of the row beside the two 弓 halves.
  const middleWidth = Math.max(top.box[2], middle.box[2], bottom.box[2])
  expect(middleWidth).toBeGreaterThan(250)
  expect(middleWidth).toBeLessThan(400)
})

it('shares a row of three and a nested unreadable compound by the crossed pair', async () => {
  const source = sourceOf(exportFiles)
  await compose(source, '三')
  const composer = new Composer(source.store(), { fontStyle: 'sans' })
  const row = ['木', '口', '木']
  expect(composer.sharesOf('⿲', row, 0, true)).toEqual({ power: 0.5, crossed: 0.2, middle: 0.85, gap: -0.009 })
  const stack = ['日', '罒', '又']
  expect(composer.sharesOf('⿳', stack, 1, true)).toEqual({ power: 0.5, crossed: 0.4, middle: 0.75, gap: -0.006 })
  const pair = ['木', '口']
  expect(composer.sharesOf('⿰', pair, 0, true)).toEqual({ power: 0.5, crossed: 0, middle: 1, gap: 0.04 })
  const nested = ['一', ['⿰', '木', '口'], '二']
  expect(composer.sharesOf('⿳', nested, 1, false)).toEqual({ power: 0.5, crossed: 0.4, middle: 0.75, gap: -0.006 })
  // 三's three bars are three strokes a line down the stack crosses.
  expect(composer.crossings('三', 1)).toBe(3)
})

it('reads an export that keeps the old pair in SHARES', async () => {
  const old = JSON.parse(exportFiles['manifest.json'])
  old.constants = { ...old.constants, SHARES: { '⿲,3': [0.5, 0.95], '⿳,3': [0.85, 0.75] } }
  delete old.constants.SHARES_OLD
  const out = await compose(sourceOf({ ...exportFiles, 'manifest.json': JSON.stringify(old) }), '⿴弜⿳羔䒑夫', { separate: true })
  expect(out.parts).toHaveLength(5)
  const [left, top, middle, bottom] = out.parts
  expect(Math.max(top.box[2], middle.box[2], bottom.box[2])).toBeGreaterThan(left.box[2])
})

it('applies predicted across-axis bounds to narrow ternary bands', async () => {
  const source = sourceOf(exportFiles)
  await compose(source, '⿳羔䒑夫')
  const store = { ...source.store(), layout: { ops: ['⿱', '⿰'], defaults: {}, shape: 0, seeds: [] } }
  const composer = new Composer(store, { fontStyle: 'sans' })
  const face = composer.face
  composer.predict = (op, [a, b]) => op === '⿱'
    ? [
        a === '羔' ? [face[0] + 150, face[1] + 500, face[2] - 150, face[3]] : [face[0], face[1] + 400, face[2], face[3]],
        b === '夫' ? [face[0], face[1], face[2], face[1] + 400] : [face[0] + 80, face[1], face[2] - 80, face[1] + 400],
      ]
    : [face.slice(), face.slice()]
  const parts = composer.shares('⿳', ['羔', '䒑', '夫'], face.slice(), true)
  const topW = parts[0].target[2] - parts[0].target[0]
  const botW = parts[2].target[2] - parts[2].target[0]
  expect(topW).toBeCloseTo(face[2] - face[0] - 300, 1)
  expect(topW).toBeLessThan(botW)
})

it('extends facing edges of interlocking ternary ⿳ pairs when binary predict overlaps', async () => {
  const source = sourceOf(exportFiles)
  await compose(source, '⿳羔䒑夫')
  const store = { ...source.store(), layout: { ops: ['⿱', '⿰'], defaults: {}, shape: 0, seeds: [] } }
  const composer = new Composer(store, { fontStyle: 'sans' })
  const face = composer.face
  // Middle (䒑) and bottom (夫) overlap by 150u (> 8% of height); top (羔) and middle do not.
  composer.predict = (op, [a]) => op === '⿱'
    ? (a === '羔'
        ? [[face[0], 500, face[2], 840], [face[0], -80, face[2], 460]]
        : [[face[0], 350, face[2], 840], [face[0], -80, face[2], 500]])
    : [face.slice(), face.slice()]
  const parts = composer.shares('⿳', ['羔', '䒑', '夫'], face.slice(), true)
  // Bottom part top edge rises above middle part bottom edge (interlock), while top/middle stay disjoint.
  expect(parts[2].target[3]).toBeGreaterThan(parts[1].target[1])
})

it('caps outer thin-bar bands in ⿳ to their own glyph height ratio and returns surplus to neighbors', async () => {
  const bar = character('一', [[50, 400, 950, 480]])
  const body = character('土', [[100, 0, 900, 800]])
  const entries = { 一: bar, 土: body, 木: character('木', [[100, 0, 900, 800]]) }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }
  const source = sourceOf(input)
  await compose(source, '⿳一木土')
  const composer = new Composer(source.store(), { fontStyle: 'sans' })
  const parts = composer.shares('⿳', ['一', '木', '土'], composer.face.slice(), true)
  const faceH = composer.face[3] - composer.face[1]
  // Top bar (一, 80u tall = ~8% of face) stays compact instead of claiming ~15-20%, leaving >80% for 木+土.
  expect((parts[0].target[3] - parts[0].target[1]) / faceH).toBeLessThan(0.11)
  expect((parts[1].target[3] - parts[2].target[1]) / faceH).toBeGreaterThan(0.80)
})

it('rejects mislabeled M/C host cuts that sit flush on an outer frame edge', async () => {
  const bad = character('溢', [[100, 560, 900, 810]])
  const good = character('𤲁', [[100, 320, 900, 560]])
  const entries = { 溢: bad, '𤲁': good, 䒑: host.䒑, 八: character('八', [[100, 200, 400, 600], [600, 200, 900, 600]]), 皿: host.夫 }
  entries.八.P = ['M']
  const input = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, ...entries })),
    ...shards('g', Object.entries(entries)),
    ...shards('p', [['M\t八', [
      { h: '溢', i: 1, op: '⿳', ok: ['䒑', '皿'], v: 1, j: 1, si: 2000, d: 0, c: { k: [0], b: [100, 560, 900, 810], fr: [100, -50, 900, 810] } },
      { h: '𤲁', i: 1, op: '⿳', ok: ['䒑', '皿'], v: 1, j: 1, si: 2000, d: 0, c: { k: [0], b: [100, 320, 900, 560], fr: [100, -50, 900, 810] } },
    ]]]),
  }
  const out = await compose(sourceOf(input), '⿳䒑八皿', { fontStyle: 'sans', separate: true })
  expect(out.origins).not.toContain('host 溢')
})

// A face that draws neither 䒑 nor a cut of it in the middle: Jigmo's 䒑 stands in, in a Mincho the
// face never asked for. The cut of 䒑 out of 立's lower band is the face's own.
const facing = {
  羔: character('羔', [[100, 600, 900, 700]]),
  夫: character('夫', [[100, 0, 900, 100]]),
  善: character('善', [[100, 0, 900, 900]]),
  立: character('立', [[100, 600, 900, 900], [100, 0, 900, 300]]),
}
facing.䒑 = { ...character('䒑', [[100, 0, 300, 300], [700, 0, 900, 300]]), P: ['B', 'M'] }
facing.䒑.G.v = 0
const facingFiles = {
  ...files,
  'identity.json': identityOf(Object.entries({ ...records, ...facing })),
  ...shards('g', Object.entries(facing)),
  ...shards('p', [
    ['M\t䒑', [{ h: '善', i: 1, op: '⿳', ok: ['羊', '口'], v: 1, c: null }]],
    ['B\t䒑', [{ h: '立', i: 1, op: '⿱', ok: ['亠'], v: 1, c: { k: [1], b: [100, 0, 900, 300], fr: [0, 0, 1000, 1000] } }]],
  ]),
}

it('cuts a component the face does not draw from the same axis of another place', async () => {
  const out = await compose(sourceOf(facingFiles), '⿳羔䒑夫', { separate: true, fontStyle: 'fangsong' })
  expect(out.origins).toContain('host 立')
  expect(out.origins).not.toContain('glyph 䒑')
})

// 𲎰 is Extension J: Jigmo alone draws it, no sequence describes it and no host holds a cut of it.
it('draws a character only another face draws, with no sequence, in every style', async () => {
  const foreign = character('𲎰', [[100, 0, 300, 800]])
  foreign.G.v = 0
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, '𲎰': foreign })), ...shards('g', [['𲎰', foreign]]) }
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    const out = await compose(sourceOf(input), '⿰𲎰口', { separate: true, fontStyle })
    expect(out.origins).toContain('glyph 𲎰')
    const cells = await compose(sourceOf(input), '⿰𲎰口', { separate: true, fontStyle, layout: 'cells' })
    expect(cells.origins).toContain('cells 𲎰')
  }
})

// 𲖀 is ⿰口推 in the bundled Extension J sequences; the export holds Jigmo's outline alone.
it('draws an Extension J character from its sequence, in the parts of the face', async () => {
  const foreign = character('𲖀', [[100, 0, 900, 800]])
  foreign.G.v = 0
  const push = character('推', [[400, 0, 900, 800]])
  const entries = { '𲖀': foreign, 推: push }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    for (const sequence of ['𲖀', '⿱木𲖀', '⿰木𲖀']) {
      const out = await compose(sourceOf(input), sequence, { separate: true, fontStyle })
      expect(out.origins).toContain('glyph 推')
      expect(out.origins).not.toContain('glyph 𲖀')
    }
  }
  // Without 推 the sequence cannot be drawn, and the outline stays.
  const alone = { ...files, 'identity.json': identityOf(Object.entries({ ...records, '𲖀': foreign })), ...shards('g', [['𲖀', foreign]]) }
  expect((await compose(sourceOf(alone), '⿰木𲖀', { separate: true })).origins).toContain('glyph 𲖀')
})
// The export describes 𲖀 and has no outline of it; the package's bundled outlines, a sans, hold one.
it('draws a character no font of a written style has from its sequence, in the parts of the face', async () => {
  const { G, ...described } = { ...character('𲖀', [[100, 0, 900, 800]]), s: '⿰口推' }
  const bundled = () => ({ '𲖀': { G: { ...G, v: 0 } }, '𲖁': { G: { ...G, v: 0 } } })
  const from = entries => unicodeSource({
    load: async () => bundled(),
    fallback: sourceOf({ ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }),
  })
  const both = { '𲖀': described, 推: character('推', [[400, 0, 900, 800]]) }
  for (const fontStyle of ['woodblock', 'regular', 'pen-writing']) {
    for (const sequence of ['𲖀', '⿱木𲖀']) {
      const { origins } = await compose(from(both), sequence, { separate: true, fontStyle })
      expect(origins).toContain('glyph 推')
      expect(origins).not.toContain('glyph 𲖀')
    }
    const cells = await compose(from(both), '⿱木𲖀', { fontStyle, layout: 'cells' })
    expect(cells.origins).not.toContain('cells 𲖀')
    expect(cells.missing).toEqual(['𲖀'])
    // Without 推 the sequence cannot be drawn, and the outline stays; so it does where the sequence
    // holds a private character nothing draws, or the character itself.
    for (const s of ['⿰口推', '⿰口\uE000', '⿰𲖀口']) {
      const lacking = { '𲖀': { ...described, s } }
      for (const sequence of ['𲖀', '⿱木𲖀']) {
        const { origins } = await compose(from(lacking), sequence, { separate: true, fontStyle })
        expect(origins.filter(origin => !origin.includes('木'))).toEqual(['glyph 𲖀'])
      }
      const kept = await compose(from(lacking), '⿱木𲖀', { fontStyle, layout: 'cells' })
      expect(kept.origins).toContain('cells 𲖀')
      expect(kept.missing).toEqual([])
    }
    // A part of a sequence that is not drawn is not reported as missing.
    const nested = { ...both, '𲖁': { ...described, s: '⿰口推' }, '𲖀': { ...described, s: '⿰𲖁\uE000' } }
    expect((await compose(from(nested), '⿱木𲖀', { separate: true, fontStyle })).missing).toEqual([])
  }
  expect((await compose(from(both), '𲖀', { separate: true })).origins).toEqual(['glyph 𲖀'])
})

// 𲎰 is 五 without its bottom stroke; no sequence spells that, so the face's own 五 is cut.
it('cuts an Extension J character from the character of the face it is a part of', async () => {
  const foreign = character('𲎰', [[100, 0, 900, 800]])
  foreign.G.v = 0
  const five = character('五', [[100, 0, 900, 80], [200, 80, 280, 700], [600, 80, 680, 700], [100, 700, 900, 780]])
  const entries = { '𲎰': foreign, 五: five }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    for (const sequence of ['𲎰', '⿰𲎰口']) {
      const out = await compose(sourceOf(input), sequence, { separate: true, fontStyle })
      // The upper bar and the two legs, without the bar they stood on.
      expect(out.parts[0].d.match(/M/g)).toHaveLength(3)
    }
  }
  // Without 五 the outline of the other face stays.
  const alone = { ...files, 'identity.json': identityOf(Object.entries({ ...records, '𲎰': foreign })), ...shards('g', [['𲎰', foreign]]) }
  expect((await compose(sourceOf(alone), '𲎰', { separate: true })).parts[0].d.match(/M/g)).toHaveLength(1)
})

// 𲐬 is 巫 without its bottom stroke and with four 人: the 人 on each side of the stem is doubled.
it('draws 𲐬 from the 巫 of the face with a second 人 under each 人', async () => {
  const foreign = character('𲐬', [[100, 0, 900, 800]])
  foreign.G.v = 0
  const shaman = character('巫', [[100, 0, 900, 80], [460, 80, 540, 720], [100, 720, 900, 800], [200, 200, 350, 600], [650, 200, 800, 600]])
  const entries = { '𲐬': foreign, 巫: shaman }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    const out = await compose(sourceOf(input), '𲐬', { separate: true, fontStyle })
    // The bar, the stem and two 人 on each side of it.
    expect(out.parts[0].d.match(/M/g)).toHaveLength(6)
  }
})

// Beside another part the face draws 五 narrow, as in 伍: 𲎰 there is cut from that narrow 五.
it('cuts 𲎰 from the form 五 takes in the place it stands in', async () => {
  const foreign = character('𲎰', [[100, 0, 900, 800]])
  foreign.G.v = 0
  const five = character('五', [[100, 0, 900, 80], [200, 80, 280, 700], [600, 80, 680, 700], [100, 700, 900, 780]])
  const host = character('伍', [[600, 0, 900, 80], [640, 80, 680, 700], [820, 80, 860, 700], [600, 700, 900, 780], [100, 0, 400, 800]])
  const entries = { '𲎰': foreign, 五: five, 伍: host }
  const cut = { h: '伍', i: 1, op: '⿰', ok: ['亻'], v: 1, c: { k: [0, 1, 2, 3], b: [600, 0, 900, 780], fr: [0, 0, 1000, 1000] } }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)), ...shards('p', [['R\t五', [cut]]]) }
  const out = await compose(sourceOf(input), '⿰口𲎰', { fontStyle: 'sans' })
  expect(out.origins.some(origin => origin.endsWith(' 伍'))).toBe(true)
  expect(out.origins).not.toContain('glyph 𲎰')
})

// 二 on the left has a cut in another face's font alone; the face's own cut is on the right, in
// 仁, where its bars are spread to the height of 亻.
it('draws bars beside another part from their own glyph, not a cut spread on the facing side', async () => {
  const two = character('二', [[250, 550, 750, 620], [100, 200, 900, 270]])
  const other = character('𠚧', [[100, 100, 400, 170], [100, 700, 400, 770], [600, 0, 900, 800]])
  other.G.v = 0
  const benevolent = character('仁', [[100, 0, 300, 800], [500, 650, 900, 720], [450, 50, 950, 120]])
  const entries = { 二: two, '𠚧': other, 仁: benevolent }
  const left = { h: '𠚧', i: 0, op: '⿰', ok: ['刂'], v: 0, c: { k: [0, 1], b: [100, 100, 400, 770], fr: [0, 0, 1000, 1000] } }
  const right = { h: '仁', i: 1, op: '⿰', ok: ['亻'], v: 1, c: { k: [1, 2], b: [450, 50, 950, 720], fr: [0, 0, 1000, 1000] } }
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)), ...shards('p', [['L\t二', [left]], ['R\t二', [right]]]) }
  const out = await compose(sourceOf(input), '⿰二口', { fontStyle: 'sans' })
  expect(out.origins).toContain('glyph 二')
  // 木 has an upright, so its facing cut is still taken.
  const wood = { h: '休', i: 1, op: '⿰', ok: ['亻'], v: 1, c: { k: [1, 2], b: [450, -80, 950, 820], fr: [0, 0, 1000, 1000] } }
  const foreign = { h: '𠚧', i: 0, op: '⿰', ok: ['刂'], v: 0, c: { k: [0, 1], b: [100, 100, 400, 770], fr: [0, 0, 1000, 1000] } }
  const rest = character('休', [[100, 0, 300, 800], [450, -60, 950, 0], [670, -80, 730, 820]])
  const more = { ...entries, 休: rest }
  const trees = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...more })), ...shards('g', Object.entries(more)), ...shards('p', [['L\t木', [foreign]], ['R\t木', [wood]]]) }
  expect((await compose(sourceOf(trees), '⿰木口', { fontStyle: 'sans' })).origins.some(origin => origin.endsWith(' 休'))).toBe(true)
})

it('keeps the outline of another face when the sequence of its character cannot be drawn', async () => {
  const foreign = { ...character('𲎰', [[100, 0, 300, 800]]), s: '⿰木牙' }
  foreign.G.v = 0
  const input = { ...files, 'identity.json': identityOf(Object.entries({ ...records, '𲎰': foreign })), ...shards('g', [['𲎰', foreign]]) }
  const out = await compose(sourceOf(input), '⿰𲎰口', { separate: true, fontStyle: 'fangsong' })
  expect(out.origins).toContain('glyph 𲎰')
  expect(out.missing ?? []).not.toContain('𲎰')
})

it('keeps the baseline of 丛 when a dental host offers a bar above 从', async () => {
  const people = [[200, 180, 270, 680], [600, 180, 670, 680]]
  const bar = [120, 0, 820, 80]
  const bottom = { ...character('丛', [...people, bar]), P: ['B'] }
  const tooth = character('齔', [...people, [120, 700, 820, 780]])
  const input = {
    ...files,
    ...shards('g', Object.entries({ 丛: bottom, 齔: tooth, 一: character('一', [bar]) })),
    ...shards('p', [['B\t丛', [{ h: '齔', i: 1, op: '⿱', ok: ['一'], j: 1, v: 1, si: 1000, d: 1,
      c: { k: [0, 1, 2], b: tooth.G.b, fr: [0, 0, 1000, 1000] } }]]]),
  }
  for (const fontStyle of ['sans', 'serif']) {
    const src = sourceOf(input)
    const out = await compose(src, '⿱一丛', { fontStyle, separate: true })
    expect(out.parts.map(p => p.origin)).toEqual(['glyph 一', 'glyph 丛'])
    const excluded = await compose(src, '⿱一丛', { fontStyle, exclude: ['丛'] })
    expect(excluded.parts[1].origin).toBe('host 齔')
  }
})

it('caps compact bottom feet in ternary ⿳ stacks by median B host height while keeping symmetric stacks even', async () => {
  const tall = character('目', [[200, 0, 800, 800]])
  const mid = character('一', [[100, 360, 900, 440]])
  // Foot 八 has 3 B hosts whose boxes are ~22% of face height (220/1000).
  const foot = { ...character('八', [[100, 0, 900, 800]]), P: ['B'] }
  const bHosts = ['共', '兵', '典'].map(h => ({
    h, i: 1, op: '⿱', ok: ['目'], v: 1,
    c: { k: [0], b: [100, -80, 900, 140], fr: [0, -120, 1000, 880] },
  }))
  const entries = {
    目: tall, 一: mid, 八: foot,
    共: character('共', [[100, -80, 900, 140]]),
    兵: character('兵', [[100, -80, 900, 140]]),
    典: character('典', [[100, -80, 900, 140]]),
  }
  const input = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, ...entries })),
    ...shards('g', Object.entries(entries)),
    ...shards('p', [['B\t八', bHosts]]),
  }
  const out = await compose(sourceOf(input), '⿳目一八', { fontStyle: 'sans', separate: true })
  const footBox = out.parts[2].box
  // Compact bottom foot stays <= ~26% of em height (capped from ~33%+).
  expect((footBox[3] - footBox[1]) / 1000).toBeLessThan(0.28)
  // Surplus from capping 八 goes to 目 (not to the flat middle bar 一), so 目 stays tall (> 46% em).
  expect(out.parts[0].box[3] / 1000).toBeGreaterThan(0.46)
  // Symmetric stack (same top and bottom: ⿳八一八) skips the asymmetric bottom cap,
  // so its top band matches the uncapped layout without B hosts.
  const noHosts = { ...files, 'identity.json': identityOf(Object.entries({ ...records, ...entries })), ...shards('g', Object.entries(entries)) }
  const symWith = await compose(sourceOf(input), '⿳八一八', { fontStyle: 'sans', separate: true })
  const symWithout = await compose(sourceOf(noHosts), '⿳八一八', { fontStyle: 'sans', separate: true })
  expect(symWith.parts[0].box).toEqual(symWithout.parts[0].box)
})

it('connects sparse vertical stem bottoms into a wide flat horizontal bar below while keeping horizontal bottoms separated', async () => {
  // Sparse vertical stems (two thin legs at x=200..260 and x=740..800) over a wide flat bar 一.
  const stems = character('门', [[200, 0, 260, 800], [740, 0, 800, 800], [200, 740, 800, 800]])
  // Solid horizontal bottom bar (山-like) over 一 should NOT weld into 一.
  const flatBot = character('山', [[150, 0, 850, 70], [470, 70, 530, 800]])
  const bar = character('一', [[80, 360, 920, 430]])
  const entries = { 门: stems, 山: flatBot, 一: bar }
  const input = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, ...entries })),
    ...shards('g', Object.entries(entries)),
  }
  const connected = await compose(sourceOf(input), '⿱门一', { fontStyle: 'sans', separate: true })
  // Vertical stems plug into the top edge of 一 (SVG box is [x, y, w, h], y downward).
  const connBot = connected.parts[0].box[1] + connected.parts[0].box[3]
  const connBarTop = connected.parts[1].box[1]
  expect(connBot).toBeGreaterThanOrEqual(connBarTop)
  const separated = await compose(sourceOf(input), '⿱山一', { fontStyle: 'sans', separate: true })
  // Horizontal bottom stays clearly separated above 一.
  const sepBot = separated.parts[0].box[1] + separated.parts[0].box[3]
  const sepBarTop = separated.parts[1].box[1]
  expect(sepBot).toBeLessThan(sepBarTop - 20)
})

it('keeps flanking horizontal frame pairs (⿲ A B C where ⿰ A C is encoded) as balanced ternary ⿲ without asymmetric binary regrouping', async () => {
  const left = character('彳', [[100, 0, 350, 800]])
  const mid = character('同', [[200, 0, 800, 800]])
  const right = character('亍', [[650, 0, 900, 800]])
  const pairLeft = character('𢓐', [[100, 0, 900, 800]])
  const frame = character('行', [[100, 0, 350, 800], [650, 0, 900, 800]])
  const entries = { 彳: left, 同: mid, 亍: right, 𢓐: pairLeft, 行: frame }
  const idMap = JSON.parse(identityOf(Object.entries({ ...records, ...entries })))
  idMap['行'] = { s: '⿰彳亍' }
  idMap['𢓐'] = { s: '⿰彳同' }
  const input = {
    ...files,
    'identity.json': JSON.stringify(idMap),
    ...shards('g', Object.entries(entries)),
  }
  const out = await compose(sourceOf(input), '⿲彳同亍', { fontStyle: 'sans', separate: true })
  // Neither flank should be inflated to ~40%+ width; all three columns stay balanced.
  expect(out.parts).toHaveLength(3)
  expect(out.parts[2].box[2] / 1000).toBeLessThan(0.38)
})

it('geometrically cuts native outer frame and inner bay from an uncut ⿺0 host when no pre-cut host exists', async () => {
  // Own outer glyph 风 (3 contours: left stroke, top bar, right sweep) and an uncut ⿺0 host 飐
  // containing the same 3 outer contours plus 2 inner contours in the upper-right bay.
  const outer = character('风', [[40, -80, 160, 800], [140, 730, 820, 800], [740, -70, 960, 800]])
  const host = character('飐', [
    [40, -80, 160, 800], [140, 730, 460, 800], [420, -70, 960, 40], // 3 outer 风 contours
    [600, 140, 920, 480], [720, 480, 780, 820], // 2 inner 占 contours
  ])
  const inner = character('只', [[200, 100, 800, 750]])
  const entries = { 风: outer, 飐: host, 只: inner }
  const input = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, ...entries })),
    ...shards('g', Object.entries(entries)),
    ...shards('p', [['⿺0\t风', [{ h: '飐', i: 0, op: '⿺', ok: ['占'], v: 1 }]]]),
  }
  const out = await compose(sourceOf(input), '⿺风只', { fontStyle: 'sans', separate: true })
  expect(out.parts[0].origin).toBe('host 飐')
  // Outer frame spans the full sweeping width (~92% em), while inner sits in the upper-right bay.
  expect(out.parts[0].box[2] / 1000).toBeGreaterThan(0.85)
  expect(out.parts[1].box[0] / 1000).toBeGreaterThan(0.50)
})

it('cuts the frame of an encoded ⿺ from its own drawing when its parts are wanted apart', async () => {
  const outer = character('风', [[40, -80, 160, 800], [140, 730, 820, 800], [740, -70, 960, 800]])
  const frame = [[40, -80, 160, 800], [140, 730, 460, 800], [420, -70, 960, 40]]
  const entries = {
    风: outer, 只: character('只', [[200, 100, 800, 750]]),
    // 飐 leaves its part more room than 飑, the character asked for.
    飐: character('飐', [...frame, [560, 100, 940, 480], [720, 480, 780, 840]]),
    飑: { ...character('飑', [...frame, [600, 140, 920, 480], [720, 480, 780, 820]]), s: '⿺风只' },
    '⿺风只': { e: '飑' },
  }
  const input = {
    ...files,
    ...shards('g', Object.entries({ ...records, ...entries })),
    ...shards('p', [['⿺0\t风', [{ h: '飐', i: 0, op: '⿺', ok: ['占'], v: 1 }, { h: '飑', i: 0, op: '⿺', ok: ['只'], v: 1 }]]]),
  }
  const apart = await compose(sourceOf(input), '⿺风只', { fontStyle: 'sans', separate: true })
  expect(apart.parts.map(p => p.origin)).toEqual(['host 飑', 'glyph 只'])
  const whole = await compose(sourceOf(input), '⿺风只', { fontStyle: 'sans' })
  expect(whole.parts.map(p => p.origin)).toEqual(['glyph 飑'])
})
