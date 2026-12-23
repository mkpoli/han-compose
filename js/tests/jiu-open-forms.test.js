import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm } from '../src/component-forms.js'
import { compose, createSource, fromUrl } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { character, files, identityOf, records, shards } from './fixtures/small-export.js'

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

it('lifts open-bottom 𦥑 halves from native 興 in Noto faces and falls back when excluded', async () => {
  const xing = character('興', [
    [46, 153, 955, 222], // long horizontal bar 一
    [119, 194, 205, 787], [151, 536, 298, 599], [156, 350, 298, 412], [140, 703, 343, 835], // left 𦥑
    [800, 186, 886, 790], [698, 727, 859, 790], [704, 536, 852, 599], [703, 350, 848, 412], // right 𦥑
    [350, 220, 650, 780], // middle 同
    [120, -80, 400, 120], [600, -80, 880, 120], // bottom 八
  ])
  const jiu = character('𦥑', [
    [110, -70, 200, 700], [150, 0, 450, 75], [540, 0, 850, 75], [800, -70, 890, 700],
  ])
  const entries = { 興: xing, 𦥑: jiu }
  const map = {
    ...files,
    'identity.json': identityOf(Object.entries({ ...records, ...entries })),
    ...shards('g', Object.entries(entries)),
  }
  const src = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  await compose(src, '興', { fontStyle: 'sans' })
  await compose(src, '𦥑', { fontStyle: 'sans' })
  const lifted = new Composer(src.store(), { fontStyle: 'sans' }).splitFrameGlyph('𦥑')
  expect(lifted._splitInset).toBe(true)
  expect(lifted.contours).toHaveLength(8)
  const fallback = new Composer(src.store(), { fontStyle: 'sans', exclude: ['興'] }).splitFrameGlyph('𦥑')
  expect(fallback._splitInset).toBeUndefined()
  expect(fallback.contours).toHaveLength(4)
})
