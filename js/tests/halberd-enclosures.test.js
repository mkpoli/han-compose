import { describe, expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { collision, Composer, designedSources } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { character, files, shards } from './fixtures/small-export.js'
import halberdFrames from './fixtures/halberd-frames.json' with { type: 'json' }

function makeSource(style) {
  const records = halberdFrames[style]
  const manifest = { ...JSON.parse(files['manifest.json']), style }
  const data = {
    ...files,
    'manifest.json': JSON.stringify(manifest),
    ...shards('g', Object.entries(records)),
  }
  return createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
}

describe('⿹ halberd enclosure frames (戋, 㦮, 戈, 弋)', () => {
  it('preloads 戴, 戒, 貳, 一, and native bar donors for ⿹ halberd enclosures', () => {
    expect(designedSources(['⿹', '戋', '貝'], 'sans')).toEqual(expect.arrayContaining(['戴', '戒', '一', '戋']))
    expect(designedSources(['⿹', '㦮', '貝'], 'fangsong')).toEqual(expect.arrayContaining(['戒', '一', '㦮']))
    expect(designedSources(['⿹', '戈', '貝'], 'serif')).toEqual(expect.arrayContaining(['戴', '戒']))
    expect(designedSources(['⿹', '弋', '貝'], 'woodblock')).toContain('貳')
  })

  for (const style of ['sans', 'fangsong']) {
    const geHost = style === 'sans' ? 'host 戴' : 'host 戒'
    it(`composes ⿹戋貝, ⿹㦮貝, ⿹戈貝, and ⿹弋貝 with zero collision in ${style}`, async () => {
      const src = makeSource(style)
      await src.ready()
      for (const [seq, expectedHost, extraBars] of [
        ['⿹戋貝', geHost, 1],
        ['⿹㦮貝', geHost, 2],
        ['⿹戈貝', geHost, 0],
        ['⿹弋貝', 'host 貳', 0],
      ]) {
        const res = await compose(src, seq, { fontStyle: style, separate: true })
        expect(res.parts).toHaveLength(2)
        expect(res.origins[0]).toBe(expectedHost)

        const comp = new Composer(src.store(), { fontStyle: style })
        const parts = comp.compose(seq)
        expect(parts).toHaveLength(2)
        expect(collision([parts[0]], [parts[1]], comp.face, 128)).toBeLessThan(0.01)

        // Inner 貝 sits in the lower-left cavity, clearly below the frame top and left of the right hook.
        const [outer, inner] = parts
        expect(inner.target[2]).toBeLessThan(outer.target[2] - 200)
        expect(inner.target[3]).toBeLessThan(outer.target[3] - 150)

        // 戋 and 㦮 add 1 or 2 horizontal bar contours to the base 戈 frame.
        if (seq[1] === '戋' || seq[1] === '㦮') {
          const baseCount = style === 'sans' ? 4 : 2
          expect(outer.part.contours.length).toBe(baseCount + extraBars)
        }

        // sketch() places the inner leaf inside the lower-left cavity too.
        const leaves = await sketch(src, seq, { fontStyle: style })
        expect(leaves).toHaveLength(2)
        expect(leaves[1].box[2]).toBeLessThan(leaves[0].box[2] - 200)
      }
    })

    it(`honours donor exclusion for 戴, 戒, 貳, and 一 in ${style}`, async () => {
      const src = makeSource(style)
      await src.ready()
      if (style === 'sans') {
        const noDai = await compose(src, '⿹戋貝', { fontStyle: style, separate: true, exclude: ['戴'] })
        expect(noDai.origins[0]).toBe('host 戒')
        const noBoth = await compose(src, '⿹戋貝', { fontStyle: style, separate: true, exclude: ['戴', '戒'] })
        expect(noBoth.origins[0]).not.toBe('host 戴')
        expect(noBoth.origins[0]).not.toBe('host 戒')
      } else {
        const noJie = await compose(src, '⿹戋貝', { fontStyle: style, separate: true, exclude: ['戒'] })
        expect(noJie.origins[0]).not.toBe('host 戒')
        const noOne = await compose(src, '⿹戋貝', { fontStyle: style, separate: true, exclude: ['一'] })
        expect(noOne.origins[0]).not.toBe('host 戒')
      }
      const noEr = await compose(src, '⿹弋貝', { fontStyle: style, separate: true, exclude: ['貳'] })
      expect(noEr.origins[0]).not.toBe('host 貳')
    })
  }

  it('keeps added 戋 and 㦮 bars separated on both light and heavy variable masters', async () => {
    const src = makeSource('sans')
    await src.ready()
    for (const seq of ['⿱⿹戋貝⿹戋貝', '⿱⿹㦮貝⿹㦮貝']) {
      await compose(src, seq, { fontStyle: 'sans' })
      const comp = new Composer(src.store(), { fontStyle: 'sans' })
      const parts = comp.compose(seq)
      const frame = parts[0]
      expect(frame.origin).toBe('host 戴')
      // Bar contours are 戴's horizontal bar (index 2) plus the cloned lower bar(s) appended after index 3.
      const bars = [frame.part.contours[2], ...frame.part.contours.slice(4)]
      for (const master of ['light', 'heavy']) {
        const boxes = bars.map(c => pointsBox(c[master]))
        for (let i = 1; i < boxes.length; i++) {
          expect(boxes[i][3]).toBeLessThan(boxes[i - 1][3])
          expect(boxes[i][1]).toBeLessThan(boxes[i - 1][1])
        }
      }
      expect(collision([parts[0]], [parts[1]], comp.face, 256)).toBeLessThan(0.005)
    }
  })

  it('falls back cleanly when 戴 and 戒 have unknown outline digests', async () => {
    const data = {
      ...files,
      ...shards('g', [
        ['戴', character('戴', [[100, 650, 900, 730], [700, 0, 820, 730]])],
        ['戒', character('戒', [[100, 650, 900, 730], [700, 0, 820, 730]])],
        ['戋', halberdFrames.sans['戋']],
        ['貝', halberdFrames.sans['貝']],
      ]),
    }
    const src = createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
    await src.ready()
    const res = await compose(src, '⿹戋貝', { fontStyle: 'sans', separate: true })
    expect(res.parts).toHaveLength(2)
    expect(res.origins[0]).not.toBe('host 戴')
    expect(res.origins[0]).not.toBe('host 戒')
  })

  it('fits unhosted colliding inner glyphs inside bare outer enclosures without escaping the cavity', async () => {
    const model = JSON.parse(files['layout.json'])
    // Predict an inner box that collides with the top bar and right wall of 甲.
    model.seeds[0][1] = Buffer.from(Float32Array.from([0.05, -0.05, 0.95, 0.85, 0.15, 0.05, 0.90, 0.80]).buffer).toString('base64')
    const data = {
      ...files,
      'layout.json': JSON.stringify(model),
      ...shards('g', [
        ['甲', character('甲', [[100, 680, 900, 760], [780, 0, 880, 760]])],
        ['乙', character('乙', [[200, 100, 700, 600]])],
      ]),
    }
    const src = createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
    await src.ready()
    await compose(src, '⿹甲乙', { fontStyle: 'sans' })
    const comp = new Composer(src.store(), { fontStyle: 'sans' })
    const parts = comp.compose('⿹甲乙')
    expect(parts).toHaveLength(2)
    expect(collision([parts[0]], [parts[1]], comp.face, 128)).toBe(0)
    // Inner 乙 stays strictly below the top bar and left of the right wall.
    expect(parts[1].target[2]).toBeLessThan(parts[0].target[2] - 80)
    expect(parts[1].target[3]).toBeLessThan(parts[0].target[3] - 60)
  })
})
