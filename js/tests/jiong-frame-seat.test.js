import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { files, layout, shards } from './fixtures/small-export.js'
// 𭰲, 冂, 口, 并 and 亻 from Noto Sans CJK JP, SIL OFL 1.1.
import glyphs from './fixtures/sans-jiong-frame.json' with { type: 'json' }

const bias = Buffer.from(new Float32Array([0, 0, 0.3, 1, 0.35, 0, 1, 1]).buffer).toString('base64')
const input = { ...files, 'layout.json': JSON.stringify({ ...layout, seeds: [[layout.seeds[0][0], bias]] }), ...shards('g', Object.entries(glyphs)) }

describe('⿵冂 in a row', () => {
  for (const inner of ['口', '并']) it(`keeps ${inner} between the legs of the frame cut from 𭰲`, async () => {
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const { parts } = await compose(source, `⿰亻⿵冂${inner}`, { fontStyle: 'sans', separate: true })
    const frame = parts.find(p => p.origin === 'host 𭰲'), held = parts.find(p => p.origin === `glyph ${inner}`)
    expect(frame).toBeDefined()
    expect(held).toBeDefined()
    const [x, , w] = frame.box, [ix, , iw] = held.box
    expect(ix).toBeGreaterThan(x)
    expect(ix + iw).toBeLessThan(x + w)
  })
})
