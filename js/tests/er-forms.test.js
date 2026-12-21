import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { TOP_ER_DONORS, cutTopErDonor, erFoot } from '../src/er-forms.js'
import { cutContours, pointsBox } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// Sans, FangSong and Regular (TW-Kai) records from exports bdfd736a5724-sans-compose-layout-v4-f7,
// bc98276861c0-fangsong-compose-layout-v4-fangsong-f7 and regular-bb67056.
import fixtures from './fixtures/er-forms.json'

const composer = (fontStyle, options = {}) => new Composer({
  manifest: { constants },
  rec: key => fixtures[fontStyle][key] ?? null,
  hosts: () => [],
  places: () => [],
}, { fontStyle, ...options })
const box = glyph => pointsBox(glyph.contours.flatMap(contour => [...contour.light]))
const host = (c, ch) => {
  const glyph = c.glyph(ch)
  return { h: ch, k: glyph.contours.map((_, i) => i), b: box(glyph) }
}

it('reads the foot of the right stroke: 儿 ends in a bar, 八 and 谷-top taper to a point', () => {
  for (const style of ['sans', 'fangsong']) {
    const c = composer(style)
    const er = c.glyph('儿'), ba = c.glyph('八')
    const erFootWidth = erFoot(er, box(er)), baFootWidth = erFoot(ba, box(ba))
    expect(erFootWidth).not.toBeNull()
    expect(baFootWidth).not.toBeNull()
    expect(erFootWidth).toBeGreaterThan(baFootWidth + 0.08)
    expect(c.erScale()).not.toBeNull()
  }
})

it('takes 儿 only where its top stroke ends in the foot this face draws 儿 with', () => {
  for (const style of ['sans', 'fangsong']) {
    const c = composer(style)
    expect(c.hasTopEr(c.parse('⿰亻⿳儿𠆢口'))).toBe(true)
    expect(c.hasTopEr(c.parse('⿱宀儿'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('儿'), c.parse('儿'))).toBe(true)
    expect(c.erAgreesIn(c.glyph('八'), c.parse('儿'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('谷'), c.parse('⿳儿𠆢口'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('谷'), c.parse('⿳八𠆢口'))).toBe(true)
    expect(c.erGlyph(c.parse('⿳儿𠆢口'), '谷')).toBeNull()
    expect(c.erGlyph(c.parse('⿳八𠆢口'), '谷')).toBe('谷')
  }
})

it('passes over a host cut whose 儿 is drawn as 八 and keeps one drawn as 儿', () => {
  for (const style of ['sans', 'fangsong', 'regular']) {
    const c = composer(style)
    expect(c.hostErAgrees(host(c, '儿'), c.parse('儿'))).toBe(true)
    expect(c.hostErAgrees(host(c, '八'), c.parse('儿'))).toBe(false)
    expect(c.hostErAgrees(host(c, '谷'), c.parse('⿳儿𠆢口'))).toBe(false)
  }
})

it('cuts compact footed top 儿 donors in Kai when the export has no T-slot 儿 hosts', () => {
  const c = composer('regular')
  for (const donor of TOP_ER_DONORS) {
    const glyph = c.glyph(donor.char)
    const cut = cutTopErDonor(glyph, donor.mode)
    expect(cut).not.toBeNull()
    expect(cut.indices.length).toBe(2)
    expect(c.erAgreesIn(cutContours(glyph, cut.indices, cut.box), '儿')).toBe(true)
  }
  const hosts = c.hostsOf('儿', 'T')
  expect(hosts.map(h => h.h)).toEqual(TOP_ER_DONORS.map(d => d.char))
  const excluded = composer('regular', { exclude: ['沿'] })
  expect(excluded.hostsOf('儿', 'T').map(h => h.h)).not.toContain('沿')
  expect(excluded.hostsOf('儿', 'T').map(h => h.h)).toContain('船')
  const preloaded = designedSources(c.parse('⿰亻⿳儿𠆢口'), 'regular')
  for (const donor of TOP_ER_DONORS) expect(preloaded).toContain(donor.char)
})

it('borrows flat footed 穴 儿 peers in T when fewer than TYPICAL_FEW own T hosts exist', () => {
  const c = composer('sans')
  const erHost = h => {
    const g = c.glyph('儿')
    return { h, v: 1, op: '⿱', ok: ['宀'], k: g.contours.map((_, i) => i), b: box(g) }
  }
  const withCave = new Composer({
    manifest: { constants },
    rec: key => fixtures.sans[key] ?? null,
    hosts: (written, place) => {
      if (written !== '儿') return []
      if (place === 'T') return [{ ...erHost('冏'), ok: ['口'] }]
      if (place === 'B') return [erHost('究'), erHost('空'), { ...erHost('兄'), ok: ['口'] }]
      return []
    },
    places: () => ['T', 'B'],
  }, { fontStyle: 'serif' })
  const listed = withCave.hostsOf('儿', 'T').map(h => h.h)
  expect(listed).toEqual(['冏', '究', '空'])
})
