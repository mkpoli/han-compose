import { expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { componentDrawing, componentParts, isComponentForm, isGroupedForm } from '../src/component-forms.js'
import { compose, fromUrl } from '../src/loader.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']

const signedArea = pts => {
  let a = 0
  for (let i = 0, n = pts.length / 2; i < n; i++) {
    const j = (i + 1) % n
    a += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1]
  }
  return a / 2
}

it('provides 2-part grouped ⿱丿罒 and ⿱㇒罒 forms with matching outer winding across all six faces', () => {
  for (const style of FACES) {
    for (const key of ['⿱丿罒', '⿱㇒罒']) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(isGroupedForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, style)?.length).toBe(2)
    }
    const [pie, net] = componentParts('⿱丿罒', undefined, style) ?? []
    const pieArea = signedArea(pie.part.contours[0].light)
    const netOuter = net.part.contours.reduce((best, c) =>
      Math.abs(signedArea(c.light)) > Math.abs(signedArea(best.light)) ? c : best)
    expect(Math.sign(pieArea)).toBe(Math.sign(signedArea(netOuter.light)))
    if (style === 'sans' || style === 'serif') {
      const hasHeavyDelta = [pie, net].every(p => p.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1)))
      expect(hasHeavyDelta).toBe(true)
    }
  }
})

const sansExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/sans-6290a89')
const DATA = resolve(import.meta.dirname, '..', 'data')

it.if(existsSync(join(sansExport, 'manifest.json')))('renders ⿳丿罒X, ⿳㇒罒X, and ⿱⿱丿罒X identically', async () => {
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
  const a = await compose(src, '⿳丿罒⿲𠄌⺀⿲𠄌⺀㇂', { fontStyle: 'sans' })
  const b = await compose(src, '⿳㇒罒⿲𠄌⺀⿲𠄌⺀㇂', { fontStyle: 'sans' })
  const c = await compose(src, '⿱⿱丿罒⿲𠄌⺀⿲𠄌⺀㇂', { fontStyle: 'sans' })
  const d = await compose(src, '⿱⿱㇒罒⿲𠄌⺀⿲𠄌⺀㇂', { fontStyle: 'sans' })
  expect(c.d).toBe(a.d)
  expect(d.d).toBe(b.d)
})

const fangsongExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/fangsong-bb67056')

it.if(existsSync(join(fangsongExport, 'manifest.json')))('normalizes expanded foreign characters 𡿻 and 𫤘 into native Fangsong ⿱㇒罒 crown', async () => {
  const fetchFile = async url => {
    const text = decodeURIComponent(String(url))
    const name = text.startsWith(`${fangsongExport}/`)
      ? text.slice(fangsongExport.length + 1)
      : text.slice(text.indexOf('/data/') + '/data/'.length)
    const file = text.startsWith(`${fangsongExport}/`) ? join(fangsongExport, name) : join(DATA, name)
    if (!existsSync(file)) return new Response('{}', { status: 404 })
    return new Response(readFileSync(file))
  }
  const src = fromUrl(`${fangsongExport}/`, { fetch: fetchFile })
  await src.ready()
  for (const ch of ['𡿻', '𫤘']) {
    const res = await compose(src, ch, { fontStyle: 'fangsong', debug: true })
    expect(res.parts[0].origin).toContain('⿱㇒罒')
    expect(res.parts[1].origin).toContain('⿱㇒罒')
  }
})
