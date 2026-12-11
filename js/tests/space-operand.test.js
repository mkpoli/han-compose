import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compose, sketch } from '../src/loader.js'
import { unicodeSource } from '../src/unicode.js'
import { drawingSvg } from '../src/drawing-svg.js'
import { descriptionEnd, isComponent, isSpace, parseDescription, writeDescription } from '../src/tree.js'
import { tokens } from '../src/tokens.js'
import { onlyBundled } from '../src/local.js'

const data = name => JSON.parse(gunzipSync(readFileSync(new URL(`../data/unicode/outlines/${name.slice(8)}.json.gz`, import.meta.url))))
const source = () => unicodeSource({ load: async name => data(name) })

describe('space operands (U+0020 and U+3000)', () => {
  it('recognizes U+0020 and U+3000 as blank space components and rejects other whitespace', () => {
    expect(isSpace(' ')).toBe(true)
    expect(isSpace('\u3000')).toBe(true)
    for (const ch of ['\t', '\n', '\r', '\u00A0', '\u2003', '⬚', '木', '']) {
      expect(isSpace(ch)).toBe(false)
    }
    expect(isComponent(' ')).toBe(false)
    expect(isComponent('\u3000')).toBe(false)
    expect(isComponent('\t')).toBe(false)
    expect(isComponent('\u00A0')).toBe(false)
  })

  it('parses, writes, measures, and tokenizes descriptions containing spaces', () => {
    expect(parseDescription(' ')).toBe(' ')
    expect(parseDescription('\u3000')).toBe('\u3000')
    expect(parseDescription('⿰ 木')).toEqual({ op: '⿰', parts: [' ', '木'] })
    expect(parseDescription('⿰\u3000木')).toEqual({ op: '⿰', parts: ['\u3000', '木'] })
    expect(writeDescription({ op: '⿰', parts: [' ', '木'] })).toBe('⿰ 木')
    expect(writeDescription({ op: '⿰', parts: ['\u3000', '木'] })).toBe('⿰\u3000木')
    expect(descriptionEnd([...'⿰ 木と'])).toBe(3)
    expect(descriptionEnd([...'⿰\u3000木と'])).toBe(3)
    expect(tokens('⿰ 木')).toEqual([
      { path: [], start: 0, end: 3, tokenEnd: 1, text: '⿰' },
      { path: [0], start: 1, end: 2, tokenEnd: 2, text: ' ' },
      { path: [1], start: 2, end: 3, tokenEnd: 3, text: '木' },
    ])
    expect(tokens('⿰\u3000木')).toEqual([
      { path: [], start: 0, end: 3, tokenEnd: 1, text: '⿰' },
      { path: [0], start: 1, end: 2, tokenEnd: 2, text: '\u3000' },
      { path: [1], start: 2, end: 3, tokenEnd: 3, text: '木' },
    ])
    expect(() => parseDescription('⿰\t木')).toThrow(SyntaxError)
    expect(() => parseDescription('⿰\u00A0木')).toThrow(SyntaxError)
  })

  it('treats space-only and space-plus-bundled sequences as locally bundled', () => {
    expect(onlyBundled(' ')).toBe(true)
    expect(onlyBundled('\u3000')).toBe(true)
    expect(onlyBundled('⿰  ')).toBe(true)
    expect(onlyBundled('⿰ \u3000')).toBe(true)
    expect(onlyBundled('⿰ 〇', false, true)).toBe(true)
  })

  it('composes space operands as blank boxes with no ink and no slot placeholder', async () => {
    const lone = await compose(source(), ' ', { separate: true })
    expect(lone.d).toBe('')
    expect(lone.slots).toEqual([])
    expect(lone.pua).toBeUndefined()
    expect(lone.parts).toHaveLength(1)
    expect(lone.parts[0]).toMatchObject({ origin: 'space', d: '', cut: false })
    expect(lone.parts[0].box[2]).toBeGreaterThan(0)
    expect(lone.parts[0].box[3]).toBeGreaterThan(0)

    const leftSpace = await compose(source(), '⿰ 〇', { separate: true })
    expect(leftSpace.d.length).toBeGreaterThan(20)
    expect(leftSpace.slots).toEqual([])
    expect(leftSpace.pua).toBeUndefined()
    expect(leftSpace.parts).toHaveLength(2)
    expect(leftSpace.parts[0]).toMatchObject({ origin: 'space', d: '' })
    expect(leftSpace.parts[1].box[0]).toBeGreaterThan(leftSpace.parts[0].box[0])

    const fullwidth = await compose(source(), '⿰\u3000〇', { separate: true })
    expect(fullwidth.d).toBe(leftSpace.d)
    expect(fullwidth.slots).toEqual([])
    expect(fullwidth.parts[0]).toMatchObject({ origin: 'space', d: '' })

    const svg = drawingSvg(leftSpace, { placeholders: true })
    expect(svg).not.toContain('stroke-dasharray')
    expect(svg).not.toContain('pua-frame')
  })

  it('keeps space distinct from ⬚ empty slots in sketch and compose', async () => {
    const mixed = await compose(source(), '⿰⬚ ', { separate: true })
    expect(mixed.d).toBe('')
    expect(mixed.slots).toHaveLength(1)
    expect(mixed.slots[0].index).toBe(0)
    expect(mixed.parts).toHaveLength(1)
    expect(mixed.parts[0]).toMatchObject({ origin: 'space', d: '' })

    const leaves = await sketch(source(), '⿰⬚ ')
    expect(leaves).toHaveLength(2)
    expect(leaves[0].empty).toBe(true)
    expect(leaves[1].empty).toBe(false)
  })

  it('handles space under unary and subtraction operators without failing', async () => {
    const mirrored = await compose(source(), '⿾ ', { separate: true })
    expect(mirrored.d).toBe('')
    expect(mirrored.slots).toEqual([])

    const subtracted = await compose(source(), '㇯〇 ', { separate: true })
    expect(subtracted.d.length).toBeGreaterThan(20)
    expect(subtracted.cut).toBe('')

    const underKrmCover = await compose(source(), '⿱⿱⺊冖 ', { separate: true })
    expect(underKrmCover.d).not.toContain('NaN')
    expect(underKrmCover.d).not.toContain('Infinity')
  })
})
