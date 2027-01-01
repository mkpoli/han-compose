import { expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { bopomofoSource } from '../src/bopomofo.js'
import { matchLetters } from '../src/compose.js'
import { tangutSource } from '../src/tangut.js'
import { unicodeSource } from '../src/unicode.js'
import { pathRings, pointsBox, union } from '../src/geometry.js'
import { onlyBundled } from '../src/local.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { drawingSvg } from '../src/drawing-svg.js'
import { isLetter, parseDescription as parse, writeDescription as write } from '../src/tree.js'
import { files } from './fixtures/small-export.js'

const data = name => JSON.parse(gunzipSync(readFileSync(new URL(`../data/sources/${name}/outlines.json.gz`, import.meta.url))))
const outlines = data('bopomofo')
const source = fallback => bopomofoSource({ load: async () => outlines, fallback })

it('parses and draws all 75 Bopomofo letters as editable outline parts', async () => {
  expect(Object.keys(outlines.records)).toHaveLength(75)
  const local = source()
  for (const char of Object.keys(outlines.records)) {
    const sequence = `⿰ㄅ${char}`
    expect(isLetter(char)).toBe(true)
    expect(write(parse(sequence))).toBe(sequence)
    const drawn = await compose(local, sequence, { separate: true })
    expect(drawn.origins).toEqual(['glyph ㄅ', `glyph ${char}`])
    expect(drawn.parts).toHaveLength(2)
    expect(drawn.parts.every(part => part.d.length > 0)).toBe(true)
    const svg = drawingSvg(drawn)
    expect(svg).toContain('<path')
    expect(svg).not.toMatch(/NaN|Infinity|<text/)
  }
  for (const char of ['\u3104', '\u3130', '\u319F']) expect(isLetter(char)).toBe(false)
})

it('seats the separate middle dot in the printed x form of ㄏ in every face and layout', async () => {
  const load = name => JSON.parse(gunzipSync(readFileSync(new URL(`../data/unicode/outlines/${name.slice(8)}.json.gz`, import.meta.url))))
  const bounds = d => union(pathRings(d, 32).map(pointsBox))
  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
    const fallback = unicodeSource({ load })
    const local = bopomofoSource({ load: async () => outlines, fallback, style: fontStyle })
    for (const layout of ['composed', 'cells']) {
      const drawing = await compose(local, '⿸ㄏ·', { fontStyle, separate: true, layout })
      if (layout === 'cells') expect(drawing.parts.map(p => p.leaf)).toEqual([0, 1])
      expect(drawing.parts.map(p => p.origin.slice(-1))).toEqual(['ㄏ', '·'])
      const [letter, dot] = drawing.parts.map(p => bounds(p.d))
      const w = letter[2] - letter[0], h = letter[3] - letter[1]
      expect((dot[0] - letter[0]) / w).toBeCloseTo(0.69, 2)
      expect((letter[3] - dot[3]) / h).toBeCloseTo(0.30, 2)
      expect((dot[2] - dot[0]) / w).toBeCloseTo(0.16, 2)
      expect((dot[3] - dot[1]) / h).toBeCloseTo(0.18, 2)
    }
  }
})

it('carries a heavy outline for every letter, without a foreign or kindred donor', () => {
  for (const name of ['records', 'serif', 'fangsong', 'woodblock', 'regular', 'pen-writing']) for (const [char, { G }] of Object.entries(outlines[name])) {
    expect([name, char, G.p.some(([, , heavy]) => /[^A=]/.test(heavy))]).toEqual([name, char, true])
    expect(G.fixed).toBeUndefined()
    expect([G.v, G.f, G.k]).toEqual([1, undefined, undefined])
  }
})

/** The mean stroke of a drawn part: twice its area over the length of its outline. */
const strokeOf = part => {
  let area = 0, length = 0
  for (const ring of pathRings(part.d, 8)) for (let i = 0; i < ring.length; i += 2) {
    const [x, y] = [ring[i], ring[i + 1]], next = (i + 2) % ring.length, [u, v] = [ring[next], ring[next + 1]]
    area += (x * v - u * y) / 2
    length += Math.hypot(u - x, v - y)
  }
  return 2 * Math.abs(area) / length
}

it('leaves what a subtraction takes away out of the stroke letters are brought to', () => {
  const square = size => ({ contours: [{ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: Float64Array.of(0, 0, 0, 500, size, 500, size, 0), heavy: Float64Array.of(-9, 0, -9, 500, size + 9, 500, size + 9, 0) }] })
  const part = (size, origin, cut) => ({ part: square(size), source: [0, 0, size, 500], target: [0, 0, size, 500], weight: [0, 0], origin, cut })
  const weigh = cut => { const group = [part(60, 'glyph 丨', false), part(200, 'glyph 口', cut), part(40, 'glyph ㄅ', false)]; matchLetters(group, {}, [[60], [60]]); return group[2].weight[0] }
  expect(weigh(true)).toBeLessThan(weigh(false))
})

it('thickens the letters of a stack to the weight of a letter drawn whole', async () => {
  const stroke = strokeOf
  const stack = (await compose(source(), '⿳ㄑㄧㄥ')).parts.map(stroke)
  expect(Math.max(...stack) / Math.min(...stack)).toBeLessThan(1.3)
  const [whole] = (await compose(source(), 'ㄇ')).parts
  for (const part of (await compose(source(), '⿳ㄇㄧㄇ')).parts.filter(part => part.origin === 'glyph ㄇ')) {
    expect(stroke(part)).toBeGreaterThan(0.55 * stroke(whole))
  }
})

it('weighs the letters of a face by its own strokes without an export', async () => {
  // Twice area over perimeter in the primary-only Python drawing of ⿳ㄇㄧㄇ.
  for (const [style, stroke] of [['sans', 56.97], ['serif', 35.33], ['woodblock', 30.70],
    ['fangsong', 35.43], ['regular', 61.65], ['pen-writing', 38.18]]) {
    const drawn = await compose(bopomofoSource({ load: async () => outlines, style }), '⿳ㄇㄧㄇ', { fontStyle: style })
    for (const part of drawn.parts.filter(part => part.origin === 'glyph ㄇ')) expect(Math.abs(strokeOf(part) - stroke)).toBeLessThan(1)
  }
})

it('matches Python on a constructed Serif letter and a Pen Writing letter with a tiny loop', async () => {
  for (const [style, sequence, stroke] of [['serif', '⿳ㆽㄧㄇ', 29.25], ['pen-writing', '⿳ㄬㄧㄇ', 35.05]]) {
    const local = bopomofoSource({ load: async () => outlines, style })
    const { parts } = await compose(local, sequence, { fontStyle: style })
    expect(strokeOf(parts[0])).toBeCloseTo(stroke, 0)
  }
})

it('sets a Bopomofo syllable as a centered stack of letters', async () => {
  const local = source()
  const drawn = await compose(local, '⿳ㄙㄨㄥ')
  expect(drawn.origins).toEqual(['glyph ㄙ', 'glyph ㄨ', 'glyph ㄥ'])
  const boxes = drawn.parts.map(part => part.box)
  for (const box of boxes) {
    expect(box[0]).toBeGreaterThan(100)
    expect(box[2]).toBeLessThan(900)
    expect(box[2] - box[0]).toBeLessThan(500)
    expect(box[1]).toBeGreaterThanOrEqual(0)
    expect(box[1] + box[3]).toBeLessThanOrEqual(1000)
  }
  expect(boxes[0][1] + boxes[0][3]).toBeLessThanOrEqual(boxes[1][1])
  expect(boxes[1][1] + boxes[1][3]).toBeLessThanOrEqual(boxes[2][1])
  const two = await compose(local, '⿱ㄅㄞ')
  expect(two.origins).toEqual(['glyph ㄅ', 'glyph ㄞ'])
  expect(two.parts[0].box[1] + two.parts[0].box[3]).toBeLessThanOrEqual(two.parts[1].box[1])
})

it('combines Bopomofo with Han export records and bundled Tangut', async () => {
  const remote = createSource(async name => {
    const file = files[name]
    return file ? typeof file === 'string' ? new TextEncoder().encode(file).buffer : Uint8Array.from(file).buffer : null
  })
  const mixed = source(tangutSource({ load: async () => data('tangut'), fallback: remote }))
  const drawn = await compose(mixed, '⿲木ㄅ𘠁', { separate: true })
  expect(drawn.origins).toEqual(['glyph 木', 'glyph ㄅ', 'glyph 𘠁'])
  expect((await compose(source(tangutSource({ load: async () => data('tangut') })), '⿰ㄅ𘠁')).d.length).toBeGreaterThan(100)
  expect(onlyBundled('⿰ㄅ𘠁')).toBe(true)
  expect(onlyBundled('⿰ㄅ⬚')).toBe(true)
  expect(onlyBundled('⿰ㄅ木')).toBe(false)
  expect(onlyBundled('⿰ㄅ？')).toBe(false)
  expect(onlyBundled('⿰ㄅ!')).toBe(false)
})

it('draws open slots and retries a failed Bopomofo load', async () => {
  let calls = 0
  const local = bopomofoSource({ load: async () => { if (++calls === 1) throw new Error('offline'); return outlines } })
  await expect(local.ready()).rejects.toThrow('offline')
  expect((await compose(local, '⿱ㄅ⬚')).slots).toHaveLength(1)
  expect((await sketch(local, '⿱ㄅ⬚')).map(leaf => leaf.empty)).toEqual([false, true])
})

// Unicode's Bopomofo tone marks live in the Spacing Modifier Letters block.
it('draws Mandarin and extended Bopomofo tone marks', async () => {
  const local = unicodeSource({ load: async name => {
    const shard = name.slice('unicode/'.length)
    return JSON.parse(gunzipSync(readFileSync(new URL(`../data/unicode/outlines/${shard}.json.gz`, import.meta.url))))
  } })
  for (const char of 'ˉˊˇˋ˙˪˫') {
    const drawn = await compose(local, `⿰${char}⬚`, { separate: true })
    expect(drawn.origins).toContain(`glyph ${char}`)
    expect(drawn.parts[0].d.length).toBeGreaterThan(0)
  }
})

it('fits printed letters to the visible gap on either side of Han', async () => {
  const fallback = createSource(async name => {
    const file = files[name]
    return file ? typeof file === 'string' ? new TextEncoder().encode(file).buffer : Uint8Array.from(file).buffer : null
  })
  const local = source(fallback)
  for (const [sequence, split] of [['⿰木⿳ㄑ一ㄥ', 1], ['⿰⿳ㄑㄧㄥ木', 3], ['⿰口⿱ㄉㄚ', 1], ['⿰⿱ㄉㄚ口', 2]]) {
    const { parts } = await compose(local, sequence, { separate: true })
    const bounds = group => union(group.flatMap(p => pathRings(p.d, 32).map(pointsBox)))
    const [left, , end] = bounds(parts.slice(0, split)), [start, , right] = bounds(parts.slice(split))
    if (sequence.includes('口')) {
      const height = group => { const [, bottom, , top] = bounds(group); return top - bottom }
      const han = parts.filter(p => p.origin === 'glyph 口')
      const letters = parts.filter(p => p.origin !== 'glyph 口')
      expect(height(han) / height(letters)).toBeCloseTo(0.83, 1)
      expect((start - end) / (right - left)).toBeGreaterThan(0.018)
    } else expect((start - end) / (right - left)).toBeGreaterThan(0)
    expect((start - end) / (right - left)).toBeLessThan(0.031)
  }
})

it('requires a primary Han outline and respects exclusions on each side of a pair', async () => {
  const remote = createSource(async name => {
    const file = files[name]
    return file ? typeof file === 'string' ? new TextEncoder().encode(file).buffer : Uint8Array.from(file).buffer : null
  })
  const local = source(remote)
  for (const ch of ['木', 'ㄧ']) {
    await expect(compose(local, '⿰木⿳ㄑ一ㄥ', { exclude: [ch] })).rejects.toThrow()
  }
  const letters = source()
  await letters.ready()
  const old = letters.store
  letters.store = () => {
    const store = old()
    return { ...store, rec: key => key === '木' ? { G: { ...outlines.records['ㄑ'].G, bundled: true } } : store.rec(key) }
  }
  await expect(compose(letters, '⿰木ㄑ')).rejects.toThrow('No primary outline')
})
