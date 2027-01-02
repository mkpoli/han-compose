import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { flatDoorAgrees, holdsFlatDoor } from '../src/flat-doors.js'
import { character, constants } from './fixtures/small-export.js'

it('finds the parts a face draws with 戸', () => {
  expect(holdsFlatDoor('sans', '⿰扌扇')).toBe(true)
  expect(holdsFlatDoor('sans', '⿰扌⿸戸羽')).toBe(true)
  expect(holdsFlatDoor('sans', '⿰扌⿸户羽')).toBe(false)
  expect(holdsFlatDoor('sans', '⿰糸扁')).toBe(false)
})

it('reads a part with a variation selector as its sequence', () => {
  expect(holdsFlatDoor('sans', '⿰扌扇\u{E0101}')).toBe(false)
})

it('takes 戸 only from a glyph that draws it', () => {
  expect(flatDoorAgrees('sans', '⿰扌扇', '搧')).toBe(false)
  expect(flatDoorAgrees('serif', '⿰火扇', '煽')).toBe(false)
  expect(flatDoorAgrees('sans', '⿰氵戻', '涙')).toBe(true)
  expect(flatDoorAgrees('sans', '⿰糸扁', '編')).toBe(true)
  expect(flatDoorAgrees('serif', '⿰口肩', '𭈞')).toBe(true)
  expect(flatDoorAgrees('sans', '⿰口肩', '𭈞')).toBe(false)
  expect(flatDoorAgrees('pen-writing', '⿰車戸', '䡎')).toBe(false)
})

it('leaves a face that writes one door throughout as it is', () => {
  expect(flatDoorAgrees('fangsong', '⿰扌扇', '搧')).toBe(true)
})

it('reads the list of the face the records come from', () => {
  const composer = style => new Composer({ manifest: { style, constants }, rec: () => null, hosts: () => [], places: () => [] })
  expect(composer('sans').doorAgrees('⿰口肩', '𭈞')).toBe(false)
  expect(composer('serif').doorAgrees('⿰口肩', '𭈞')).toBe(true)
  expect(composer('fangsong').hostDoorAgrees({ h: '搧' }, '扇')).toBe(true)
})

it('fits the door and its contents together in a short cell', () => {
  const records = Object.fromEntries([...'戸戶户犬'].map(ch => [ch, character(ch, [[0, 0, 100, 900], [0, 800, 900, 900], [0, 500, 900, 600]])]))
  const c = new Composer({ manifest: { constants }, layout: { ops: ['⿸'] }, rec: k => records[k], hosts: () => [], places: () => [] })
  let held
  c.learned = (op, [frame, inner], region) => {
    expect(region).toBeNull()
    const parts = [frame, inner].map((ch, i) => ({
      part: c.glyph(ch), source: c.glyph(ch).box, target: i ? [200, 0, 1000, 550] : [0, 0, 900, 1000],
    }))
    held = parts[1]
    return parts
  }
  for (const door of '戸戶户') {
    const pair = c.node(['⿸', door, '犬'], [50, 0, 950, 600])
    expect(pair[1]).toBe(held)
    expect(pair.map(p => p.target)).toEqual([[50, 0, 860, 600], [230, 0, 950, 330]])
  }
})

it('raises the lower bar of Woodblock 戸 without thinning it or moving the foot', () => {
  const glyph = character('戸', [[200, -120, 260, 661], [260, 443, 847, 465], [189, 796, 873, 879]])
  const c = new Composer({
    manifest: { style: 'woodblock', constants }, rec: k => k === '戸' ? glyph : null,
    hosts: () => [], places: () => [],
  }, { fontStyle: 'woodblock' })
  const { piece } = c.doorForm('⿸', '戸')
  const ys = piece.contours[1].light.filter((_, i) => i % 2)
  expect(Math.min(...ys)).toBeGreaterThan(500)
  expect(Math.max(...ys) - Math.min(...ys)).toBe(22)
  expect(piece.box[1]).toBe(-120)
  expect(c.doorForm('⿸', '尸')).toBeNull()
  expect(c.doorForm('⿰', '戸')).toBeNull()
})
