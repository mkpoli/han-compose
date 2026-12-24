import { expect, it } from 'bun:test'
import { flatDoorAgrees, holdsFlatDoor } from '../src/flat-doors.js'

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
  expect(flatDoorAgrees('pen-writing', '⿰車戸', '䡎')).toBe(false)
})

it('leaves a face that writes one door throughout as it is', () => {
  expect(flatDoorAgrees('fangsong', '⿰扌扇', '搧')).toBe(true)
})
