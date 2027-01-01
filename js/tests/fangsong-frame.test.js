import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import { partOf, placed, pointsBox } from '../src/geometry.js'

const composer = (options = {}) => new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [], pending: () => false, missing: new Set() }, { fontStyle: 'fangsong', ...options })

test('Fangsong draws 𢦏 as 戴 holds it: one outline, the upper-right dot, and a full-height inner bay', () => {
  const c = composer()
  const part = partOf(c.glyphRecord('𢦏')), [frame, dot] = part.contours.map(ct => pointsBox(ct.light))
  expect(part.contours).toHaveLength(2)
  expect(frame[2] - frame[0]).toBeGreaterThan(0.95 * (part.box[2] - part.box[0]))
  expect(dot[0]).toBeGreaterThan((part.box[0] + part.box[2]) / 2)
  expect(dot[1]).toBeGreaterThan((part.box[1] + part.box[3]) / 2)
  // Unlike 哉's low crossbar and leftward sweep, 戴's frame leaves a full-height bay down to the floor.
  const room = c.room('⿹', [placed(part, part.box, c.face, 1, 'glyph 𢦏')], c.face)
  expect(room).not.toBeNull()
  expect(room[1]).toBeLessThanOrEqual(c.face[1] + 5)
  expect(room[3] - room[1]).toBeGreaterThan(500)
})

test('the part is not lent where 戴 is left out', () => {
  expect(composer({ exclude: ['戴'] }).glyphRecord('𢦏')).toBeNull()
})
