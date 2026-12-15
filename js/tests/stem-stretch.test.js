import { expect, it } from 'bun:test'
import { commands, drawnContours, makePart, placed, pointsBox } from '../src/geometry.js'
import { applyStemPreservingStretch, detectTwoWallFrame } from '../src/stem-stretch.js'

const rectContour = (x0, y0, x1, y1) => ({
  ops: commands('MLLL'),
  light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
  heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
  width: [80, 80],
})

// 2-wall open frame (冂): left leg [100..180], right leg [820..900], top bar [100..900, 720..800].
const makeFramePart = () => makePart([
  rectContour(100, 0, 180, 800),
  rectContour(820, 0, 900, 800),
  rectContour(100, 720, 900, 800),
], [100, 0, 900, 800])

it('detects 2-wall frames and rejects shapes with interior vertical stems', () => {
  const frame = makeFramePart()
  const walls = detectTwoWallFrame(frame)
  expect(walls).not.toBeNull()
  expect(walls.xL).toBeGreaterThan(170)
  expect(walls.xL).toBeLessThan(260)
  expect(walls.xR).toBeGreaterThan(740)
  expect(walls.xR).toBeLessThan(840)

  // Adding a tall center vertical stem (like 田/門) must be rejected.
  const withCenter = makePart([
    ...frame.contours,
    rectContour(460, 0, 540, 800),
  ], [100, 0, 900, 800])
  expect(detectTwoWallFrame(withCenter)).toBeNull()
})

it('preserves upright stem thickness and widens the interior span on horizontally stretched frames', () => {
  const original = makeFramePart()
  const origLeftCopy = Float64Array.from(original.contours[0].light)
  // Place an 800x800 frame into an 800x400 band: sx = 1.0, sy = 0.5 (2:1 horizontal stretch).
  const p = placed(original, [100, 0, 900, 800], [100, 0, 900, 400], 1, 'glyph 冂')

  const beforeLeft = pointsBox(drawnContours(p)[0])
  const beforeWallW = beforeLeft[2] - beforeLeft[0] // 80 units (2x thicker than 40-unit top bar!)

  const warped = applyStemPreservingStretch(p, 'fangsong')
  expect(warped).toBe(true)

  // Original cached glyph contours must remain untouched.
  expect(original.contours[0].light).toEqual(origLeftCopy)

  const afterContours = drawnContours(p)
  const afterLeft = pointsBox(afterContours[0])
  const afterRight = pointsBox(afterContours[1])
  const afterWallW = afterLeft[2] - afterLeft[0]

  // Upright wall thickness is reduced from 80 toward ~56 (80 * sqrt(1.0 * 0.5)), avoiding affine bloat
  // while staying strong on high-contrast faces.
  expect(afterWallW).toBeLessThan(beforeWallW * 0.78)
  expect(afterWallW).toBeGreaterThan(48)
  // Outer edges remain anchored at 100 and 900, and the interior opening widens.
  expect(afterLeft[0]).toBeCloseTo(100, 1)
  expect(afterRight[2]).toBeCloseTo(900, 1)
  expect(afterRight[0] - afterLeft[2]).toBeGreaterThan(680)
})

it('skips modulated brush faces and non-stretched frames', () => {
  const pBrush = placed(makeFramePart(), [100, 0, 900, 800], [100, 0, 900, 400], 1, 'glyph 冂')
  expect(applyStemPreservingStretch(pBrush, 'regular')).toBe(false)
  expect(applyStemPreservingStretch(pBrush, 'pen-writing')).toBe(false)

  const pSquare = placed(makeFramePart(), [100, 0, 900, 800], [100, 0, 900, 800], 1, 'glyph 冂')
  expect(applyStemPreservingStretch(pSquare, 'sans')).toBe(false)
})
