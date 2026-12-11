import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { containsSpecimen, specimenFor } from '../src/specimen-parts.js'

const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node

describe('specimen-parts layouts across all six faces', () => {
  it('provides a 7-leaf Woodblock layout for JYN00003 寫 variants while leaving the other five faces on bundled outlines', () => {
    const trees = [
      ['⿳', '宀', ['⿰', '丨', ['⿴', ['⿻', '冂', '一'], '一']], ['⿹', '𠃌', '灬']],
      ['⿱', '宀', ['⿱', ['⿰', '丨', ['⿴', ['⿻', '冂', '一'], '一']], ['⿹', '𠃌', '灬']]],
    ]
    for (const tree of trees) {
      const seq = keyOf(tree)
      const wb = specimenFor(tree, 'woodblock', keyOf)
      expect(wb).toHaveLength(7)
      expect(containsSpecimen(seq, 'woodblock')).toBe(true)
      for (const ch of ['宀', '丨', '冂', '一', '𠃌', '灬']) {
        expect(designedSources(tree, 'woodblock')).toContain(ch)
      }
      for (const style of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
        expect(specimenFor(tree, style, keyOf)).toBeNull()
      }
    }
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
