import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import { compose, createSource } from '../src/loader.js'

const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const localFaces = [
  ['sans', path.join(exportsDir, 'sans-6290a89'), true],
  ['serif', path.join(exportsDir, 'serif-6290a89'), true],
  ['woodblock', path.join(exportsDir, 'woodblock-7719093'), true],
  ['pen-writing', path.join(exportsDir, 'kaisho-b53713c'), true],
  ['fangsong', path.join(exportsDir, 'fangsong-b53713c'), false],
  ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular'), false],
]

const localSource = dir => createSource(async name => {
  const file = path.join(dir, name)
  if (!fs.existsSync(file)) return null
  const buf = fs.readFileSync(file)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
})

const mockStore = () => ({
  manifest: { constants, spelled: [] },
  missing: new Set(),
  layout: null,
  identity: key => key === '徽' ? { s: '⿰彳𢾰' } : key === '𧃸' ? { s: '⿱艹徽' } : key === '⿱艹徽' ? { e: '𧃸' } : null,
  rec: key => key === '徽' ? { s: '⿰彳𢾰' } : key === '𧃸' ? { s: '⿱艹徽' } : null,
  hosts: () => [],
  places: () => [],
})

describe('native 徽 identity across JP and CN faces', () => {
  it('maps ⿲彳⿱山糸攵 and ⿰彳⿰⿱山糸攵 to 徽 on no-bar faces only', () => {
    for (const fontStyle of ['sans', 'serif', 'pen-writing', 'woodblock']) {
      const composer = new Composer(mockStore(), { fontStyle })
      expect(composer.bySequence('⿲彳⿱山糸攵')).toBe('徽')
      expect(composer.bySequence('⿰彳⿰⿱山糸攵')).toBe('徽')
      expect(composer.bySequence('⿱艹⿲彳⿱山糸攵')).toBe('𧃸')
      expect(designedSources(['⿲', '彳', ['⿱', '山', '糸'], '攵'], fontStyle).includes('徽')).toBe(true)
      expect(designedSources(['⿰', '彳', ['⿰', ['⿱', '山', '糸'], '攵']], fontStyle).includes('徽')).toBe(true)
      expect(designedSources(['⿲', '彳', ['⿳', '山', '一', '糸'], '攵'], fontStyle).includes('徽')).toBe(false)
    }
  })

  it('maps ⿲彳⿳山一糸攵 and ⿰彳⿰⿳山一糸攵 to 徽 on barred faces only', () => {
    for (const fontStyle of ['fangsong', 'regular']) {
      const composer = new Composer(mockStore(), { fontStyle })
      expect(composer.bySequence('⿲彳⿳山一糸攵')).toBe('徽')
      expect(composer.bySequence('⿰彳⿰⿳山一糸攵')).toBe('徽')
      expect(composer.bySequence('⿲彳⿱山糸攵')).toBeNull()
      expect(composer.bySequence('⿰彳⿰⿱山糸攵')).toBeNull()
      expect(designedSources(['⿲', '彳', ['⿳', '山', '一', '糸'], '攵'], fontStyle).includes('徽')).toBe(true)
      expect(designedSources(['⿲', '彳', ['⿱', '山', '糸'], '攵'], fontStyle).includes('徽')).toBe(false)
    }
  })

  it('respects exclude for 徽', () => {
    const composer = new Composer(mockStore(), { fontStyle: 'sans', exclude: ['徽'] })
    expect(composer.bySequence('⿲彳⿱山糸攵')).toBeNull()
  })

  for (const [fontStyle, dir, noBar] of localFaces) {
    it.if(fs.existsSync(dir))(`draws native 徽 for its matching spelling in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const noBarDrawing = await compose(src, '⿲彳⿱山糸攵', { fontStyle })
      const nestedNoBar = await compose(src, '⿰彳⿰⿱山糸攵', { fontStyle })
      const barredDrawing = await compose(src, '⿲彳⿳山一糸攵', { fontStyle })
      if (noBar) {
        expect(noBarDrawing.origins).toEqual(['glyph 徽'])
        expect(nestedNoBar.origins).toEqual(['glyph 徽'])
      } else {
        expect(noBarDrawing.origins).not.toEqual(['glyph 徽'])
        expect(barredDrawing.origins).toEqual(['glyph 徽'])
      }
      // Composed ⿲彳⿱山糸攵 (separate mode, and default on barred faces) keeps 山 compact
      // and gives 攵 a full right-column share interlocked with the middle stack.
      const composed = await compose(src, '⿲彳⿱山糸攵', { fontStyle, separate: true })
      expect(composed.parts).toHaveLength(4)
      const [chi, shan, si, pu] = composed.parts
      const totalW = pu.box[0] + pu.box[2] - chi.box[0]
      const totalH = Math.max(chi.box[3], pu.box[3])
      expect(shan.box[3] / totalH).toBeLessThan(0.36)
      expect(pu.box[2] / totalW).toBeGreaterThan(0.35)
      expect(si.box[1]).toBeGreaterThan(shan.box[1])
    })
  }
})
