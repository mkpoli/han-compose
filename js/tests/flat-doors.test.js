import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { flatDoorAgrees, holdsFlatDoor } from '../src/flat-doors.js'
import { constants } from './fixtures/small-export.js'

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

// 口 as a block whose top right corner stands under the end of a bar, a row or two below it.
const placed = (x0, y0, x1, y1) => ({
  part: { contours: [{ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]), heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]) }], box: [x0, y0, x1, y1] },
  source: [x0, y0, x1, y1], target: [x0, y0, x1, y1], weight: [0, 0],
})
const room = (style, right) => {
  const composer = new Composer({ manifest: { style, constants }, rec: () => null, hosts: () => [], places: () => [] })
  const left = [placed(80, 100, 340, 720)], bar = [placed(320, 740, 960, 780), placed(420, 0, 960, 600)]
  composer.space(0, [left, bar], false, true, ['口', right])
  return bar[0].target[0] - left[0].target[2]
}

it('keeps the bar of 戸 clear of a corner just below its end', () => {
  expect(room('serif', '扇')).toBeGreaterThan(0)
  expect(room('serif', '扁')).toBe(-20)
})
