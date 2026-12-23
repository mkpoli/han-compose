import { expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { componentDrawing, componentParts, isComponentForm } from '../src/component-forms.js'
import { compose, fromUrl } from '../src/loader.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']
const KEYS = ['{16}', '&CDP-8D46;', '&X-00016;', '⿲𠄌⺀⿲𠄌⺀㇂', '㇯鼠臼']

it('provides {16} (⿲𠄌⺀⿲𠄌⺀㇂) forms cut from native 鼠 across all six faces', () => {
  for (const style of FACES) {
    for (const key of KEYS) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, style)?.length).toBe(1)
    }
    if (style === 'sans' || style === 'serif') {
      const [placed] = componentParts('⿲𠄌⺀⿲𠄌⺀㇂', undefined, style) ?? []
      const hasHeavyDelta = placed.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
      expect(hasHeavyDelta).toBe(true)
    }
  }
})

const sansExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/sans-6290a89')
const DATA = resolve(import.meta.dirname, '..', 'data')

it.if(existsSync(join(sansExport, 'manifest.json')))('lays out ⿳丿罒⿲𠄌⺀⿲𠄌⺀㇂ identically to ⿳丿罒{16} without narrow stackBands', async () => {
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
  const byNumber = await compose(src, '⿳丿罒{16}', { fontStyle: 'sans', debug: true })
  const byStroke = await compose(src, '⿳丿罒⿲𠄌⺀⿲𠄌⺀㇂', { fontStyle: 'sans', debug: true })
  const bySub = await compose(src, '⿳丿罒㇯鼠臼', { fontStyle: 'sans', debug: true })
  expect(bySub.d).toBe(byStroke.d)
  // 丿 stays a compact crest seated on 罒, 罒 stays wide and compact, and {16} keeps full height.
  for (const drawn of [byNumber, byStroke, bySub]) {
    const [pie, net, foot] = drawn.parts
    expect(pie.box[2]).toBeLessThan(250)
    expect(net.box[2]).toBeGreaterThan(550)
    expect(net.box[3]).toBeLessThan(300)
    expect(net.box[1] - (pie.box[1] + pie.box[3])).toBeLessThan(15)
    expect(foot.box[2]).toBeGreaterThan(750)
    expect(foot.box[3]).toBeGreaterThan(440)
  }
})
