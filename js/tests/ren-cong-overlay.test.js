import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { fill, groupRings, pointsBox, union } from '../src/geometry.js'

const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const localFaces = [
  ['sans', path.join(exportsDir, 'sans-6290a89')],
  ['serif', path.join(exportsDir, 'serif-6290a89')],
  ['woodblock', path.join(exportsDir, 'woodblock-bb67056')],
  ['fangsong', path.join(exportsDir, 'fangsong-bb67056')],
  ['pen-writing', path.join(exportsDir, 'pen-writing-bb67056')],
  ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular-bb67056')],
]

const localSource = dir => createSource(async name => {
  const file = path.join(dir, name)
  if (!fs.existsSync(file)) return null
  const buf = fs.readFileSync(file)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
})

describe('⿻人⿱从丛 piercing overlay (#815)', () => {
  it('computes symmetric target boxes for ⿻人⿱从丛 and ignores unrelated overlays', () => {
    const c = Object.create(Composer.prototype)
    const region = [100, 0, 900, 700]
    const fwd = c.renCongPierceBoxes(['人', ['⿱', '从', '丛']], region)
    const rev = c.renCongPierceBoxes([['⿱', '从', '丛'], '人'], region)
    expect(fwd).not.toBeNull()
    expect(rev).not.toBeNull()
    const expectedRen = [100, 0, 900, 700 * 0.94]
    expect(fwd[0]).toEqual(expectedRen)
    expect(rev[1]).toEqual(expectedRen)
    expect(fwd[1]).toEqual(rev[0])
    expect(fwd[1][1]).toBeGreaterThan(region[1] + 0.25 * (region[3] - region[1]))
    expect(c.renCongPierceBoxes(['大', ['⿱', '从', '丛']], region)).toBeNull()
    expect(c.renCongPierceBoxes(['人', ['⿱', '从', '从']], region)).toBeNull()
  })

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws ⿱亠⿻人⿱从丛 and ⿰亻⿱亠⿻人⿱从丛 cleanly in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const seq of ['⿱亠⿻人⿱从丛', '⿻人⿱从丛', '⿻⿱从丛人', '⿰亻⿱亠⿻人⿱从丛']) {
        const drawing = await compose(src, seq, { fontStyle })
        expect(drawing.d.length).toBeGreaterThan(0)
      }
      const leaves = await sketch(src, '⿱亠⿻人⿱从丛', { fontStyle })
      expect(leaves).toHaveLength(4)
      expect(await sketch(src, '⿰亻⿱亠⿻人⿱从丛', { fontStyle })).toHaveLength(5)

      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿱亠⿻人⿱从丛')
      const ren = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 0)
      const topPair = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 1 && p.branch[2] === 0)
      const botCong = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 1 && p.branch[2] === 1)
      expect(ren.length).toBeGreaterThan(0)
      expect(topPair.length).toBe(2)
      expect(botCong.length).toBe(3)

      const renBox = union(groupRings(ren).map(pointsBox))
      const topBox = union(groupRings(topPair).map(pointsBox))
      const botBox = union(groupRings(botCong).map(pointsBox))
      const h = renBox[3] - renBox[1]
      // Central 人's legs extend below 丛's horizontal bar, and 从 sits above 丛.
      expect(botBox[1] - renBox[1]).toBeGreaterThan(0.18 * h)
      expect(topBox[1]).toBeGreaterThan(botBox[1])
      expect(topBox[3]).toBeGreaterThan(botBox[3])
      // Sketch frame for 人 matches composed ink bounds closely.
      const [, sy, , sh] = leaves[1].box
      expect(Math.abs((880 - sy) - renBox[3])).toBeLessThan(60)
      expect(Math.abs((880 - (sy + sh)) - renBox[1])).toBeLessThan(60)
    })
  }
})

// Pinned native outlines make these checks independent of local font exports.
const donors = JSON.parse(fs.readFileSync(new URL('./fixtures/ren-cong-donors.json', import.meta.url), 'utf8'))
const { partOf, scaleOf, segments } = await import('../src/geometry.js')
function nativeComposer(style) {
  const c = Object.create(Composer.prototype)
  c.fontStyle = style
  c.exclude = new Set()
  const glyphs = Object.fromEntries(Object.entries(donors[style]).map(([ch, record]) => [ch, partOf(record)]))
  c.glyph = ch => glyphs[ch] ?? null
  c.excluded = ch => c.exclude.has(ch)
  c.ink = () => 100
  c.node = (ch, target) => [{ part: glyphs['火'], source: glyphs['火'].box, target, origin: `glyph ${ch}`, branch: [] }]
  return c
}

for (const style of Object.keys(donors)) {
  it(`preserves native spine, four miniatures, bar and masters in ${style}`, () => {
    const c = nativeComposer(style), donor = style === 'fangsong' ? '火' : '爽'
    const fire = c.glyph(donor), san = c.glyph('傘')
    const originals = [...fire.contours, ...san.contours].map(ct => [Array.from(ct.light), Array.from(ct.heavy)])
    const spine = c.renCongSpine().part
    const bounds = union(fire.contours.map(ct => pointsBox(ct.light)))
    const feet = fire.contours.flatMap(ct => Array.from(ct.light).filter((v, i, a) => i % 2 === 0 && a[i + 1] < (bounds[1] + bounds[3]) / 2))
    const expected = [Math.min(...feet), bounds[1], Math.max(...feet), bounds[3]]
    spine.box.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 10))
    const { pieces, bar } = c.renCongFlanks()
    expect(pieces.map(p => p.contours.length)).toEqual(Array(4).fill(['sans', 'serif'].includes(style) ? 2 : 1))
    expect(pieces.every(p => p.contours.every(ct => san.contours.includes(ct)))).toBe(true)
    expect(bar.contours).toHaveLength(1)
    expect(bar.box[3] - bar.box[1]).toBeLessThan(0.15 * (san.box[3] - san.box[1]))
    for (const region of [[0, 0, 1000, 1000], [400, 0, 950, 900]]) {
      const parts = c.renCongPierce(['人', ['⿱', '从', '丛']], region)
      expect(parts.map(p => p.origin)).toEqual([`pierce ${donor}`, ...Array(4).fill('flank 傘'), 'bar 傘'])
      expect(parts.every(p => p.fixed)).toBe(true)
      expect(parts[0].target).toEqual([region[0], region[1], region[2], region[1] + 0.94 * (region[3] - region[1])])
      const masks = parts.map(p => fill(groupRings([p]), 500, region))
      expect(masks.slice(1, 5).every(mask => !mask.some((v, i) => v && masks[0][i]))).toBe(true)
      const scales = parts.slice(1, 5).map(scaleOf)
      scales.forEach(s => s.forEach((v, i) => expect(v).toBeCloseTo(scales[0][i], 10)))
      const reverse = c.renCongPierce([['⿱', '从', '丛'], '人'], region)
      expect(reverse.map(p => p.target)).toEqual([...parts.slice(1), parts[0]].map(p => p.target))
      for (const p of parts) for (const ct of p.part.contours) {
        expect(ct.heavy.length).toBe(ct.light.length)
        expect(Array.from(ct.heavy).every(Number.isFinite)).toBe(true)
        expect(segments(ct.ops, ct.heavy).length).toBe(segments(ct.ops, ct.light).length)
      }
    }
    expect([...fire.contours, ...san.contours].map(ct => [Array.from(ct.light), Array.from(ct.heavy)])).toEqual(originals)
  })
}

for (const style of ['woodblock', 'regular']) {
  it(`rejects changed surgical donor outlines in ${style}`, () => {
    const c = nativeComposer(style), fire = c.glyph('爽')
    const changed = { ...fire, contours: fire.contours.map(ct => ({ ...ct, light: ct.light.map((v, i) => v + (i % 2 ? 0 : 20)) })) }
    expect(c.renCongCut(changed, 'spine')).toBeNull()
  })
}
for (const excluded of ['爽', '傘']) {
  it(`respects excluded donor ${excluded}`, () => {
    const c = nativeComposer('regular')
    c.exclude.add(excluded)
    const parts = c.renCongPierce(['人', ['⿱', '从', '丛']], [0, 0, 1000, 1000])
    expect(parts.length).toBeGreaterThan(0)
    expect(parts.every(p => !p.origin.includes(excluded))).toBe(true)
  })
}
