import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import { partOf, pointsBox } from '../src/geometry.js'

const composer = (options = {}) => new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [], pending: () => false, missing: new Set() }, { fontStyle: 'fangsong', ...options })

test('Fangsong draws 𢦏 as 哉 holds it: one outline and the dot at its upper right', () => {
  const { contours, box } = partOf(composer().glyphRecord('𢦏')), [frame, dot] = contours.map(c => pointsBox(c.light))
  expect(contours).toHaveLength(2)
  expect(frame[2] - frame[0]).toBeGreaterThan(0.95 * (box[2] - box[0]))
  expect(dot[0]).toBeGreaterThan((box[0] + box[2]) / 2)
  expect(dot[1]).toBeGreaterThan((box[1] + box[3]) / 2)
})

test('the part is not lent where 哉 is left out', () => {
  expect(composer({ exclude: ['哉'] }).glyphRecord('𢦏')).toBeNull()
})
