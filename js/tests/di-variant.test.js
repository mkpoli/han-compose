import { expect, test } from 'bun:test'
import { fill, groupRings, pointsBox, rings } from '../src/geometry.js'
import cuts from '../data/di-variant.json' with { type: 'json' }
import { Composer } from '../src/compose.js'
import { constants, character } from './fixtures/small-export.js'

const di = '啇\u{E0102}'
const stem = character('扌', [[80, 0, 200, 790]])
function make(fontStyle, exclude = [], own = null) {
  const rec = key => key === '扌' ? stem : key === di ? own : null
  const cut = cuts[fontStyle]
  const composer = cut ? { font_sha256: { [cut.font]: cut.sha256 } } : {}
  return new Composer({ manifest: { constants, spelled: [], composer }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

for (const face of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
  test(face + ' separates the short bar above 啇 and places the selector as one part', () => {
    const composer = make(face)
    const glyph = composer.glyph(di)
    const top = glyph.contours.filter(c => pointsBox(c.light)[1] > glyph.box[3] - 120)
    expect(top).toHaveLength(1)
    const [left, bottom, right] = pointsBox(top[0].light)
    if (face === 'regular') {
      // TW-Kai 示 has a 422-unit top stroke above an 812-unit crossbar.
      expect((right - left) / (glyph.box[2] - glyph.box[0])).toBeCloseTo(422 / 812, 2)
    } else expect(right - left).toBeGreaterThan(350)
    expect(bottom).toBeGreaterThan(Math.max(...glyph.contours.filter(c => c !== top[0]).map(c => pointsBox(c.light)[3])))
    const tree = composer.parse('⿰扌' + di)
    expect(composer.cellLayout(tree).map(p => p.leaf)).toEqual([0, 1])
    const parts = composer.compose('⿰扌' + di)
    expect(parts).toHaveLength(2)
    expect(parts.every(p => [...p.target, ...p.weight].every(Number.isFinite))).toBe(true)
    for (const donor of [di, ...cuts[face].donors])
      expect(make(face, [donor]).glyph(di)).toBeFalsy()
  })
}

test('other selectors and supplied outlines retain their original sources', () => {
  expect(make('regular', [], stem).glyphRecord(di)).toBe(stem.G)
  for (const key of ['啇', '啇\u{E0100}', '啇\u{E0101}']) expect(make('regular').glyph(key)).toBeFalsy()
  for (const face of ['sans', 'serif']) expect(make(face).glyph(di)).toBeFalsy()
})

test('the face cut supersedes bundled and foreign fallbacks, keeps its own metrics, and honors donor exclusions', () => {
  const bundled = { G: { ...stem.G, v: 0, bundled: true } }
  const record = make('regular', [], bundled).rec(di)
  expect(record.G).toBe(make('regular').glyphRecord(di))
  expect(record.o).toBe(record.G.p.length)
  expect(make('serif', [], bundled).glyphRecord(di)).toBe(bundled.G)

  const foreign = { G: { ...stem.G, v: 0, f: 1 } }
  const replaced = make('regular', [], foreign).rec(di)
  expect(replaced.G).toBe(make('regular').glyphRecord(di))
  expect(Number.isFinite(replaced.ink)).toBe(true)

  // Excluding a donor must not retain a bundled or foreign fallback.
  expect(make('regular', ['示'], bundled).glyphRecord(di)).toBeFalsy()
  expect(make('regular', ['啇'], foreign).glyphRecord(di)).toBeFalsy()
})

test('regular and pen-writing cut seams have smooth heavy-master offsets without hooks or notches', () => {
  for (const [face, xMin, xMax, yMin, yMax] of [
    ['regular', 450, 600, 700, 730],
    ['pen-writing', 460, 540, 685, 705],
  ]) {
    const glyph = make(face).glyph(di)
    const seamDeltas = []
    for (const c of glyph.contours) {
      for (let i = 0; i < c.light.length; i += 2) {
        const lx = c.light[i], ly = c.light[i + 1]
        if (lx >= xMin && lx <= xMax && ly >= yMin && ly <= yMax) {
          seamDeltas.push([c.heavy[i] - lx, c.heavy[i + 1] - ly])
        }
      }
    }
    expect(seamDeltas.length).toBeGreaterThan(0)
    for (const [dx, dy] of seamDeltas) {
      expect(Math.abs(dx)).toBeLessThan(5)
      expect(dy).toBeGreaterThan(9)
    }
  }
})

test('TW-Kai has a single brush tip at the left of the long bar in both masters', () => {
  const { contours } = make('regular').glyph(di)
  expect(contours).toHaveLength(4)
  for (const master of ['light', 'heavy']) {
    const mask = fill(rings(contours, contours.map(c => c[master]), 32), 1000, [0, -120, 1000, 880])
    for (let x = 214; x < 330; x++) {
      let runs = 0
      for (let i = x; i < 300000; i += 1000) if (mask[i] && !mask[i - 1000]) runs++
      expect(runs).toBe(1)
    }
  }
})

test('TW-Kai keeps the smooth rising underside of 拦 between the two dots', () => {
  const { contours } = make('regular').glyph(di)
  for (const master of ['light', 'heavy']) {
    const mask = fill(rings(contours, contours.map(c => c[master]), 32), 1000, [0, -120, 1000, 880])
    const edge = []
    const ceiling = Math.max(...contours.slice(0, 3).map(c => pointsBox(c[master])[3]))
    expect(pointsBox(contours[3][master])[1]).toBeGreaterThan(ceiling)
    for (let x = 440; x <= 570; x += 10) {
      let y = 260
      while (y > 150 && !mask[y * 1000 + x]) y--
      expect(y).toBeGreaterThan(150)
      edge.push(y)
    }
    expect(edge[0] - edge.at(-1)).toBeGreaterThan(6)
    for (let i = 1; i < edge.length; i++) expect(edge[i]).toBeLessThanOrEqual(edge[i - 1])
  }
})

test('TW-Kai retains the native neighbour in each compound without touching the frame', () => {
  const composer = make('regular')
  for (const [name, host] of [['女', '嫡'], ['扌', '摘'], ['攵', '敵'], ['𧾷', '蹢'], ['釒', '鏑']]) {
    const seq = '⿰' + (host === '敵' ? di + name : name + di)
    const parts = composer.compose(seq)
    expect(parts.map(p => p.origin)).toContain('cut ' + host)
    const [a, b] = parts.map(p => fill(groupRings([p], 32), 512, [0, -120, 1000, 880]))
    expect(a.some((value, i) => value && b[i])).toBe(false)
    for (const excluded of [host, name, '示', '啇', '拦', di])
      expect(make('regular', [excluded]).diLayout(seq)).toBeNull()
  }
})

test('TW-Kai cuts require their own export when the manifest identifies the font', () => {
  const composer = make('regular')
  composer.data.manifest.composer = { font_sha256: { 'TW-Kai.ttf': 'other' } }
  expect(composer.glyph(di)).toBeFalsy()
  expect(composer.diLayout('⿰扌' + di)).toBeNull()
})

test('exported TW-Kai points recover the same placement and exclusions', () => {
  const { v, b, p, w } = cuts.regular
  const own = { G: { v, b, p, w } }
  expect(make('regular', ['示'], own).glyph(di)).toBeFalsy()
  expect(make('regular', [], own).diLayout('⿰扌' + di)[0].origin).toBe('cut 摘')
  const unknown = make('regular')
  delete unknown.data.manifest.composer
  expect(unknown.glyph(di)).toBeFalsy()
})
