import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { composeMixed } from '../src/font-mix.js'
import { pathMask } from '../src/geometry.js'
import { tickedFrame } from '../src/head-tick.js'
import { compose, sketch } from '../src/loader.js'
import { exportSource } from './parity/parity.js'

const root = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const faces = {
  sans: 'sans-c66fb03-siblings-b1b061e', serif: 'serif-bdfd736-siblings-b1b061e', woodblock: 'woodblock-bb67056',
  fangsong: 'fangsong-bb67056', regular: 'regular-bb67056', 'pen-writing': 'pen-writing-bb67056',
}

it('takes a falling stroke over a frame, and no other stack', () => {
  const isFrame = (/** @type {any} */ node) => node === '冂'
  expect(tickedFrame(['⿱', '丿', '冂'], isFrame)).toBe('冂')
  expect(tickedFrame(['⿱', '㇒', '冂'], isFrame)).toBe('冂')
  expect(tickedFrame(['⿱', '丿', '木'], isFrame)).toBeNull()
  expect(tickedFrame(['⿱', '一', '冂'], isFrame)).toBeNull()
  expect(tickedFrame(['⿰', '丿', '冂'], isFrame)).toBeNull()
})

it('loads the donors for the joined bowl only where the pair occurs', () => {
  const sources = designedSources(['⿱', '宀', ['⿱', '丆', '皿']])
  expect(sources).toContain('血')
  expect(sources).toContain('一')
  expect(designedSources(['⿱', '丆', '日'])).not.toContain('血')
})

for (const [style, name] of Object.entries(faces)) {
  const dir = join(root, name)
  const draw = async (/** @type {string} */ sequence) =>
    (await compose(exportSource(dir), sequence, { fontStyle: style, separate: true })).parts
  const present = it.if(existsSync(join(dir, 'manifest.json')))

  present(`joins 丆 to 皿 as one unit and keeps the stroke with 丆 in ${style}`, async () => {
    for (const text of ['⿱丆皿', '⿱宀⿱丆皿']) {
      const source = exportSource(dir)
      const roof = Number(text.includes('宀'))
      for (const separate of [false, true]) {
        const body = (await compose(source, text, { fontStyle: style, separate })).parts.slice(roof)
        expect(body.length).toBe(separate ? 2 : 1)
        if (separate) {
          expect(body.map(p => p.leaf)).toEqual([roof, roof + 1])
          const boxes = await sketch(source, text, { fontStyle: style })
          expect(boxes.slice(roof).map(p => p.box)).toEqual(body.map(p => p.box))
          const [top, bowl] = body.map(p => p.box)
          expect(top[1] + top[3]).toBeGreaterThanOrEqual(bowl[1])
          expect(top[2]).toBeLessThan(bowl[2])
        }
        const size = 384
        const mask = pathMask(body.map(p => p.d).join(' '), size)
        const first = Math.floor(mask.indexOf(1) / size), last = Math.floor(mask.lastIndexOf(1) / size)
        expect(last - first).toBeGreaterThan(size / 2)
        const rows = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * size)
        expect(rows.every(start => mask.subarray(start, start + size).includes(1))).toBe(true)
      }
      for (const weight of [0.65, 1.5]) {
        const mix = { shares: { [style]: 1 }, weight }
        const masks = await Promise.all([false, true].map(async separate =>
          pathMask((await composeMixed({ [style]: source }, text, mix, { separate })).d, 512)))
        // Thinning clamps a few points along the split. Both pieces should still weigh alike.
        const changed = masks[0].reduce((n, bit, i) => n + Number(bit !== masks[1][i]), 0)
        expect(changed).toBeLessThan(0.0002 * masks[0].length)
      }
    }
  })

  present(`stands a short tick on the frame of ⿱丿冊 in ${style}`, async () => {
    const [tick, frame] = (await draw('⿱丿冊')).map(p => p.box)
    expect(tick[3]).toBeLessThan(0.35 * frame[3])
    expect(tick[2]).toBeLessThan(0.35 * frame[2])
    expect(tick[1] + tick[3]).toBeGreaterThan(frame[1])
  })

  present(`stands a short tick on the frame of 囟 and 囱 drawn from their parts in ${style}`, async () => {
    for (const sequence of ['⿱㇒龱', '⿱㇒⿴囗夊']) {
      const [tick, frame] = (await draw(sequence)).map(p => p.box)
      expect(tick[2]).toBeLessThan(0.35 * frame[2])
      expect(tick[1] + tick[3]).toBeGreaterThan(frame[1])
    }
  })

  present(`draws the stems across 冄 as heavy as its legs, each with its operand, in ${style}`, async () => {
    const parts = await draw('⿰镸⿻冄〢')
    expect(parts.map(p => p.leaf)).toEqual([0, 1, 1, 2, 2])
    const [, frame, , left, right] = parts.map(p => p.box)
    expect(left[1]).toBeLessThan(frame[1])
    expect(left[0]).toBeGreaterThan(frame[0])
    expect(right[0] + right[2]).toBeLessThan(frame[0] + frame[2])
  })

  present(`spaces four legs evenly in ⿰⿻廾⿰丨丨戈 in ${style}`, async () => {
    const parts = await draw('⿰⿻廾⿰丨丨戈')
    expect(parts.map(p => p.leaf)).toEqual([0, 0, 0, 1, 2, 3])
    const [, last, , second, third] = parts.map(p => p.box[0] + p.box[2] / 2)
    expect(Math.abs((third - second) - (last - third))).toBeLessThan(6)
  })

  present(`stands two stems between the sides of a body of bars in ${style}`, async () => {
    const middle = (/** @type {any} */ p) => p.box[0] + p.box[2] / 2
    for (const seq of ['⿰木⿻𫜹⿰丨丨', '⿰木⿻⺕⿰丨丨', '⿰木⿻口⿰丨丨', '⿰木⿻三⿰丨丨', '⿳木木⿳木木⿻口⿰丨丨']) {
      const parts = await draw(seq)
      const stems = parts.slice(-2), own = parts.slice(seq.startsWith('⿳') ? 4 : 1, -2)
      const left = Math.min(...own.map(p => p.box[0])), right = Math.max(...own.map(p => p.box[0] + p.box[2]))
      for (const stem of stems) {
        expect(middle(stem)).toBeGreaterThan(left + 0.2 * (right - left))
        expect(middle(stem)).toBeLessThan(right - 0.2 * (right - left))
      }
      expect(middle(stems[1]) - middle(stems[0])).toBeGreaterThan(0.2 * (right - left))
    }
  })

  present(`keeps every stroke of a barred frame with its operand in ${style}`, async () => {
    expect(new Set((await draw('⿰⿻𦉫一⿻冄〢')).map(p => p.leaf))).toEqual(new Set([0, 1, 2, 3]))
    expect(new Set((await draw('⿰氵⿱丿𠕁')).map((p, i) => p.leaf ?? i))).toEqual(new Set([0, 1, 2]))
  })
}

it('follows a sloping bar at each stem and shifts the pair off an inset right wall', async () => {
  const { Composer } = await import('../src/compose.js')
  const strip = (left, right, foot, top, rise = 0) => {
    const light = Float64Array.of(left, foot, right, foot + rise, right, top + rise, left, top)
    return { light, heavy: light, ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]] }
  }
  const contours = [strip(0, 128, 4, 12, 16), strip(0, 128, 100, 108, 16), strip(96, 104, 0, 128)]
  const frame = [0, 0, 128, 128]
  const font = {
    excluded: () => false,
    node: () => [{ part: { contours }, weight: [0, 0], source: frame, target: frame }],
    innerStems: (at, box, foot, top) => at.map(f => ({ target: [128 * f - 2, foot, 128 * f + 2, top] })),
  }
  for (const name of ['口', '彐', '𫜹', '二']) {
    const [, a, b] = Composer.prototype.stemsBetween.call(font, [name, '〢'], frame)
    for (const [i, stem] of [a, b].entries()) {
      const [left, bottom, right, top] = stem.target, x = (left + right) / 256
      if (name === '二') {
        expect([bottom, top]).toEqual([0, 128])
        continue
      }
      const shares = name === '口' ? [0.35, 0.65] : [0.36, 0.67]
      expect(x).toBeCloseTo(shares[i] * 0.75 / 0.9, 4)
      expect(Math.abs(bottom - (8 + 16 * x))).toBeLessThan(0.6)
      expect(Math.abs(top - (name === '口' ? 104 + 16 * x : 128))).toBeLessThan(0.6)
    }
  }
  // The top of 吕 is narrower and shifted to the right. Both legs must fit both boxes.
  contours.splice(0, contours.length, strip(8, 16, 0, 64), strip(112, 120, 0, 64),
    strip(36, 44, 64, 128), strip(104, 112, 64, 128))
  const [, l, r] = Composer.prototype.stemsBetween.call(font, ['吕', '〢'], frame)
  expect((l.target[0] + r.target[2]) / 2).toBeCloseTo(74)
  expect(l.target[0]).toBeGreaterThan(44)
  expect(r.target[2]).toBeLessThan(104)
  contours.splice(0, contours.length, strip(0, 128, 4, 6, 32), strip(0, 128, 88, 90, 32))
  const [, ...pair] = Composer.prototype.stemsBetween.call(font, ['口', '〢'], frame)
  for (const { target: [left, foot, right, top] } of pair) {
    const rise = (left + right) / 8
    expect(Math.abs(foot - (5 + rise))).toBeLessThan(0.6)
    expect(Math.abs(top - (89 + rise))).toBeLessThan(0.6)
  }

  // Flared stem: seated ends trim flares to the mid-shaft [4, 8]; free ends keep them.
  const flaredPts = Float64Array.of(5, 0, 7, 0, 8, 24, 8, 108, 14, 128, 4, 128, 4, 24)
  const flaredPart = {
    box: [4, 0, 14, 128],
    rigid: true,
    contours: [{
      light: flaredPts,
      heavy: flaredPts.slice(),
      ops: [['M', 1, false], ...Array.from({ length: 6 }, () => ['L', 1, false])],
    }],
  }
  const flaredFont = {
    excluded: () => false,
    node: () => [{ part: { contours: [strip(0, 128, 4, 12), strip(0, 128, 100, 108)] }, weight: [0, 0], source: frame, target: frame }],
    innerStems: (at, box, foot, top) => at.map(f => ({
      part: flaredPart,
      source: flaredPart.box,
      target: [128 * f - 5, foot, 128 * f + 5, top],
    })),
  }
  for (const p of Composer.prototype.stemsBetween.call(flaredFont, ['口', '〢'], frame).slice(1)) {
    expect(p.part.box[0]).toBeCloseTo(4, 1)
    expect(p.part.box[2]).toBeCloseTo(8, 1)
    expect(p.part.contours[0].light.length).toBe(p.part.contours[0].heavy.length)
  }
  for (const p of Composer.prototype.stemsBetween.call(flaredFont, ['𫜹', '〢'], frame).slice(1)) {
    expect(p.part.box[0]).toBeCloseTo(4, 1)
    expect(p.part.box[2]).toBeCloseTo(14, 1)
    expect(p.part.box[1]).toBeGreaterThan(24)
  }
  for (const p of Composer.prototype.stemsBetween.call(flaredFont, ['二', '〢'], frame).slice(1)) {
    expect(p.part.box).toEqual([4, 0, 14, 128])
  }
})

it('synthesizes native ⺕ from 彐 with a protruding middle bar and preloads 彐', async () => {
  const { Composer } = await import('../src/compose.js')
  const { partInk, pointsBox } = await import('../src/geometry.js')
  expect(designedSources(['⿰', '木', ['⿻', '⺕', ['⿰', '丨', '丨']]])).toContain('彐')
  const rect = (x0, y0, x1, y1) => {
    const light = Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1)
    return { light, heavy: light.slice(), ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]] }
  }
  const base = { contours: [rect(160, 0, 840, 680), rect(250, 280, 670, 360)], box: [160, 0, 840, 680] }
  const fake = Object.create(Composer.prototype)
  fake.exclude = new Set()
  fake.excluded = ch => fake.exclude.has(ch)
  fake.renderKey = ch => ch
  fake.faceStroke = ch => ch
  fake.rec = () => null
  fake.formRecord = () => null
  fake.glyphRecord = () => null
  fake.drawnGlyph = ch => (ch === '彐' ? base : null)
  const snout = fake.snoutTwoGlyph(false)
  expect(snout?.contours.length).toBe(2)
  const barBox = pointsBox(snout.contours[1].light)
  expect(barBox[0]).toBeLessThan(160)
  expect(barBox[2]).toBeGreaterThan(840)
  expect(snout.contours[1].heavy.length).toBe(snout.contours[1].light.length)
  expect(fake.ink('⺕')).toBeCloseTo(partInk(snout), 6)
  expect(fake.ink('⺕')).toBeGreaterThan(partInk(base))
})
