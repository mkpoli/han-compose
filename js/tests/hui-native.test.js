import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { fill, pathRings } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }
import { compose, createSource } from '../src/loader.js'

const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const localFaces = [
  ['sans', path.join(exportsDir, 'sans-6290a89')],
  ['serif', path.join(exportsDir, 'serif-6290a89')],
  ['woodblock', path.join(exportsDir, 'woodblock-7719093')],
  ['pen-writing', path.join(exportsDir, 'kaisho-b53713c')],
  ['fangsong', path.join(exportsDir, 'fangsong-b53713c')],
  ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular')],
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

describe('native 徽 identity and frame extraction across all faces', () => {
  it('maps ⿲彳⿳山一糸攵 and ⿰彳⿰⿳山一糸攵 to native 徽 on all faces while preloading 徽 for ⿲彳⿱山糸攵', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing', 'woodblock']) {
      const composer = new Composer(mockStore(), { fontStyle })
      expect(composer.bySequence('⿲彳⿳山一糸攵')).toBe('徽')
      expect(composer.bySequence('⿰彳⿰⿳山一糸攵')).toBe('徽')
      expect(composer.bySequence('⿱艹⿲彳⿳山一糸攵')).toBe('𧃸')
      expect(composer.bySequence('⿲彳⿱山糸攵')).toBeNull()
      expect(composer.bySequence('⿰彳⿰⿱山糸攵')).toBeNull()
      expect(designedSources(['⿲', '彳', ['⿳', '山', '一', '糸'], '攵'], fontStyle).includes('徽')).toBe(true)
      expect(designedSources(['⿲', '彳', ['⿱', '山', '糸'], '攵'], fontStyle).includes('徽')).toBe(true)
    }
  })

  it('respects exclude for 徽', () => {
    const composer = new Composer(mockStore(), { fontStyle: 'sans', exclude: ['徽'] })
    expect(composer.bySequence('⿲彳⿳山一糸攵')).toBeNull()
  })

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws native 徽 for ⿲彳⿳山一糸攵 and barless native-frame ⿲彳⿱山糸攵 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const barredDrawing = await compose(src, '⿲彳⿳山一糸攵', { fontStyle })
      expect(barredDrawing.origins).toEqual(['glyph 徽'])

      for (const separate of [false, true]) {
        const composed = await compose(src, '⿲彳⿱山糸攵', { fontStyle, separate })
        expect(composed.parts).toHaveLength(4)
        const [chi, shan, si, pu] = composed.parts
        expect(composed.origins).toEqual(['host 徽', 'host 徽', 'host 徽', 'host 徽'])
        const totalW = pu.box[0] + pu.box[2] - chi.box[0]
        const totalH = Math.max(chi.box[3], pu.box[3])
        const [native] = barredDrawing.parts
        expect(Math.abs(chi.box[0] - native.box[0])).toBeLessThan(2)
        expect(Math.abs(totalW - native.box[2])).toBeLessThan(2)
        expect(Math.abs(si.box[1] - (shan.box[1] + shan.box[3]))).toBeLessThan(2)
        expect(pu.box[2] / totalW).toBeGreaterThan(0.35)
        expect(si.box[1]).toBeGreaterThan(shan.box[1])
      }

      // Excluding 徽 falls back to compactHui without crashing.
      const excluded = await compose(src, '⿲彳⿱山糸攵', { fontStyle, exclude: ['徽'] })
      expect(excluded.parts).toHaveLength(4)
      expect(excluded.origins.every(o => o !== 'host 徽' && o !== 'glyph 徽')).toBe(true)
    })
  }

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`keeps a mirrored 糸 centred under 山 in ${fontStyle}`, async () => {
      const { parts } = await compose(localSource(dir), '⿲彳⿱山⿾糸攵', { fontStyle, separate: true })
      const [shan, si] = [parts[1].box, parts[2].box].map(([x, , w]) => x + w / 2)
      expect(Math.abs(shan - si)).toBeLessThan(12)
    })
  }

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws 𪦩's 山, 糸 and 攵 as barless 徽 does beside a full-height 女 in ${fontStyle}`, async () => {
      const { parts, origins } = await compose(localSource(dir), '⿲女⿱山糸攵', { fontStyle, separate: true })
      expect(origins.slice(-3)).toEqual(['host 徽', 'host 徽', 'host 徽'])
      expect(origins[0]).toMatch(/^host /)
      const [nu, shan, si, pu] = parts.map(p => p.box)
      expect(Math.abs(si[1] - (shan[1] + shan[3]))).toBeLessThan(2)
      expect(nu[3] / pu[3]).toBeGreaterThan(0.6)
      // 女 reaches under 徽's narrow 彳 top but never into 山 or 糸.
      const box = [0, 0, 1000, 1000], ink = p => fill(pathRings(p.d), 256, box)
      const side = ink(parts[0]), middle = [ink(parts[1]), ink(parts[2])]
      expect(side.some((v, i) => v === 1 && middle.some(m => m[i] === 1))).toBe(false)
    })
  }

  const kinFaces = [['sans', path.join(exportsDir, 'sans-bdfd736')], ...['woodblock', 'pen-writing', 'fangsong', 'regular'].map(face => [face, path.join(exportsDir, `${face}-bc98276`)])]
  it('preloads 徽\'s kin for a composed 彳 column', () => {
    expect(designedSources(['⿲', '彳', ['⿱', '山', '糸'], '攵'], 'pen-writing')).toContain('徴')
    expect(designedSources(['⿲', '彳', ['⿳', '山', '一', '口'], '攵'], 'pen-writing')).toContain('徴')
    expect(designedSources(['⿳', '山', '一', '口'], 'pen-writing')).not.toContain('徴')
  })
  for (const [fontStyle, dir] of kinFaces) {
    it.if(fs.existsSync(dir))(`takes 山 from 徽's kin in a composed 彳 column in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const kin = /^(host|instance) [徴徵微幑㣲]$/
      for (const sequence of ['⿲彳⿱山糸攵', '⿲彳⿱山糸亍', '⿲彳⿳山一口攵']) {
        const { origins } = await compose(src, sequence, { fontStyle, exclude: ['徽', '𧗼', '𪦩'] })
        expect(origins[1]).toMatch(kin)
      }
      // Sans draws the middle upright of 徴's 山 apart from its 凵.
      if (fontStyle === 'sans') {
        const { parts } = await compose(src, '⿲彳⿱山糸攵', { fontStyle, exclude: ['徽'] })
        expect(parts[1].d.match(/M/g).length).toBe(2)
      }
      const alone = await compose(src, '⿱⿳山一口木', { fontStyle })
      expect(alone.origins).not.toContain('host 徴')
    })
  }

  it('preloads 徽 for another part beside its 山 and 糸', () => {
    expect(designedSources(['⿲', '彳', ['⿱', '山', '糸'], '力'], 'sans')).toContain('徽')
    expect(designedSources(['⿲', '女', ['⿱', '山', '糸'], '攵'], 'sans')).toContain('徽')
  })
  for (const [fontStyle, dir] of [['serif', path.join(exportsDir, 'serif-bdfd736')], ...kinFaces]) {
    it.if(fs.existsSync(dir))(`draws another right part into the room of 徽's 攵 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const { origins } = await compose(src, '⿲彳⿱山糸力', { fontStyle })
      expect(origins.slice(0, 3)).toEqual(['host 徽', 'host 徽', 'host 徽'])
      expect(origins[3]).not.toBe('host 徽')
      // 彳 with 亍 stays in the frame of 行, and a row with neither 彳 nor 攵 keeps nothing of 徽.
      for (const sequence of ['⿲彳⿱山糸亍', '⿲女⿱山糸力']) {
        const other = await compose(src, sequence, { fontStyle, exclude: ['𧗼'] })
        expect(other.origins).not.toContain('host 徽')
      }
    })
  }
  const woodblockDir = path.join(exportsDir, 'woodblock-bc98276')
  it.if(fs.existsSync(woodblockDir))('keeps a right part that no cut draws at full height out of 徽\'s frame', async () => {
    const { origins } = await compose(localSource(woodblockDir), '⿲彳⿱山糸夂', { fontStyle: 'woodblock' })
    expect(origins).not.toContain('host 徽')
  })

  const [sansFace, sansDir] = localFaces[0]
  it.if(fs.existsSync(sansDir))('leaves the stretch limit of other nested stacks alone', async () => {
    const src = localSource(sansDir)
    const squashed = await compose(src, '⿰⿳土口䒑⿱欠口', { fontStyle: sansFace, exclude: ['𲂞'] })
    expect(squashed.origins.some(o => o.endsWith('立'))).toBe(false)
    const sheep = await compose(src, '⿰口⿱羊土', { fontStyle: sansFace })
    expect(sheep.origins).toContain('learned 善')
  })
})
