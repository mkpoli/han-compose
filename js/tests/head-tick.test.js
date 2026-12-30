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

  present(`keeps every stroke of a barred frame with its operand in ${style}`, async () => {
    expect(new Set((await draw('⿰⿻𦉫一⿻冄〢')).map(p => p.leaf))).toEqual(new Set([0, 1, 2, 3]))
    expect(new Set((await draw('⿰氵⿱丿𠕁')).map((p, i) => p.leaf ?? i))).toEqual(new Set([0, 1, 2]))
  })
}
