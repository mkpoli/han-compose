import { describe, expect, it } from 'bun:test'
import { componentDrawing, componentParts } from '../src/component-forms.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { pathMask } from '../src/geometry.js'
import { character, files, shards } from './fixtures/small-export.js'
// Native 与 outlines from Nôm Na Tống 5.20, Zhuque FangSong 0.212, and CNS11643 TW-Kai.
import jyuFrames from './fixtures/jyu-frame.json' with { type: 'json' }
import { designedSources } from '../src/compose.js'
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
    const grass = character('卄', [[140, 350, 860, 410], [250, 220, 300, 600], [630, 180, 680, 610]])
    const records = { ...files, ...shards('g', [['与', { G: frame }], ['艹', grass], ['卄', grass]]) }
    const source = createSource(async name => records[name] ? new Blob([records[name]]).arrayBuffer() : null)
    const leaves = await sketch(source, sequence, { fontStyle })
    const whole = await compose(source, sequence, { fontStyle })
    const separate = await compose(source, sequence, { fontStyle, separate: true })
    expect(leaves.map(leaf => leaf.index)).toEqual([0, 1, 2])
    expect(separate.origins.slice(0, 2)).toEqual(['㇉ from 与', '一 from 与'])
    expect(separate.parts).toHaveLength(3)
    expect(leaves.map(leaf => leaf.box).slice(0, 2)).toEqual(separate.parts.slice(0, 2).map(part => part.box))
    expect(whole.origins[0]).toBe('⿺㇉一 from 与')
    expect(pathMask(separate.d, 512)).toEqual(pathMask(whole.d, 512))
  })
}
