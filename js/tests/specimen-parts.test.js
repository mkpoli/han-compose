import { describe, expect, it } from 'bun:test'
import { componentDrawing, componentParts } from '../src/component-forms.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { pathMask, pointsBox, pathRings, svgPath } from '../src/geometry.js'
import { character, files, records, shardOf, shards } from './fixtures/small-export.js'
// Native 与 outlines from Nôm Na Tống 5.20, Zhuque FangSong 0.212, CNS11643 TW-Kai,
// and Noto Sans and Serif CJK JP (SIL OFL, export 6290a89809fd).
import jyuFrames from './fixtures/jyu-frame.json' with { type: 'json' }
// Kureedo Full (SIL OFL, export ce3eaafda8f9) supplies separate strokes.
import pen from './fixtures/jyu-pen.json' with { type: 'json' }
import frames from '../data/bow-frame.json' with { type: 'json' }
import { Composer, designedSources } from '../src/compose.js'
import { containsSpecimen, specimenFor } from '../src/specimen-parts.js'

const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node

describe('specimen-parts and JYN00003 Woodblock layouts across all six faces', () => {
  it('provides a bundled 7-leaf Woodblock JYN00003 editorial form for 寫 variants', () => {
    for (const [seq, leaves] of [
      ['⿳宀⿰丨⿴⿻冂一一⿹𠃌灬', 7],
      ['⿱宀⿱⿰丨⿴⿻冂一一⿹𠃌灬', 7],
      ['⿱⿰丨⿴⿻冂一一⿹𠃌灬', 6],
    ]) {
      const parts = componentParts(seq, undefined, 'woodblock')
      expect(parts).toHaveLength(leaves)
      expect(parts?.every(p => p.origin.includes('JYN00003 editorial (Nôm Na Tống)'))).toBe(true)
      expect(componentDrawing(seq, 'woodblock')?.d).not.toMatch(/NaN|Infinity/)
    }
    expect(new Set(['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'].map(s => componentDrawing('⿳宀⿰丨⿴⿻冂一一⿹𠃌灬', s)?.d)).size).toBe(6)
  })

  it('applies the weighted FangSong gourd layout for ⿱㼌瓜 without regressing Pen', () => {
    const tree = ['⿱', '㼌', '瓜']
    const fs = specimenFor(tree, 'fangsong', keyOf)
    expect(fs).toHaveLength(2)
    expect(fs?.[0]).toHaveLength(2)
    expect(fs?.[1]).toHaveLength(1)
    for (const style of ['sans', 'serif', 'woodblock', 'regular', 'pen-writing']) {
      expect(specimenFor(tree, style, keyOf)).toBeNull()
    }
  })

  it('covers all six faces for JYN00001 與 variant ⿹⿺㇉一卄', () => {
    const tree = ['⿹', ['⿺', '㇉', '一'], '卄']
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      expect(specimenFor(tree, style, keyOf)).not.toBeNull()
      expect(containsSpecimen('⿹⿺㇉一卄', style)).toBe(true)
      const sources = designedSources(tree, style)
      expect(sources).toContain('与')
      expect(sources).toContain('艹')
    }
  })
})

for (const [fontStyle, frame] of Object.entries(jyuFrames)) {
  it(`separates all three JYN00001 leaves in ${fontStyle}`, async () => {
    const sequence = '⿹⿺㇉一卄'
    const source = cornerSource(frame)
    const leaves = await sketch(source, sequence, { fontStyle })
    const whole = await compose(source, sequence, { fontStyle })
    const separate = await compose(source, sequence, { fontStyle, separate: true })
    expect(leaves.map(leaf => leaf.index)).toEqual([0, 1, 2])
    expect(separate.origins.slice(0, 2)).toEqual(['㇉ from 与', '一 from 与'])
    expect(separate.parts).toHaveLength(3)
    expect(leaves.map(leaf => leaf.box).slice(0, 2)).toEqual(separate.parts.slice(0, 2).map(part => part.box))
    expect(whole.origins[0]).toBe(['sans', 'serif'].includes(fontStyle) ? '㇉ from 与' : '⿺㇉一 from 与')
    expect(pathMask(separate.d, 512)).toEqual(pathMask(whole.d, 512))
  })
}

function cornerSource(frame, unavailable = () => false) {
  const grass = character('卄', [[140, 350, 860, 410], [250, 220, 300, 600], [630, 180, 680, 610]])
  const glyphs = frame === null ? { ...records, ...pen } : {
    ...records, 与: { G: frame }, 艹: grass, 卄: grass,
    '㇉': character('㇉', [[200, 400, 250, 800], [200, 400, 820, 450], [770, 40, 820, 450]]),
    一: character('一', [[120, 300, 900, 360]]),
  }
  const data = { ...files, ...shards('g', Object.entries(glyphs)) }
  return createSource(async name => {
    if (unavailable(name)) throw new Error('unavailable ' + name)
    return data[name] ? new Blob([data[name]]).arrayBuffer() : null
  })
}

for (const [fontStyle, frame] of Object.entries({ ...jyuFrames, 'pen-writing': null })) {
  for (const layout of ['composed', 'cells']) {
    it(`joins the upper bar in either order in ${fontStyle} ${layout}`, async () => {
      const src = cornerSource(frame)
      for (const body of ['口', '卄']) for (const reverse of [false, true]) {
        const seq = reverse ? '⿺⿹㇉' + body + '一' : '⿹⿺㇉一' + body
        const cold = await sketch(src, seq, { fontStyle })
        const drawing = await compose(src, seq, { fontStyle, layout, separate: true })
        const whole = await compose(src, seq, { fontStyle, layout })
        expect(pathMask(drawing.d, 384)).toEqual(pathMask(whole.d, 384))
        const [hook, bar, lower] = [0, reverse ? 2 : 1, reverse ? 1 : 2].map(i => drawing.parts[i])
        expect(hook.origin).toBe(frame ? '㇉ from 与' : 'glyph ㇉')
        expect(bar.origin).toBe(frame ? '一 from 与' : 'glyph 一')
        expect(bar.box[1] + bar.box[3]).toBeLessThan(lower.box[1])
        if (body === '卄') expect(lower.box[2]).toBeGreaterThan(lower.box[3])
        const ink = pathMask(hook.d, 512)
        expect(pathMask(lower.d, 512).some((v, i) => v && ink[i])).toBe(false)
        if (layout === 'composed') expect(cold.map(p => p.box)).toEqual(drawing.parts.map(p => p.box))
      }
    })
  }
}

it('preserves the lower subtree and the following leaf in a row', async () => {
  const src = cornerSource(jyuFrames.regular)
  const opts = { fontStyle: 'regular', layout: 'cells', separate: true }
  const drawing = await compose(src, '⿰⿺⿹㇉⿰口口一木', opts)
  expect(drawing.parts.map(p => p.leaf)).toEqual([0, 1, 2, 3, 4])
  expect(drawing.origins[3]).toBe('一 from 与')
  const empty = await compose(src, '⿺⿹㇉⬚一', opts)
  expect(empty.slots.map(s => s.index)).toEqual([0])
  expect(empty.slots[0].box[1]).toBeGreaterThan(empty.parts[1].box[1])
})

it('requires an upper 一 and a matching 与 outline', async () => {
  const opts = { fontStyle: 'regular', separate: true }
  const src = cornerSource(jyuFrames.regular)
  for (const seq of ['⿺⿹㇉一口', '⿸⿺㇉一口', '⿹⿺㇉口口'])
    expect((await compose(src, seq, opts)).origins).not.toContain('一 from 与')
  const seq = '⿹⿺㇉一口'
  expect((await compose(src, seq, { ...opts, exclude: ['与'] })).origins).not.toContain('一 from 与')
  expect((await compose(cornerSource(jyuFrames.woodblock), seq, opts)).origins).not.toContain('一 from 与')
})

it('retries an unavailable 与 cut without hiding failures for a written 与', async () => {
  let offline = true
  const src = cornerSource(jyuFrames.regular, name => offline && name === shardOf('g', '与'))
  const opts = { fontStyle: 'regular', separate: true }
  const seq = '⿺⿹㇉口一'
  expect((await compose(src, seq, opts)).origins).not.toContain('一 from 与')
  await expect(compose(src, '⿰与' + seq, opts)).rejects.toThrow('unavailable')
  offline = false
  expect((await compose(src, seq, opts)).origins).toContain('一 from 与')
})

for (const layout of ['composed', 'cells']) {
  it(`preserves visible bounds beside a specimen or an empty slot in ${layout}`, async () => {
    const src = cornerSource(jyuFrames.fangsong)
    const opts = { fontStyle: 'fangsong', layout, separate: true }
    const bounds = d => pointsBox(pathRings(d, 32).flat())
    for (const seq of ['⿰⿹⿺㇉一口⿹⿺㇉一卄', '⿺⿹㇉⬚一', '⿹⿺㇉一⬚']) {
      const result = await compose(src, seq, opts)
      const ordinary = new Composer(src.store(), { ...opts, disableRules: ['yu-stroke-frame'] })
      const previous = layout === 'cells' ? ordinary.cellLayout(ordinary.parse(seq)) : ordinary.compose(seq)
      if (layout === 'composed' && seq.includes('卄')) expect(previous.filter(p => p.origin === '一 from 与')).toHaveLength(1)
      const before = bounds(svgPath(previous.filter(p => p.empty === undefined)))
      bounds(result.d).forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(1))
      for (const { box } of result.slots) {
        expect(box[0]).toBeGreaterThanOrEqual(0)
        expect(box[2]).toBeGreaterThan(0)
        expect(box[0] + box[2]).toBeLessThan(1000)
      }
    }
  })
}

it('keeps the frame and uses the written 卄 when 艹 is unavailable', async () => {
  const src = cornerSource(jyuFrames.fangsong, name => name === shardOf('g', '艹'))
  const opts = { fontStyle: 'fangsong', separate: true }
  for (const seq of ['⿺⿹㇉卄一', '⿹⿺㇉一卄']) {
    const result = await compose(src, seq, opts)
    expect(result.origins).toContain('一 from 与')
    expect(result.origins).toContain('glyph 卄')
  }
})

it('keeps the empty lower slot clear of the Pen writing tip', async () => {
  const src = cornerSource(null)
  for (const layout of ['composed', 'cells']) {
    const drawing = await compose(src, '⿺⿹㇉⬚一', { fontStyle: 'pen-writing', layout })
    const [x, y, w, h] = drawing.slots[0].box
    const ink = pathMask(drawing.d, 1000)
    expect(ink.some((v, i) => v && i % 1000 >= x && i % 1000 < x + w &&
      Math.floor(i / 1000) >= y && Math.floor(i / 1000) < y + h)).toBe(false)
  }
})

function connected(mask, size) {
  const ink = mask.slice()
  const stack = [ink.findIndex(Boolean)]
  if (stack[0] < 0) return false
  while (stack.length) {
    const i = stack.pop()
    if (!ink[i]) continue
    ink[i] = 0
    for (const j of [i - size, i + size, i - 1, i + 1]) if (ink[j]) stack.push(j)
  }
  return !ink.some(Boolean)
}

for (const [fontStyle, face] of Object.entries(frames)) {
  it(`closes both turns of 弓 around 囗 in ${fontStyle} (#1053)`, async () => {
    const sequence = '⿴⿻弓𠃊⿴囗⿻⿰丿丿丶'
    const manifest = {
      ...JSON.parse(files['manifest.json']), style: fontStyle,
      composer: { font_sha256: { [face.font]: face.sha256 } },
    }
    const data = { ...files, 'manifest.json': JSON.stringify(manifest) }
    const src = createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
    const preview = await sketch(src, sequence, { fontStyle })
    const drawing = await compose(src, sequence, { fontStyle, separate: true })
    expect(drawing.parts).toHaveLength(6)
    const [bow, foot, box, ...strokes] = drawing.parts
    expect(bow.origin).toStartWith('components 囗')
    expect(preview.map(p => p.box)).toEqual(drawing.parts.map(p => p.box))
    expect(box.box[2]).toBeGreaterThan(foot.box[2] * 0.6)
    expect(box.box[3]).toBeGreaterThan(foot.box[3] * 0.4)
    const mask = parts => pathMask(parts.map(p => p.d).join(''), 512)
    const frame = mask([bow, foot]), inner = mask([box]), crossing = mask(strokes)
    expect(connected(mask([bow]), 512)).toBe(true)
    expect(connected(frame, 512)).toBe(true)
    expect(connected(crossing, 512)).toBe(true)
    if (fontStyle === 'sans') {
      // The inner box closes flush and all four gaps around it and the turns stay open.
      const rows = Array.from({ length: 512 }, (_, y) => inner.slice(512 * y, 512 * (y + 1))).filter(row => row.some(Boolean))
      expect(rows[0]).toEqual(rows.at(-1))
      expect(rows[0].filter(Boolean)).toHaveLength(rows[0].lastIndexOf(1) - rows[0].indexOf(1) + 1)
      const center = Array.from({ length: 512 }, (_, y) => frame[y * 512 + 256] || inner[y * 512 + 256])
      const edges = center.flatMap((v, i) => i && v !== center[i - 1] ? [i] : [])
      expect(edges).toHaveLength(12)
      const gaps = [1, 3, 5, 9].map(i => edges[i + 1] - edges[i])
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(3)
    }
    const [first, second, dot] = strokes.map(p => mask([p]))
    expect(first.some((v, i) => v && second[i])).toBe(false)
    for (const fall of [first, second]) expect(fall.some((v, i) => v && dot[i])).toBe(true)
    expect(strokes[0].box[1]).toBeLessThan(strokes[1].box[1])
    expect(inner.some((v, i) => v && (frame[i] || crossing[i]))).toBe(false)
    const whole = await compose(src, sequence, { fontStyle })
    expect(whole.d).toBe(drawing.d)
    const donors = new Set(face.parts.flatMap(p => [...p.donors]))
    for (const key of ['弓', '𠃊', '丿', '⿻弓𠃊', '⿰丿丿', ...donors]) {
      await expect(compose(src, sequence, { fontStyle, exclude: [key] })).rejects.toThrow('No primary strokes')
    }
    manifest.composer.font_sha256[face.font] = 'other'
    data['manifest.json'] = JSON.stringify(manifest)
    const other = createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
    await expect(compose(other, sequence, { fontStyle })).rejects.toThrow('No primary strokes')
  })
}
