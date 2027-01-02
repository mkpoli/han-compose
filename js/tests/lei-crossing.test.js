import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { fitLeiCrossing } from '../src/lei-crossing.js'
import { compose } from '../src/loader.js'
import { exportSource } from './parity/parity.js'
import { fill, pathRings, pointsBox, union } from '../src/geometry.js'

const root = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const faces = {
  sans: 'sans-c66fb03-siblings-b1b061e',
  serif: 'serif-bdfd736-siblings-b1b061e',
  woodblock: 'woodblock-bb67056',
  fangsong: 'fangsong-bb67056',
  regular: 'regular-bb67056',
  'pen-writing': 'pen-writing-bb67056',
}

for (const [fontStyle, dir] of Object.entries(faces)) {
  it.skipIf(!existsSync(join(root, dir)))(`seats the four parts of 《篇海》 row 70 in ${fontStyle}`, async () => {
    const src = exportSource(join(root, dir))
    const result = await compose(src, '⿱畾⿱㇒⿻一止', { fontStyle, separate: true })
    expect(result.parts.map(p => p.origin)).toEqual(['host 疊', 'host 采', 'glyph 一', 'glyph 止'])
    expect(result.parts.map(p => p.leaf)).toEqual([0, 1, 2, 3])
    const box = union(pathRings(result.d, 32).map(pointsBox))
    const [fields, slash, bar, stop] = result.parts.map(p => fill(pathRings(p.d, 32), 384, box))
    // Sample the upright below ㇒ and above 一, then the foot beyond it.
    const stem = stop.slice(263 * 384, 264 * 384)
    const left = stem.indexOf(1), right = stem.lastIndexOf(1)
    expect(left).toBeGreaterThan(0)
    expect(Math.abs((left + right) / 2 - 192)).toBeLessThan(7)
    expect(stop.filter((v, i) => v && i % 384 === 261 && i >= 350 * 384).length).toBeGreaterThanOrEqual(6)
    const plain = await compose(src, '⿱畾⿱㇒⿻一止', { fontStyle, separate: true, plain: true })
    const plainBox = union(pathRings(plain.d, 32).map(pointsBox))
    const [, tip, , upright] = plain.parts.map(p => fill(pathRings(p.d, 32), 384, plainBox))
    expect(tip.some((v, i) => v && upright[i])).toBe(true)
    for (const ink of [stop, upright]) {
      for (let y = 260; y < 306; y++) {
        const row = ink.slice(y * 384 + 165, y * 384 + 220)
        expect(row.indexOf(1)).toBeGreaterThanOrEqual(0)
        expect(row.lastIndexOf(1) - row.indexOf(1) + 1).toBe(row.filter(Boolean).length)
      }
    }
    expect(slash.some((v, i) => v && fields[i])).toBe(false)
    expect(slash.some((v, i) => v && stop[i])).toBe(true)
    expect(bar.some((v, i) => v && stop[i])).toBe(true)
    expect(bar.every((v, i) => !v || !stop[i] || Math.abs(i % 384 - 192) < 65)).toBe(true)
  }, 30000)
}

it('rejects foreign and related-font contours even when a record claims ownership', () => {
  for (const flag of ['foreign', 'kindred']) {
    const contour = { light: [0, 9, 1, 10], heavy: [0, 9, 1, 10] }
    const glyph = { contours: [contour], box: [0, 0, 10, 10] }
    const composer = {
      hosted: true, ruleOn: () => true, own: () => true, excluded: () => false, forced: () => false,
      glyph: () => glyph, cutStroke: () => ({ contours: [{ ...contour, [flag]: true }] }),
    }
    const parts = [{ origin: 'ordinary' }]
    fitLeiCrossing(composer, parts)
    expect(parts).toEqual([{ origin: 'ordinary' }])
  }
})

it.skipIf(!existsSync(join(root, faces.regular)))('uses the same crossing with aliases, marks or unrelated exclusions', async () => {
  const src = exportSource(join(root, faces.regular))
  const options = { fontStyle: 'regular', separate: true }
  const seq = '⿱畾⿱㇒⿻一止'
  const original = await compose(src, seq, options)
  expect((await compose(src, '⿱畾⿱丿⿻㇐止', options)).d).toBe(original.d)
  for (const text of [seq, seq + '\u0301']) {
    const result = await compose(src, text, { ...options, exclude: ['木'] })
    expect(result.parts.slice(0, 4).map(p => p.origin)).toEqual(['host 疊', 'host 采', 'glyph 一', 'glyph 止'])
  }
}, 60000)
