import { expect, test } from 'bun:test'
import { oneDotWalk, seatOneDot, twoDotWalk, walkDots } from '../src/one-dot-walk.js'

const rect = (x0, y0, x1, y1) => ({ ops: [], light: [x0, y0, x1, y0, x1, y1, x0, y1], heavy: [x0, y0, x1, y0, x1, y1, x0, y1] })
const sweep = rect(0, 0, 1000, 400), upper = rect(40, 800, 200, 900), lower = rect(0, 600, 160, 700), held = rect(400, 200, 900, 950)

test('the two dots of a walk are found, the upper one first, beside whatever it holds', () => {
  expect(walkDots([sweep, lower, held, upper].map(c => [c.light[0], c.light[1], c.light[2], c.light[5]]))).toEqual([3, 1, []])
})

test('one dot is left halfway between the two, and the box of the part stays', () => {
  const part = oneDotWalk({ contours: [sweep, upper, lower], box: [0, 0, 1000, 900] })
  expect(part.contours).toHaveLength(2)
  expect(part.contours[1].light.slice(0, 2)).toEqual([20, 700])
  expect(part.contours[1].heavy.slice(0, 2)).toEqual([20, 700])
  expect(part.box).toEqual([0, 0, 1000, 900])
})

test('a walk with one dot, and a drawing without a sweep, are left as they are', () => {
  expect(oneDotWalk({ contours: [sweep, upper, held], box: [0, 0, 1000, 950] })).toBeNull()
  expect(walkDots([[0, 0, 100, 900], [900, 0, 1000, 900]])).toBeNull()
})

test('a scrap beside the dots is no dot, and goes with them', () => {
  const scrap = rect(200, 890, 210, 897), box = [0, 0, 1000, 900]
  expect(oneDotWalk({ contours: [sweep, upper, lower, scrap], box }).contours).toHaveLength(2)
  expect(oneDotWalk({ contours: [sweep, upper, scrap], box })).toBeNull()
})

test('the strokes of the held part are never taken for the dots of the walk', () => {
  const water = { part: { contours: [sweep, upper, lower], box: [0, 0, 1000, 900] } }
  const single = [{ part: { contours: [sweep, upper], box: [0, 0, 1000, 900] } }, water]
  seatOneDot(single)
  expect(single[1]).toBe(water)
  expect(single[1].part.contours).toHaveLength(3)
  const double = [water, water]
  seatOneDot(double)
  expect(double.map(p => p.part.contours.length)).toEqual([2, 3])
})

test('one dot is set twice, the upper one to the right, clear of the body and of each other', () => {
  const box = [0, 0, 1000, 900], part = twoDotWalk({ contours: [sweep, upper, held], box })
  const [first, second] = part.contours.slice(1, 3).map(c => [c.light[0], c.light[1], c.light[2], c.light[5]])
  expect(part.contours).toHaveLength(4)
  expect(first[0]).toBeGreaterThan(second[0])
  expect(first[1]).toBeGreaterThan(second[3])
  expect(second[1]).toBeGreaterThan(400)
  expect(part.contours[3]).toBe(held)
  expect(part.box).toEqual(box)
})

test('a walk with two dots, dots without a walk, and a dot without room stay as they are', () => {
  const box = [0, 0, 1000, 900]
  expect(twoDotWalk({ contours: [sweep, upper, lower], box })).toBeNull()
  expect(twoDotWalk({ contours: [upper, lower], box })).toBeNull()
  expect(twoDotWalk({ contours: [rect(0, 0, 1000, 810), upper], box })).toBeNull()
})
