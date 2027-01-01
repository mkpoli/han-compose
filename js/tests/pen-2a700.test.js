import { expect, it } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { compose, createSource, sketch } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { partInk, pathRings, pointsBox } from '../src/geometry.js'
import { files, shards } from './fixtures/small-export.js'
import { exportSource } from './parity/parity.js'
import forms from '../data/extension-forms.json' with { type: 'json' }

function source(style, supplied, file = forms[style].font) {
  const composer = { font_sha256: { [file]: forms[style].sha256 } }
  const manifest = JSON.stringify({ ...JSON.parse(files['manifest.json']), style, composer })
  const data = { ...files, 'manifest.json': manifest, ...shards('g', supplied ? [['𪜀', { G: supplied, P: ["L"] }]] : []) }
  return createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
}

for (const fontStyle of ['pen-writing', 'regular', 'fangsong', 'sans', 'serif']) {
  it(`joins the return to both crossed stems of 𪜀 in ${fontStyle}`, async () => {
    const src = source(fontStyle)
    const { parts } = await compose(src, '⿱罒𪜀', { fontStyle, separate: true })
    expect(parts).toHaveLength(2)
    const [top, bottom] = parts.map(p => p.box)
    expect(top[1] + top[3]).toBeLessThan(bottom[1])
    expect(bottom[2]).toBeGreaterThan(top[2])
    const rings = pathRings(parts[1].d)
    expect(rings).toHaveLength(1)
    expect(pointsBox(rings[0])[2]).toBeGreaterThan(800)
    const preview = await sketch(src, '⿱罒𪜀', { fontStyle })
    expect(preview.map(p => p.index)).toEqual([0, 1])
    const composer = new Composer(src.store(), { fontStyle })
    expect(composer.outlines('𪜀')).toBe(1)
    expect(composer.ink('𪜀')).toBe(partInk(composer.glyph('𪜀')))
    for (const donor of forms[fontStyle].forms['𪜀'].donors) {
      const excluded = new Composer(src.store(), { fontStyle, exclude: [donor] })
      expect(excluded.glyph('𪜀')).toBeNull()
    }
  })
}

it('preserves the native Woodblock layers with and without separation', async () => {
  const fontStyle = 'woodblock'
  const src = source(fontStyle)
  const whole = await compose(src, '⿱罒𪜀', { fontStyle })
  const split = await compose(src, '⿱罒𪜀', { fontStyle, separate: true })
  expect(split.parts).toHaveLength(2)
  expect(split.d).toEqual(whole.d)
})

it('requires the primary file to match the pinned outline digest', async () => {
  const fontStyle = 'regular'
  const src = source(fontStyle, null, 'other.ttf')
  await expect(compose(src, '𪜀', { fontStyle })).rejects.toThrow()
})

it('rejects foreign and kindred records and honours a primary record', async () => {
  const fontStyle = 'pen-writing'
  const other = forms[fontStyle].forms['𡥦']
  for (const flag of [{ f: 1 }, { k: 1 }, { bundled: true }, {}]) {
    const src = source(fontStyle, { ...other, ...flag })
    const drawn = await compose(src, '𪜀', { fontStyle })
    const composer = new Composer(src.store(), { fontStyle })
    expect(composer.rec('𪜀', false).P).toEqual(['L'])
    expect(pathRings(drawn.d)).toHaveLength(Object.keys(flag).length ? 1 : other.p.length)
  }
})

for (const fontStyle of ['pen-writing', 'regular']) {
  it(`honours plain mode and nested exclusions in ${fontStyle}`, async () => {
    const src = source(fontStyle)
    await compose(src, '⿱𡥦𡥦', { fontStyle })
    const plain = new Composer(src.store(), { fontStyle, plain: true })
    expect(plain.compose('⿱𡥦𡥦').map(p => p.weight)).toEqual([[0, 0], [0, 0]])
    const excluded = new Composer(src.store(), { fontStyle, exclude: ['丨'] })
    expect(excluded.glyph('𪜀')).toBeNull()
  })
  const dir = join(process.env.HOME, 'projects/Philology/exports/f7', fontStyle + '-bb67056')
  it.if(existsSync(join(dir, 'manifest.json')))(`draws the six #200 descriptions from ${fontStyle}`, async () => {
    const src = exportSource(dir)
    const dense = '⿱苦⿲⿰⿹耳舌鼻⿳⿸⿹平惡意眼⿰淨𭰏⿰⿱女子身'
    expect(await sketch(src, dense, { fontStyle })).toHaveLength(13)
    for (const s of [...'𪜀𱺵𢀛𤍾𡥦𠮚𭰏', ...Object.keys(forms[fontStyle].layouts), '⿱⿱⿴𦥑同冖𤍾']) {
      const { d } = await compose(src, s, { fontStyle, separate: true })
      expect(d.length).toBeGreaterThan(100)
      const composer = new Composer(src.store(), { fontStyle })
      const placed = composer.compose(s)
      expect(placed.flatMap(p => p.part.contours).every(c => !c.foreign && !c.kindred)).toBeTrue()
    }
  })
}
