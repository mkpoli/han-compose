import { expect, it } from 'bun:test'
import { makePart } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

const rect = (x0, y0, x1, y1) => {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light.slice(), width: null }
}
const placed = (...contours) => {
  const part = makePart(contours)
  return { part, source: part.box, target: part.box.slice(), weight: [0, 0], fixed: false }
}
const composer = { stem0: [[60], [60]], C: constants, facingLeast: () => 4 }
const clear = (a, b) => Composer.prototype.clearFrameHook.call(composer, a, b)
/** 冂 with its hook drawn at the foot of the right leg. */
const frame = () => [placed(rect(100, 400, 160, 800), rect(740, 400, 800, 800), rect(100, 740, 800, 800), rect(600, 400, 740, 430))]

it('keeps a bar below 冂 clear of its hook', () => {
  const a = frame(), b = [placed(rect(80, 360, 850, 398), rect(200, 360, 260, 520))]
  clear(a, b)
  const hook = a[0].target[1], scale = (b[0].target[3] - b[0].target[1]) / 160
  expect(hook - (b[0].target[1] + 38 * scale)).toBeGreaterThanOrEqual(16)
})

it('leaves a part alone that stands clear of the hook', () => {
  const a = frame(), b = [placed(rect(80, 200, 850, 260), rect(200, 200, 260, 520))]
  const before = [a[0].target.slice(), b[0].target.slice()]
  clear(a, b)
  expect([a[0].target, b[0].target]).toEqual(before)
})

it('measures the gap sideways too', () => {
  // The head stands beside the tip of the hook, 8 units off and never below it.
  const a = frame(), b = [placed(rect(80, 200, 850, 260), rect(530, 200, 592, 440))]
  clear(a, b)
  expect(Math.hypot(8, a[0].target[1] - b[0].target[3])).toBeGreaterThanOrEqual(20)
})

it('leaves a part turned upside down as it stands', () => {
  const a = frame(), b = [{ ...placed(rect(80, 322, 850, 360), rect(200, 200, 260, 360)), flips: [{ x: true, y: true, about: [465, 360] }] }]
  const before = b[0].target.slice()
  clear(a, b)
  expect(b[0].target).toEqual(before)
})
