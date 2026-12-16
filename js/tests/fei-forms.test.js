import { expect, it } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { fill, groupRings } from '../src/geometry.js'
import { groupParts } from '../src/group-parts.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { files } from './fixtures/small-export.js'

const styles = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const plain = '⿰丿飞'
const spellings = [['⿻于' + plain, 3], ['⿻丁⿻丆飞', 3], ['⿻于⿷九⿱丿丶', 4], ['⿻于⿺九⿱丿丶', 4]]
const cases = [[plain, 2], ...spellings, ...spellings.map(([ids, count]) => ['⿰番' + ids, count + 1])]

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

it('joins 飞 to the right of 丿 without a gap or a crossing', () => {
  for (const style of styles) {
    for (const prefix of ['', '⿻于', '⿰番⿻于']) {
      const parts = componentParts(prefix + plain, undefined, style)
      const [sweep, wing] = parts.slice(-2)
      const left = mask(sweep)
      const right = mask(wing)
      expect(overlaps(left, right)).toBe(true)
      expect(protrudes(left, right)).toBe(false)
      // The joint must stay filled even in fonts with reversed winding.
      expect(mask(sweep, wing).every((v, i) => v === (left[i] || right[i]))).toBe(true)
      if (!prefix) continue
      const yu = parts.at(-3)
      const body = mask(yu)
      expect(overlaps(body, left)).toBe(false)
      expect(overlaps(body, right)).toBe(true)
      // The tip can tuck under 番 without touching its ink.
      if (prefix.includes('番')) expect(overlaps(mask(parts[0]), left)).toBe(false)
      expect(wing.target[1]).toBeLessThan(yu.target[1])
      expect(wing.target[3]).toBeLessThan(sweep.target[3])
      expect(mask(yu, sweep, wing).every((v, i) => v === (body[i] || left[i] || right[i]))).toBe(true)
    }
  }
})

it('joins 丿 to both lower bars in the connected readings of 飛', () => {
  const region = [0, -120, 1000, 880]
  for (const style of styles) {
    for (const prefix of ['', '⿰番']) {
      const draw = ids => componentParts(prefix + ids, region, style, false)
      const ding = draw('⿻丁⿻丆飞')
      const jiu = draw('⿻于⿷九⿱丿丶')
      expect(mask(...draw('⿻于⿺九⿱丿丶'))).toEqual(mask(...jiu))
      const [, combined, wing] = ding.slice(-3)
      const [bar, sweep] = combined.part.contours.map(c =>
        mask({ ...combined, part: { ...combined.part, contours: [c] } }))
      expect(overlaps(bar, sweep)).toBe(true)
      expect(mask(combined).every((v, i) => v === (bar[i] || sweep[i]))).toBe(true)
      expect(overlaps(sweep, mask(wing))).toBe(true)
      expect(mask(...ding)).toEqual(mask(...jiu))
    }
  }
})

it('aligns all readings beside 番 and centres the hook between the two legs', () => {
  const region = [0, -120, 1000, 880]
  // Read across the stems below the last horizontal, above the curved feet.
  const scan = part => mask(part).subarray(300 * 500, 301 * 500)
  for (const style of styles) {
    const draw = ids => componentParts('⿰番' + ids, region, style, false)
    const connected = draw('⿻丁⿻丆飞')
    const printed = draw('⿻于' + plain)
    expect(mask(printed[0])).toEqual(mask(connected[0]))
    expect(printed[2].target[1]).toBeCloseTo(connected[2].target[1], 2)
    for (const [fan, hook, sweep, wing] of [printed, connected]) {
      expect(overlaps(mask(fan), mask(hook, sweep, wing))).toBe(false)
      expect(Math.abs(fan.target[1] - sweep.target[1])).toBeLessThan(30)
      expect(Math.abs(fan.target[1] - wing.target[1])).toBeLessThan(60)
      const [left, centre, right] = [sweep, hook, wing].map(scan)
      const before = centre.indexOf(1) - left.lastIndexOf(1)
      const after = right.indexOf(1) - centre.lastIndexOf(1)
      expect(Math.min(before, after)).toBeGreaterThan(0)
      expect(Math.abs(before - after)).toBeLessThan(10)
    }
  }
})

it('honours excluded outline donors and leaves ordinary 飛 and 飜 alone', () => {
  for (const style of styles) {
    for (const char of ['飛', '飜', '⿰番飛', '⿻于⿰丿九', '⿺九⿱丿丶']) expect(componentParts(char, undefined, style)).toBeNull()
    for (const char of ['九', '飞']) {
      expect(componentParts(plain, undefined, style, true, new Set([char]))).toBeNull()
    }
    const bar = style === 'regular' ? '于' : '二'
    const donors = ['丁', bar, '飞', style === 'fangsong' ? '番' : '飜']
    if (style !== 'sans' && style !== 'serif') donors.push('九')
    for (const [ids] of spellings) {
      for (const char of donors) {
        expect(componentParts('⿰番' + ids, undefined, style, true, new Set([char]))).toBeNull()
      }
      expect(componentParts(ids, undefined, style, true, new Set([bar]))).toBeNull()
    }
  }
})
