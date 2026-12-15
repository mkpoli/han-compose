import { describe, expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'
import { containsSpecimen, specimenFor, specimenParts } from '../src/specimen-parts.js'

const tree = ['⿱', '䨺', '龘']
const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node
const boxGlyph = (l, b, r, t) => ({
  box: [l, b, r, t],
  contours: [{ light: [l, b, r, b, r, t, l, t], heavy: [l, b, r, b, r, t, l, t], ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]] }],
})

describe('⿱䨺龘 cloud and dragon rows', () => {
  const styles = ['serif', 'sans', 'fangsong', 'regular', 'pen-writing']

  it('applies native-weight cloud and dragon rows across all five faces', () => {
    for (const style of styles) {
      expect(containsSpecimen('⿱䨺龘', style)).toBe(true)
      const cells = specimenFor(tree, style, keyOf)
      expect(cells).toHaveLength(2)
      expect(cells[0].map(([ch]) => ch)).toEqual(['雲', '雲', '雲'])
      expect(cells[1].map(([ch]) => ch)).toEqual(['龍', '龍', '龍'])
    }
  })

  it('places three clouds clearly above three dragons at native weight in FangSong', () => {
    const composer = {
      fontStyle: 'fangsong',
      excluded: () => false,
      glyph: ch => (ch === '雲' || ch === '龍') ? boxGlyph(100, 0, 900, 800) : null,
    }
    const parts = specimenParts(composer, tree, [0, -120, 1000, 880], keyOf)
    expect(parts).toHaveLength(2)
    expect(parts.map(p => p.origin)).toEqual(['components 雲雲雲', 'components 龍龍龍'])
    // Bottom of the lower clouds (342) clears the top of the upper dragon (324).
    expect(parts[0].target[1]).toBeGreaterThan(parts[1].target[3])
    expect(parts[0].weight).toEqual([0, 0])
    expect(parts[1].weight).toEqual([0, 0])
  })

  it('loads the cloud and dragon outlines on a cold sketch', async () => {
    const sequence = '⿱䨺龘'
    const records = { ...files, ...shards('g', [...'雲龍'].map(ch => [ch, character(ch, [[100, 0, 900, 800]])])) }
    const source = createSource(async name => records[name] ? new Blob([records[name]]).arrayBuffer() : null)
    const cold = await sketch(source, sequence)
    const drawing = await compose(source, sequence)
    expect(drawing.origins).toEqual(['components 雲雲雲', 'components 龍龍龍'])
    expect(cold.map(leaf => leaf.box)).toEqual(drawing.parts.map(part => part.box))
    expect(await sketch(source, sequence)).toEqual(cold)
  })

  it('honours donor exclusion', () => {
    const composer = {
      fontStyle: 'fangsong',
      excluded: ch => ch === '雲',
      glyph: () => boxGlyph(100, 0, 900, 800),
    }
    expect(specimenParts(composer, tree, [0, -120, 1000, 880], keyOf)).toBeNull()
  })
})
