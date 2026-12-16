import { expect, it } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { fill, groupRings } from '../src/geometry.js'
import { groupParts } from '../src/group-parts.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

const styles = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const plain = '⿰丿飞'
const sliced = '⿰[:-1]丿飞'
const spellings = [['⿻于' + plain, 3], ['⿻于' + sliced, 3], ['⿻丁⿻丆飞', 3], ['⿻于⿷九⿱丿丶', 4]]
const cases = [[plain, 2], [sliced, 2], ...spellings, ...spellings.map(([ids, count]) => ['⿰番' + ids, count + 1])]

it('keeps each reading of the printed 飛 and 飜 editable in leaf order', async () => {
  const source = createSource(async name => files[name] ? new Uint8Array(Buffer.from(files[name])).buffer : null)
  for (const fontStyle of styles) {
    for (const [text, count] of cases) {
      const result = await compose(source, text, { fontStyle, separate: true })
      const leaves = await sketch(source, text, { fontStyle })
      expect(result.missing).toEqual([])
      expect(result.approximate).toEqual([])
      expect(groupParts(result.parts, leaves)?.map(g => g.parts)).toEqual(Array.from({ length: count }, (_, i) => [i]))
      expect(result.d).toBe((await compose(source, text, { fontStyle })).d)
    }
  }
})

const mask = (...parts) => fill(groupRings(parts, 16), 500, [0, -120, 1000, 880])
const overlaps = (a, b) => a.some((v, i) => v && b[i])

// A gap and a crossing can both hide inside overlapping bounding boxes.
function protrudes(left, right) {
  for (let start = 0; start < left.length; start += 500) {
    const a = left.subarray(start, start + 500).indexOf(1)
    const b = right.subarray(start, start + 500).indexOf(1)
    if (b >= 0 && b < a) return true
  }
  return false
}

it('joins 飞 to the right of 丿 and extends its bar across 丿 only for [:-1]', () => {
  for (const style of styles) {
    for (const prefix of ['', '⿻于', '⿰番⿻于']) {
      for (const ids of [plain, sliced]) {
        const parts = componentParts(prefix + ids, undefined, style)
        const [sweep, wing] = parts.slice(-2)
        const left = mask(sweep)
        const right = mask(wing)
        expect(overlaps(left, right)).toBe(true)
        expect(protrudes(left, right)).toBe(ids === sliced)
        // The joint must stay filled even in fonts with reversed winding.
        expect(mask(sweep, wing).every((v, i) => v === (left[i] || right[i]))).toBe(true)
        if (!prefix) continue
        const yu = parts.at(-3)
        const body = mask(yu)
        expect(overlaps(body, left)).toBe(false)
        expect(overlaps(body, right)).toBe(true)
        if (prefix.includes('番')) expect(parts[0].target[2]).toBeLessThan(sweep.target[0])
        expect(wing.target[1]).toBeLessThan(yu.target[1])
        expect(wing.target[3]).toBeLessThan(sweep.target[3])
        expect(mask(yu, sweep, wing).every((v, i) => v === (body[i] || left[i] || right[i]))).toBe(true)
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

it('only consumes modifiers on fitted rows', async () => {
  const data = { ...files, ...shards('g', ['丿', '飞'].map(c => [c, character(c, [[200, 0, 700, 800]])])) }
  const source = createSource(async name => data[name] ? new Uint8Array(Buffer.from(data[name])).buffer : null)
  const fitted = await compose(source, '⿱⿻于' + sliced + sliced)
  expect(fitted.approximate).not.toContain('⿰')
  const drawing = await compose(source, '⿱⿻于' + sliced + '⿰[:-1]飞丿')
  expect(drawing.approximate).toContain('⿰')
})

it('honours excluded outline donors and leaves ordinary 飛 and 飜 alone', () => {
  for (const style of styles) {
    for (const char of ['飛', '飜', '⿰番飛', '⿻于⿰丿九']) expect(componentParts(char, undefined, style)).toBeNull()
    for (const char of ['九', '飞']) {
      expect(componentParts(plain, undefined, style, true, new Set([char]))).toBeNull()
    }
    const donors = ['丁', '二', '飞', style === 'fangsong' ? '番' : '飜']
    if (style !== 'sans' && style !== 'serif') donors.push('九')
    for (const char of donors) {
      expect(componentParts('⿰番⿻于' + plain, undefined, style, true, new Set([char]))).toBeNull()
    }
  }
})
