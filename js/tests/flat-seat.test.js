import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'

const ring = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
  light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1) })
const tree = { contours: [ring(0, 220, 800, 270), ring(370, 0, 430, 400)], box: [0, 0, 800, 400] }
const sun = { contours: [ring(0, 0, 60, 400), ring(740, 0, 800, 400), ring(0, 340, 800, 400), ring(0, 0, 800, 60)], box: [0, 0, 800, 400] }
const low = [200, 0, 900, 350]

function flat(piece, room, child = '木') {
  const asked = []
  const composer = { C: { STRETCH: 1.6 }, ink: () => 80, host: (...args) => { asked.push(args); return piece && { piece, record: { h: '集' } } },
    place: (part, target, native, origin) => ({ part, target, origin }) }
  return { drawn: Composer.prototype.flatCut.call(composer, child, '鹿', room), asked }
}

test('a part in a low opening is cut from the foot of a stack', () => {
  const { drawn, asked } = flat(tree, low)
  expect(asked[0].slice(0, 4)).toEqual(['⿱', 1, '木', ['鹿']])
  expect(drawn).toHaveLength(1)
  expect(drawn[0].origin).toBe('learned 集')
  expect(drawn[0].target[2] - drawn[0].target[0]).toBeGreaterThan(600)
})

test('no such cut in a square opening, for a part between two sides, or where none is found', () => {
  expect(flat(tree, [200, 0, 900, 700])).toEqual({ drawn: null, asked: [] })
  expect(flat(tree, low, ['⿰', '木', '木']).drawn).toBeNull()
  expect(flat(sun, low, '日').drawn).toBeNull()
  expect(flat(null, low).drawn).toBeNull()
})
