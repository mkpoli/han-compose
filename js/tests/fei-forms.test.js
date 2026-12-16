import { expect, it } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { fill, groupRings } from '../src/geometry.js'
import { groupParts } from '../src/group-parts.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { files } from './fixtures/small-export.js'

const styles = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const fei = '⿻于⿰丿飞'
const spellings = [fei, '⿻丁⿻丆飞', '⿻于⿷九⿱丿丶']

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

it('joins the left sweep to the middle bar in 飛 and only the bottom bar in 飜', () => {
  for (const style of styles) {
    for (const prefix of ['', '⿰番']) {
      const parts = componentParts(prefix + fei, undefined, style)
      const [yu, sweep, wing] = parts.slice(-3)
      const mask = p => fill(groupRings([p], 16), 500, [0, -120, 1000, 880])
      const [body, left, right] = [yu, sweep, wing].map(mask)
      const overlaps = (a, b) => a.some((v, i) => v && b[i])
      // Crossing strokes must add ink even in fonts with reversed winding.
      const joined = fill(groupRings([yu, sweep, wing], 16), 500, [0, -120, 1000, 880])
      expect(joined.every((v, i) => v === (body[i] || left[i] || right[i]))).toBe(true)
      expect(overlaps(body, left)).toBe(!prefix)
      expect(overlaps(left, right)).toBe(true)
      expect(overlaps(body, right)).toBe(true)
      expect(wing.target[1]).toBeLessThan(yu.target[1])
      expect(wing.target[3]).toBeLessThan(sweep.target[3])
      if (prefix) expect(parts[0].target[2]).toBeLessThan(sweep.target[0])
    }
  }
})

it('honours excluded outline donors and leaves ordinary 飛 and 飜 alone', () => {
  for (const style of styles) {
    for (const char of ['飛', '飜', '⿰番飛', '⿻于⿰丿九']) expect(componentParts(char, undefined, style)).toBeNull()
    for (const char of ['丁', '二', '丿', '飞', style === 'fangsong' ? '番' : '飜']) {
      expect(componentParts('⿰番' + fei, undefined, style, true, new Set([char]))).toBeNull()
    }
  }
})
