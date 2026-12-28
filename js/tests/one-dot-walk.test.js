import { expect, test } from 'bun:test'
import { oneDotWalk, walkDots } from '../src/one-dot-walk.js'

const rect = (x0, y0, x1, y1) => ({ ops: [], light: [x0, y0, x1, y0, x1, y1, x0, y1], heavy: [x0, y0, x1, y0, x1, y1, x0, y1] })
const sweep = rect(0, 0, 1000, 400), upper = rect(40, 800, 200, 900), lower = rect(0, 600, 160, 700), held = rect(400, 200, 900, 950)

test('the two dots of a walk are found, the upper one first, beside whatever it holds', () => {
  expect(walkDots([sweep, lower, held, upper].map(c => [c.light[0], c.light[1], c.light[2], c.light[5]]))).toEqual([3, 1])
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
