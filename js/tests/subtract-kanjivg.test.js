// ㇯ of a character and a component or a stroke KanjiVG names in it: the character's own glyph
// without the outlines the export lists for that name (`G.ls`).
import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

// Three strokes of 兵: a bar, a stem and a dot at the lower right.
const soldier = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [700, 0, 800, 100]])
// The same with the dot run into the foot of the stem.
const joined = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [500, 0, 600, 120]])
const sourceOver = (gone = null, host = soldier) => {
  const record = gone ? { ...host, G: { ...host.G, ls: gone } } : host
  const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: record, 丶: character('丶', [[450, 350, 550, 450]]) })) }
  return createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
}
// Boxes are [x, y, width, height], y down in the drawing's 1000-unit box.
const bottom = part => part.box[1] + part.box[3]

describe('a subtraction KanjiVG names', () => {
  it('draws the glyph without the outlines listed for the name', async () => {
    const whole = await compose(sourceOver({ 丶: [2] }), '兵')
    const less = await compose(sourceOver({ 丶: [2] }), '㇯兵丶')
    expect(less.origins).toEqual(['glyph 兵'])
    expect(less.parts).toHaveLength(1)
    expect(less.approximate ?? []).not.toContain('㇯')
    // The dot was the lowest ink: what is left ends above it, and is fitted to the face again.
    expect(less.d.length).toBeLessThan(whole.d.length)
    expect(less.d).not.toBe(whole.d)
    expect(bottom(less.parts[0])).toBeGreaterThan(900)
  })

  it('comes before a drawing of what is left of the character\'s description', async () => {
    // 兵 described as 三 over 丶, with no cut of 三 in the export: KanjiVG's word is taken, not 三 composed alone.
    const described = { ...soldier, s: '⿱三丶', G: { ...soldier.G, ls: { 丶: [2] } } }
    const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: described, 丶: character('丶', [[450, 350, 550, 450]]) })) }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    expect((await compose(source, '㇯兵丶')).origins).toEqual(['glyph 兵'])
    // Without the list, what is left of the description is composed.
    const plain = { ...files, ...shards('g', Object.entries({ ...records, 兵: { ...soldier, s: '⿱三丶' }, 丶: character('丶', [[450, 350, 550, 450]]) })) }
    const older = createSource(async name => plain[name] === undefined ? null : new Uint8Array(Buffer.from(plain[name])).buffer)
    expect((await compose(older, '㇯兵丶')).origins).not.toEqual(['glyph 兵'])
  })

  it('cuts the second operand out as before where the export lists no such name', async () => {
    for (const source of [sourceOver(null, joined), sourceOver({ 丨: [1] }, joined)]) {
      const drawn = await compose(source, '㇯兵丶')
      expect(drawn.origins).toEqual(['glyph 兵', 'glyph 丶'])
      expect(drawn.approximate).toContain('㇯')
    }
  })

  it('takes out the one free piece shaped as the operand where the export lists no name', async () => {
    const drawn = await compose(sourceOver(), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵'])
    expect(drawn.cut ?? '').toBe('')
    expect(drawn.approximate ?? []).not.toContain('㇯')
    expect(drawn.d).toBe((await compose(sourceOver({ 丶: [2] }), '㇯兵丶')).d)
  })

  it('cuts the operand out where two free pieces are shaped as it is, or none is', async () => {
    const pair = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [700, 0, 800, 100], [200, 0, 300, 100]])
    const bar = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [600, 0, 900, 60]])
    for (const host of [pair, bar]) {
      const drawn = await compose(sourceOver(null, host), '㇯兵丶')
      expect(drawn.origins).toEqual(['glyph 兵', 'glyph 丶'])
      expect(drawn.approximate).toContain('㇯')
    }
  })

  it('takes no free piece out of a character whose description does not hold the operand', async () => {
    const drawn = await compose(sourceOver(null, { ...soldier, s: '⿱三木' }), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵', 'glyph 丶'])
    expect(drawn.approximate).toContain('㇯')
  })

  it('keeps a part for each operand where the parts are asked for', async () => {
    const drawn = await compose(sourceOver({ 丶: [2] }), '㇯兵丶', { separate: true })
    expect(drawn.origins).toEqual(['glyph 兵', 'glyph 丶'])
  })

  it('takes nothing where every outline would go', async () => {
    const drawn = await compose(sourceOver({ 丶: [0, 1, 2] }, joined), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵', 'glyph 丶'])
  })

  it('reads precomputed overlapping cuts from G.lo with untouched indices, aliases and 1-based indices', async () => {
    const cutGlyph = character('切', [[100, 400, 900, 460]])
    const lo = {
      '㇔': { u: [1], b: cutGlyph.G.b, p: cutGlyph.G.p },
      '丶': '㇔',
      '㇐@1': { u: [1, 2] },
      '一@1': '㇐@1',
    }
    const record = { ...soldier, G: { ...soldier.G, lo } }
    const input = {
      ...files,
      ...shards('g', Object.entries({
        ...records,
        兵: record,
        丶: character('丶', [[450, 350, 550, 450]]),
        一: character('一', [[100, 400, 900, 460]]),
      })),
    }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)

    // Unindexed lookup via alias (`丶` -> `㇔`) combines untouched contour 1 with cut contour `p`,
    // preserving the host glyph's frame.
    const cut = await compose(source, '㇯兵丶')
    expect(cut.origins).toEqual(['glyph 兵'])
    expect(cut.approximate ?? []).not.toContain('㇯')
    expect(cut.d).toBeTruthy()

    // 1-based indexed lookup via alias (`一@1` -> `㇐@1`) uses contour-only `u: [1, 2]`.
    const indexed = await compose(source, '㇯[1]兵一')
    expect(indexed.origins).toEqual(['glyph 兵'])
    expect(indexed.approximate ?? []).not.toContain('㇯')
    expect(indexed.d).toBeTruthy()

    // Missing index falls back to mask subtraction.
    const missing = await compose(source, '㇯[2]兵一')
    expect(missing.approximate).toContain('㇯')
  })
})
