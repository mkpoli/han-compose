import { expect, it } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { fill, groupRings } from '../src/geometry.js'
import { groupParts } from '../src/group-parts.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const styles = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const plain = '⿻于⿰丿飞'
const sliced = '⿻于⿰[:-1]丿飞'
const spellings = [plain, sliced, '⿻丁⿻丆飞', '⿻于⿷九⿱丿丶']

it('keeps each reading of the printed 飛 and 飜 editable in leaf order', async () => {
  const source = createSource(async name => files[name] ? new Uint8Array(Buffer.from(files[name])).buffer : null)
  for (const fontStyle of styles) {
    for (const prefix of ['', '⿰番']) {
      for (const ids of spellings) {
        const text = prefix + ids
        const result = await compose(source, text, { fontStyle, separate: true })
        const leaves = await sketch(source, text, { fontStyle })
        const count = (ids.includes('九') ? 4 : 3) + (prefix ? 1 : 0)
        expect(result.missing).toEqual([])
        expect(result.approximate).toEqual([])
        expect(groupParts(result.parts, leaves)?.map(g => g.parts)).toEqual(Array.from({ length: count }, (_, i) => [i]))
        expect(result.d).toBe((await compose(source, text, { fontStyle })).d)
      }
    }
  }
})

const mask = (...parts) => fill(groupRings(parts, 16), 500, [0, -120, 1000, 880])
const overlaps = (a, b) => a.some((v, i) => v && b[i])

it('places 飞 to the right of 丿 and extends only its bar for [:-1]', () => {
  for (const style of styles) {
    for (const prefix of ['', '⿰番']) {
      for (const ids of [plain, sliced]) {
        const parts = componentParts(prefix + ids, undefined, style)
        const [yu, sweep, wing] = parts.slice(-3)
        const [body, left, right] = [yu, sweep, wing].map(p => mask(p))
        expect(overlaps(body, left)).toBe(false)
        expect(overlaps(left, right)).toBe(ids === sliced)
        expect(overlaps(body, right)).toBe(true)
        if (ids === plain) expect(wing.target[0]).toBeGreaterThan(sweep.target[2])
        if (prefix) expect(parts[0].target[2]).toBeLessThan(sweep.target[0])
        expect(wing.target[1]).toBeLessThan(yu.target[1])
        expect(wing.target[3]).toBeLessThan(sweep.target[3])
        // Crossing strokes must add ink even in fonts with reversed winding.
        const joined = mask(yu, sweep, wing)
        expect(joined.every((v, i) => v === (body[i] || left[i] || right[i]))).toBe(true)
      }
    }
  }
})

it('joins 丿 to both lower bars in the two readings of 飛', () => {
  const region = [0, -120, 1000, 880]
  for (const style of styles) {
    for (const prefix of ['', '⿰番']) {
      const draw = ids => componentParts(prefix + ids, region, style, false)
      const ding = draw('⿻丁⿻丆飞')
      const jiu = draw('⿻于⿷九⿱丿丶')
      const [, combined, wing] = ding.slice(-3)
      const [bar, sweep] = combined.part.contours.map(c =>
        mask({ ...combined, part: { ...combined.part, contours: [c] } }))
      expect(overlaps(bar, sweep)).toBe(true)
      expect(overlaps(sweep, mask(wing))).toBe(true)
      expect(mask(...ding)).toEqual(mask(...jiu))
    }
  }
})

it('only consumes the modifier inside the fitted overlay', async () => {
  const data = { ...files, ...shards('g', ['丿', '飞'].map(c => [c, character(c, [[200, 0, 700, 800]])])) }
  const source = createSource(async name => data[name] ? new Uint8Array(Buffer.from(data[name])).buffer : null)
  const drawing = await compose(source, '⿱' + sliced + '⿰[:-1]丿飞')
  expect(drawing.approximate).toContain('⿰')
})

it('honours excluded outline donors and leaves ordinary 飛 and 飜 alone', () => {
  for (const style of styles) {
    for (const char of ['飛', '飜', '⿰番飛', '⿻于⿰丿九']) expect(componentParts(char, undefined, style)).toBeNull()
    for (const char of ['丁', '二', '丿', '飞', style === 'fangsong' ? '番' : '飜']) {
      expect(componentParts('⿰番' + plain, undefined, style, true, new Set([char]))).toBeNull()
    }
  }
})
