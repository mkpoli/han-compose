import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { makePart } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { glyphForm, insideContours, insideDonors, namedForms, partnerKey, spelledCharacter, swappedInside } from '../src/ucv-glyph-forms.js'
import { character, constants, files, records, shards } from './fixtures/small-export.js'

const square = ([x0, y0, x1, y1], hole = false) => {
  const points = hole ? [x0, y0, x0, y1, x1, y1, x1, y0] : [x0, y0, x1, y0, x1, y1, x0, y1]
  return { ops: [], light: Float64Array.from(points), heavy: Float64Array.from(points) }
}
const boundsOf = c => {
  const xs = [...c.light].filter((_, i) => i % 2 === 0), ys = [...c.light].filter((_, i) => i % 2 === 1)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

it('reads the forms a description names and writes it in the other ones', () => {
  expect([...namedForms('⿰口⿱黒土')]).toEqual([['184', 'R']])
  expect([...namedForms('⿱⿰&X-00067;犬灬')]).toEqual([['184', 'L']])
  expect([...namedForms('⿰火東')]).toEqual([['186', 'R']])
  expect([...namedForms('⿰黑黒')]).toEqual([])
  expect([...namedForms('⿱⿰里犬灬')]).toEqual([['184', 'R']])
  expect([...namedForms('⿰火里')]).toEqual([])
  expect([...namedForms('里', true)]).toEqual([['184', 'R']])
  expect(partnerKey('⿱⿰&X-00067;犬灬')).toBe('⿱⿰里犬灬')
  expect(partnerKey('⿱⿰㇯黑灬犬灬')).toBe('⿱⿰里犬灬')
  expect(partnerKey('⿰口⿱黒土')).toBe('⿰口⿱黑土')
})

it('knows which form a face draws for its own characters', () => {
  // Noto Sans CJK JP draws 嚜 with 黑's dots and 墨 with 黒's lines.
  expect(glyphForm('sans', '嚜', '184')?.side).toBe('L')
  expect(glyphForm('sans', '墨', '184')?.side).toBe('R')
  expect(glyphForm('sans', '黙', '184')?.side).toBe('R')
})

it('swaps the inside of a box and keeps its walls and a stem running past it', () => {
  const wall = square([100, 100, 900, 800]), counter = square([200, 200, 800, 700], true)
  const stem = square([480, -100, 520, 900]), dot = square([300, 400, 380, 500])
  const host = makePart([wall, counter, stem, dot], [100, -100, 900, 900])
  expect(insideContours(host, [200, 200, 800, 700])).toEqual([counter, dot])
  const donor = makePart([square([0, 0, 400, 400]), square([50, 50, 350, 190], true), square([50, 210, 350, 350], true)], [0, 0, 400, 400])
  const swapped = swappedInside(host, [200, 200, 800, 700], donor, [50, 50, 350, 350])
  expect(swapped.contours.slice(0, 2)).toEqual([wall, stem])
  // The donor's two cells take the host's box, the line between them kept at its own weight.
  expect(swapped.contours.slice(2).map(c => boundsOf(c).map(Math.round))).toEqual([[200, 200, 800, 440], [200, 460, 800, 700]])
})

it('draws ⿰口⿱黒土 as 嚜 with 黒 in its box where the face draws 嚜 with 黑', async () => {
  // Noto Sans CJK JP's 嚜 box lies at [465, 587, 820, 739] and 黒's at [238, 489, 773, 743].
  const dots = [[520, 620, 600, 700], [690, 620, 770, 700]]
  const line = [[238, 606, 773, 626]]
  const glyphs = {
    ...records,
    嚜: { ...character('嚜', [[440, 560, 845, 760], ...dots, [80, 100, 380, 700]]), s: '⿰口⿱黒土' },
    黒: character('黒', [[210, 460, 800, 770], ...line]),
    黑: character('黑', [[210, 460, 800, 770], [300, 560, 380, 640]]),
    '⿰口⿱黒土': { e: '嚜' },
  }
  const input = { ...files, ...shards('g', Object.entries(glyphs)) }
  const source = createSource(async key => input[key] === undefined ? null : Uint8Array.from(Buffer.from(input[key])).buffer)
  const asked = await compose(source, '⿰口⿱黒土', { fontStyle: 'sans' })
  const own = await compose(source, '嚜', { fontStyle: 'sans' })
  // 嚜's two dots give way to 黒's one line; its box and 口 stay.
  expect(own.d.match(/M/g)?.length).toBe(4)
  expect(asked.d.match(/M/g)?.length).toBe(3)
  expect(asked.d.split('Z')[0]).toBe(own.d.split('Z')[0])
})

it('finds the character an inner spelling names, takes nothing from an excluded donor', async () => {
  // The identity table holds ⿰口⿱黒土 and ⿱黒土 but not ⿰口墨: the literal spelling still names 嚜.
  const dots = [[520, 620, 600, 700], [690, 620, 770, 700]]
  const glyphs = {
    ...records,
    嚜: { ...character('嚜', [[440, 560, 845, 760], ...dots, [80, 100, 380, 700]]), s: '⿰口⿱黒土' },
    墨: { ...character('墨', [[210, 460, 800, 770], [238, 606, 773, 626], [300, 100, 700, 200]]), s: '⿱黑土' },
    黒: character('黒', [[210, 460, 800, 770], [238, 606, 773, 626]]),
    '⿰口⿱黒土': { e: '嚜' },
    '⿱黒土': { e: '墨' },
  }
  const input = { ...files, ...shards('g', Object.entries(glyphs)) }
  const source = createSource(async key => input[key] === undefined ? null : Uint8Array.from(Buffer.from(input[key])).buffer)
  const asked = await compose(source, '⿰口⿱黒土', { fontStyle: 'sans' })
  expect(asked.origins).toEqual(['glyph 嚜 黒'])
  expect(asked.d.match(/M/g)?.length).toBe(3)
  const excluded = await compose(source, '⿰口⿱黒土', { fontStyle: 'sans', exclude: ['黒'] })
  expect(excluded.origins.some(o => o.includes('嚜 黒'))).toBe(false)
})

it('takes no host of the other form from another place either', () => {
  // Zhuque Fangsong's 燻 draws 熏; it lends 𤋱 no cut at R, nor at L when R has none.
  const cut = h => ({ h, k: [1], b: [400, 0, 900, 900] })
  const data = { manifest: { constants, spelled: [] }, rec: () => ({ G: { v: 1 } }), places: () => ['R', 'L'],
    hosts: () => [cut('燻')] }
  const fangsong = new Composer(data, { fontStyle: 'fangsong' })
  expect(fangsong.hostsOf('𤋱', 'R')).toEqual([])
})

it('names the character a {68} or UCV spelling describes', () => {
  expect(spelledCharacter('⿱⿰㇯黑灬占灬')).toBe('㸃')
  expect(spelledCharacter('⿱⿰\u{F0043}犬灬')).toBe('黙')
  expect(spelledCharacter('⿳亼田日')).toBe('㑹')
  expect(spelledCharacter('⿱里火')).toBe(null)
})

it('lends a box from the measured glyph closest in shape, drawn by the face itself', () => {
  // 黙's top-left is narrow: a 黑 drawn narrow beside another part fits it better than 黑 alone.
  const donors = insideDonors('sans', '184', 'L', '黙')
  expect(donors[0]).not.toBe('黑')
  expect(donors).toContain('黑')
  expect(insideDonors('sans', '184', 'L')).toEqual(['黑'])
})

it('keeps an operator index when folding a description to its character', () => {
  const data = { manifest: { constants, spelled: [] }, places: () => [], hosts: () => [],
    rec: (/** @type {string} */ key) => key === '⿵門黑' ? { e: '𨶯' } : null }
  const sans = new Composer(data, { fontStyle: 'sans' })
  expect(sans.ucvFolded('⿵門黑')).toBe('𨶯')
  expect(sans.ucvFolded('⿵[1]門黑')).toBe(null)
})
