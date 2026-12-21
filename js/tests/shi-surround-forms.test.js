import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm } from '../src/component-forms.js'
import { compose, fromUrl } from '../src/loader.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']
const YI_KEYS = ['⿴尸一', '&X-00094;', '{95}', '&CDP-89CE;']
const NET_KEYS = ['⿴尸⿰丨丨', '⿴尸〢']

it('provides prerendered ⿴尸一 (&X-00094; / {95} / &CDP-89CE;) and ⿴尸⿰丨丨 (⿴尸〢) forms across all six faces', () => {
  for (const style of FACES) {
    const yiRef = componentDrawing('⿴尸一', style)?.d
    expect(yiRef).toMatch(/^M/)
    for (const key of YI_KEYS) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toBe(yiRef)
      expect(componentParts(key, undefined, style)?.length).toBe(1)
    }
    const netRef = componentDrawing('⿴尸⿰丨丨', style)?.d
    expect(netRef).toMatch(/^M/)
    for (const key of NET_KEYS) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toBe(netRef)
      expect(componentParts(key, undefined, style)?.length).toBe(1)
    }
    if (style === 'sans' || style === 'serif') {
      for (const key of ['⿴尸一', '⿴尸⿰丨丨']) {
        const [placed] = componentParts(key, undefined, style) ?? []
        const hasHeavyDelta = placed.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
        expect(hasHeavyDelta).toBe(true)
      }
    }
  }
})

const sansExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/sans-6290a89')
const DATA = resolve(import.meta.dirname, '..', 'data')

it.if(existsSync(join(sansExport, 'manifest.json')))('uses prerendered ⿴尸一 and ⿴尸〢 forms in standalone, stacked, and ⿸-enclosed compounds', async () => {
  const fetchFile = async url => {
    const text = decodeURIComponent(String(url))
    const name = text.startsWith(`${sansExport}/`)
      ? text.slice(sansExport.length + 1)
      : text.slice(text.indexOf('/data/') + '/data/'.length)
    const file = text.startsWith(`${sansExport}/`) ? join(sansExport, name) : join(DATA, name)
    if (!existsSync(file)) return new Response('{}', { status: 404 })
    return new Response(readFileSync(file))
  }
  const src = fromUrl(`${sansExport}/`, { fetch: fetchFile })
  await src.ready()

  const byIds = await compose(src, '⿱工⿴尸一', { fontStyle: 'sans', debug: true })
  const byEntity = await compose(src, '⿱工&X-00094;', { fontStyle: 'sans', debug: true })
  expect(byIds.parts[1].origin).toContain('⿴尸一')
  expect(byEntity.parts[1].origin).toContain('&X-00094;')

  const netEnclose = await compose(src, '⿸⿴尸〢鬯', { fontStyle: 'sans', debug: true })
  expect(netEnclose.parts[0].origin).toContain('⿴尸〢')
  const yiEnclose = await compose(src, '⿸⿴尸一匕', { fontStyle: 'sans', debug: true })
  expect(yiEnclose.parts[0].origin).toContain('⿴尸一')
})
