import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm } from '../src/component-forms.js'
import { compose, fromUrl } from '../src/loader.js'

const NON_NOTO = ['woodblock', 'fangsong', 'regular', 'pen-writing']

it('provides native open-bottom 𦥑 forms across all four non-Noto faces', () => {
  for (const style of NON_NOTO) {
    expect(isComponentForm('𦥑', style)).toBe(true)
    expect(componentDrawing('𦥑', style)?.d).toMatch(/^M/)
    const parts = componentParts('𦥑', undefined, style)
    expect(parts?.length).toBe(1)
    // Open-bottom 𦥑 consists of two separate left/right contours.
    expect(parts[0].part.contours.length).toBe(2)
  }
})

const fangsongExport = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/fangsong-bb67056')
const DATA = resolve(import.meta.dirname, '..', 'data')

it.if(existsSync(join(fangsongExport, 'manifest.json')))('splits non-Noto open-bottom 𦥑 into left and right halves around inner operands in ⿴𦥑X', async () => {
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
  const res = await compose(src, '⿳⿴𦥑𦣻儿夊', { fontStyle: 'fangsong', exclude: ['夓'], debug: true })
  const halves = res.parts.filter(p => p.origin === 'glyph 𦥑 half')
  expect(halves).toHaveLength(2)
  expect(halves[0].box[0]).toBeLessThan(150)
  expect(halves[1].box[0]).toBeGreaterThan(600)
  // Both halves match height and keep symmetric clearance around 𦣻 without hogging >50% vertical height.
  expect(Math.abs(halves[0].box[3] - halves[1].box[3])).toBeLessThan(5)
  expect(halves[0].box[3]).toBeLessThan(440)
  const inner = res.parts[2]
  expect(inner).toBeDefined()
  expect(inner.box[0]).toBeGreaterThan(halves[0].box[0] + halves[0].box[2] + 10)
  expect(inner.box[0] + inner.box[2]).toBeLessThan(halves[1].box[0] - 10)
  const foot = res.parts[res.parts.length - 1]
  expect(foot.box[3]).toBeGreaterThan(280)
})
