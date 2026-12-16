import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const source = (changes = {}) => {
  // L-hook 乚: vertical stem on left (x 180..260), bottom bar (y 0..80), upturned hook on right (x 780..860).
  const yin = character('乚', [
    [180, 0, 260, 820],
    [180, 0, 860, 80],
    [780, 0, 860, 220],
  ])
  const kou = character('口', [
    [140, 120, 210, 740],
    [790, 120, 860, 740],
    [140, 670, 860, 740],
    [140, 120, 860, 190],
  ])
  const chang = character('昌', [
    [180, 480, 820, 840],
    [120, 60, 880, 420],
  ])
  const dot = character('丶', [[440, 440, 560, 560]])
  const shu = { ...character('丨', [[440, 0, 560, 840]]), ink: 3000 }
  const zhong = character('中', [
    [100, 180, 900, 660],
    [440, 0, 560, 840],
  ])
  const er = character('二', [
    [140, 560, 860, 630],
    [100, 180, 900, 250],
  ])
  // 才 with its stem right of the middle of its bar; 北 as two stems with a bar outside each.
  const cai = character('才', [
    [100, 560, 900, 630],
    [560, 0, 640, 840],
  ])
  const bei = character('北', [
    [300, 0, 380, 840],
    [560, 0, 640, 840],
    [100, 400, 300, 470],
    [640, 600, 900, 670],
  ])
  const yi = character('一', [[100, 380, 900, 460]])
  // 𰀋 holds ⿻一乚 around its contents, 乚 drawn the full width to carry them.
  const host = character('𰀋', [
    [60, 500, 300, 570],
    [120, 0, 200, 840],
    [120, 0, 940, 80],
    [860, 0, 940, 220],
    [420, 200, 480, 760],
    [600, 200, 660, 760],
  ])
  const data = {
    ...files,
    ...shards('g', Object.entries({ ...records, 乚: yin, 口: kou, 昌: chang, 丶: dot, 丨: shu, 中: zhong, 二: er, 才: cai, 北: bei, 一: yi, 𰀋: host, '⿻一乚': { ink: 4000, nl: 4, o: 4, P: ['⿺0'] }, ...changes })),
    // Include 中 as a real ⿻口丨 host so overlayTeachers(['口', '乚']) finds it,
    // verifying ⿻口乚 is not hijacked into 中's narrow 丨 slot.
    ...shards('p', [
      ['⿻0\t口', [{ h: '中', d: 0, op: '⿻', ok: ['丨'], c: { k: [0], b: [100, 180, 900, 660] }, fr: [100, 0, 900, 840], r: 0 }]],
      ['⿻1\t丨', [{ h: '中', d: 0, op: '⿻', ok: ['口'], c: { k: [1], b: [460, 0, 540, 840] }, fr: [100, 0, 900, 840], r: 0 }]],
      ['⿺0\t⿻一乚', [{ h: '𰀋', d: 0, op: '⿺', ok: ['⿰川丨'], c: { k: [0, 1, 2, 3], b: [60, 0, 940, 840] }, fr: [60, 0, 940, 840], r: 0, v: 1 }]],
    ]),
  }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

for (const seq of ['⿻乚口', '⿻口乚']) {
  it(`pierces 口 down the vertical center with 乚 for ${seq} in both compose and sketch`, async () => {
    const src = source()
    const cold = await sketch(src, seq)
    const { parts } = await compose(src, seq, { separate: true })
    expect(parts).toHaveLength(2)

    const yinIdx = seq[1] === '乚' ? 0 : 1
    expect(parts.map(p => p.origin)).toEqual(yinIdx === 0 ? ['glyph 乚', 'glyph 口'] : ['glyph 口', 'glyph 乚'])

    // Verify 中 actually participates as a fuzzy overlay teacher for ⿻口乚, yet does not hijack it.
    if (seq === '⿻口乚') {
      const teachers = new Composer(src.store()).overlayTeachers(['口', '乚'])
      expect(teachers.map(t => t.ch)).toContain('中')
    }

    const yinBox = parts[yinIdx].box
    const kouBox = parts[1 - yinIdx].box
    const kouMidX = kouBox[0] + kouBox[2] / 2

    // 乚 starts inside 口's horizontal interior (near 口's centerline), not wrapping around 口's left edge.
    expect(yinBox[0]).toBeGreaterThan(kouBox[0] + kouBox[2] * 0.25)
    expect(yinBox[0]).toBeLessThan(kouMidX)
    // 乚 extends right of 口 and keeps generous hook width (not squished into 中's 丨).
    expect(yinBox[0] + yinBox[2]).toBeGreaterThan(kouBox[0] + kouBox[2])
    expect(yinBox[2]).toBeGreaterThan(kouBox[2] * 0.55)
    // 乚 protrudes both above and below 口 (y-down SVG coordinates).
    expect(yinBox[1]).toBeLessThan(kouBox[1])
    expect(yinBox[1] + yinBox[3]).toBeGreaterThan(kouBox[1] + kouBox[3])

    // Sketch boxes match the pierced layout (not full-frame overlaps) and stay stable cold vs warm.
    const warm = await sketch(src, seq)
    expect(warm).toEqual(cold)
    const yinSketch = warm[yinIdx].box
    const kouSketch = warm[1 - yinIdx].box
    expect(yinSketch[0]).toBeGreaterThan(kouSketch[0] + kouSketch[2] * 0.25)
    expect(yinSketch[0]).toBeLessThan(kouSketch[0] + kouSketch[2] / 2)
    expect(yinSketch[1]).toBeLessThan(kouSketch[1])
    expect(yinSketch[1] + yinSketch[3]).toBeGreaterThan(kouSketch[1] + kouSketch[3])
  })
}

for (const seq of ['⿻乚昌', '⿻乚⿱口口', '⿻二乚', '⿻木乚']) {
  it(`pierces general bodies down the vertical center with 乚 for ${seq}`, async () => {
    const { parts } = await compose(source(), seq, { separate: true })
    const yinIdx = seq[1] === '乚' ? 0 : parts.length - 1
    const yinBox = parts[yinIdx].box
    const others = parts.filter((_, i) => i !== yinIdx)
    const bodyLeft = Math.min(...others.map(p => p.box[0]))
    const bodyRight = Math.max(...others.map(p => p.box[0] + p.box[2]))
    const bodyMidX = (bodyLeft + bodyRight) / 2
    expect(yinBox[0]).toBeGreaterThan(bodyLeft + (bodyRight - bodyLeft) * 0.25)
    expect(yinBox[0]).toBeLessThan(bodyMidX)
    // Bars run the full width, out to the hook of 乚; any other body stops short of it.
    if (seq === '⿻二乚') expect(yinBox[0] + yinBox[2]).toBeGreaterThanOrEqual(bodyRight)
    else expect(yinBox[0] + yinBox[2]).toBeGreaterThan(bodyRight)
  })
}

// The stem of the fixture 乚 is centred 40 of 680 units into its box.
const stemOf = box => box[0] + box[2] * 40 / 680

it('runs 乚 along the own stem of its body in ⿻才乚', async () => {
  const { parts } = await compose(source(), '⿻才乚', { separate: true })
  const [body, yin] = parts.map(p => p.box)
  expect(Math.abs(stemOf(yin) - (body[0] + body[2] * 500 / 800))).toBeLessThan(8)
})

it('runs 乚 through the gap between the stems of its body in ⿻乚北', async () => {
  const { parts } = await compose(source(), '⿻乚北', { separate: true })
  const [yin, body] = parts.map(p => p.box)
  expect(Math.abs(stemOf(yin) - (body[0] + body[2] * 370 / 800))).toBeLessThan(8)
})

it('draws ⿻一乚 from its own operands where a host holds it around other parts', async () => {
  const drawn = await compose(source(), '⿻一乚')
  expect(drawn.origins).toEqual(['glyph 一', 'glyph 乚'])
  const { parts } = await compose(source(), '⿻一乚', { separate: true })
  const [bar, yin] = parts.map(p => p.box)
  expect(bar[0]).toBeLessThan(yin[0])
  expect(bar[0] + bar[2]).toBeGreaterThan(yin[0] + yin[2] * 0.8)
})

for (const body of [['⿰', '丶', '丶'], ['⿱', '丶', '丶']]) {
  const seq = `⿻乚${body[0]}${body[1]}${body[2]}`
  it(`leaves non-box ${seq} overlays untouched by yinPierce`, async () => {
    const src = source()
    await src.ready()
    await src.load(src.filesOf(['乚', '丶']))
    const c = new Composer(src.store())
    expect(c.yinPierceBoxes(['乚', body], [0, 0, 1000, 1000])).toBeNull()
    expect(c.yinPierce(['乚', body], [0, 0, 1000, 1000])).toBeNull()
  })
}

it('falls back to default stem share when 乚 is excluded from glyph lookup', async () => {
  const src = source()
  const { parts } = await compose(src, '⿻乚口', { separate: true, exclude: ['乚'] })
  expect(parts).toHaveLength(2)
  const [yinBox, kouBox] = parts.map(p => p.box)
  expect(yinBox[0]).toBeGreaterThan(kouBox[0] + kouBox[2] * 0.25)
  expect(yinBox[0]).toBeLessThan(kouBox[0] + kouBox[2] / 2)
})

for (const seq of ['⿷⿹⿻乚口口昌', '⿷⿹⿻口乚口昌']) {
  it(`lays out 黽-frame ${seq} with top 口, bisecting 乚, lower-left, and lower-right in compose and sketch`, async () => {
    const src = source()
    const cold = await sketch(src, seq)
    const { parts } = await compose(src, seq, { separate: true })
    expect(parts).toHaveLength(4)
    const yinIdx = seq[3] === '乚' ? 0 : 1
    const yinBox = parts[yinIdx].box
    const kouBox = parts[1 - yinIdx].box
    const leftBox = parts[2].box
    const rightBox = parts[3].box
    // 口 sits full-width at the top above both lower-left and lower-right operands (y-down SVG).
    expect(kouBox[1] + kouBox[3]).toBeLessThan(leftBox[1])
    expect(kouBox[1] + kouBox[3]).toBeLessThan(rightBox[1])
    expect(kouBox[2]).toBeGreaterThan((rightBox[0] + rightBox[2] - leftBox[0]) * 0.85)
    // Lower-left sits to the left of 乚's stem; lower-right sits to the right and above 乚's bottom hook.
    expect(leftBox[0] + leftBox[2]).toBeLessThan(rightBox[0])
    expect(rightBox[1] + rightBox[3]).toBeLessThan(yinBox[1] + yinBox[3])
    const warm = await sketch(src, seq)
    expect(warm).toEqual(cold)
    expect(warm).toHaveLength(4)
  })
}

for (const seq of ['⿻乚⬚', '⿻乚⿱口乚', '⿻乚⿱丶⿰丶丶']) {
  it(`does not pierce ${seq}`, async () => {
    const src = source()
    await sketch(src, '⿻乚口')
    const composer = new Composer(src.store())
    const tree = seq === '⿻乚⬚' ? '⬚0' : seq === '⿻乚⿱口乚' ? ['⿱', '口', '乚'] : ['⿱', '丶', ['⿰', '丶', '丶']]
    expect(composer.isYinPierceBody(tree)).toBe(false)
  })
}

it('crosses a level bar under either of its names', async () => {
  const src = source()
  await sketch(src, '⿻乚口')
  const composer = new Composer(src.store())
  expect(composer.isYinPierceBody('一')).toBe(true)
  expect(composer.isYinPierceBody('㇐')).toBe(true)
})

it('widens a narrow 乚 along its foot and leaves its stem the width it has upright', async () => {
  const yin = character('乚', [[180, 0, 260, 820], [180, 0, 480, 80], [400, 0, 480, 220]])
  const { parts } = await compose(source({ 乚: yin }), '⿻才乚', { separate: true })
  const drawn = parts[1]
  const xs = drawn.d.split('Z').filter(Boolean).map(d => [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => +m[1]))
  const [stem, foot] = xs.map(values => Math.max(...values) - Math.min(...values))
  const upright = drawn.box[3] / 820
  expect(foot).toBeGreaterThan(300 * upright * 1.3)
  expect(Math.abs(stem - 80 * upright)).toBeLessThan(4)
})
