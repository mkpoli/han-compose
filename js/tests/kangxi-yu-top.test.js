import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { compose, fromUrl } from '../src/loader.js'
import { character, constants } from './fixtures/small-export.js'

it('preloads 翣 and 羿 for sans/serif and 羽 for brush faces when Kangxi 羽 appears', () => {
  const c = new Composer({ manifest: { constants }, rec: () => null, hosts: () => [], places: () => [] })
  for (const seq of ['⿱羽\u{E0100}夾', '⿱羽\uFE00夾', '⿱\uFA1E夾']) {
    for (const style of ['sans', 'serif']) {
      const sources = designedSources(c.parse(seq), style)
      expect(sources).toContain('翣')
      expect(sources).toContain('羿')
    }
    for (const style of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const sources = designedSources(c.parse(seq), style)
      expect(sources).toContain('羽')
    }
  }
})

it('cuts top Kangxi 羽 from native 翣/羿 in sans/serif and falls back to 羽 record when absent', () => {
  const sha = character('翣', [
    [90, 540, 450, 800],
    [530, 540, 890, 800],
    [100, 640, 320, 750],
    [100, 510, 410, 680],
    [510, 640, 740, 750],
    [525, 515, 835, 680],
    [120, 100, 880, 430],
  ])
  const yuBase = character('羽', [[40, -80, 920, 800]])
  const recs = { '翣': sha, '羽': yuBase }

  const sans = new Composer({
    manifest: { style: 'sans', constants },
    rec: key => recs[key] ?? null,
    hosts: () => [],
    places: () => [],
  }, { fontStyle: 'sans' })

  for (const ch of ['羽\u{E0100}', '羽\uFE00', '\uFA1E']) {
    const found = sans.host('⿱', 0, ch, ['夾'], [80, 458, 890, 800], true)
    expect(found).not.toBeNull()
    expect(found.record.h).toBe('翣')
    expect(found.piece.contours.length).toBe(6)
    expect(found.piece.box[2] - found.piece.box[0]).toBeGreaterThan(750)
  }

  // Brush face without a 羽󠄀 record falls back to 羽's record for both layout metadata and outline.
  const fangsong = new Composer({
    manifest: { style: 'fangsong', constants },
    rec: key => recs[key] ?? null,
    hosts: () => [],
    places: () => [],
  }, { fontStyle: 'fangsong' })
  expect(fangsong.variantRecord('羽\u{E0100}', false)).not.toBeNull()
  expect(fangsong.variantRecord('羽\u{E0100}', true)?.G).toBeDefined()

  const fangsongExcluded = new Composer({
    manifest: { style: 'fangsong', constants },
    rec: key => recs[key] ?? null,
    hosts: () => [],
    places: () => [],
  }, { fontStyle: 'fangsong', exclude: ['羽'] })
  expect(fangsongExcluded.variantRecord('羽\u{E0100}', false)).toBeNull()
  expect(fangsongExcluded.variantRecord('羽\u{E0100}', true)).toBeNull()
})

const exportsDir = join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const localExports = [
  ['sans', join(exportsDir, 'sans-6290a89')],
  ['serif', join(exportsDir, 'serif-6290a89')],
  ['woodblock', join(exportsDir, 'woodblock-bb67056')],
  ['fangsong', join(exportsDir, 'fangsong-bb67056')],
  ['regular', join(exportsDir, 'regular-bb67056')],
  ['pen-writing', join(exportsDir, 'pen-writing-bb67056')],
]
const DATA = join(import.meta.dirname, '..', 'data')
const makeFetch = root => async url => {
  const text = decodeURIComponent(String(url))
  const p = text.startsWith(root) ? text : join(DATA, text.replace(/^.*\/data\//, ''))
  if (!existsSync(p)) return new Response(null, { status: 404 })
  return new Response(readFileSync(p), { status: 200 })
}

it.if(localExports.every(([, dir]) => existsSync(join(dir, 'manifest.json'))))(
  'renders ⿱羽󠄀夾 with matching top width and host cut across all six faces',
  async () => {
    for (const [style, dir] of localExports) {
      const src = fromUrl(`${dir}/`, { fetch: makeFetch(dir) })
      const ivs = await compose(src, '⿱羽\u{E0100}夾', { fontStyle: style, separate: true })
      const svs = await compose(src, '⿱羽\uFE00夾', { fontStyle: style, separate: true })
      const compat = await compose(src, '⿱\uFA1E夾', { fontStyle: style, separate: true })
      const plain = await compose(src, '⿱羽夾', { fontStyle: style, exclude: ['翜'], separate: true })
      for (const variant of [ivs, svs, compat]) {
        expect(variant.parts.length).toBe(2)
        expect(variant.parts[0].origin).not.toMatch(/^glyph /)
        expect(Math.abs(variant.parts[0].box[2] - plain.parts[0].box[2])).toBeLessThan(15)
      }
      // Standalone 羽󠄀 also renders without throwing on every face.
      const alone = await compose(src, '羽\u{E0100}', { fontStyle: style, separate: true })
      expect(alone.parts.length).toBe(1)
    }
  },
)
