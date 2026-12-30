// 是 round a part inside a stack (⿱巛⿺是扌): where the 是 at hand fills the cell, the 是 of a
// character that draws it round a part (匙) goes there instead.
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { partOf, placed, within } from '../src/geometry.js'
import { character, constants } from './fixtures/small-export.js'

const region = [0, 0, 1000, 800]
// 日 over a bar across the cell, and a foot under it.
const whole = partOf(character('是', [[180, 480, 820, 800], [20, 380, 980, 440], [440, 60, 520, 380], [20, 0, 980, 60]]).G)
// The same strokes left of the part they hold, over the foot.
const round = partOf(character('是', [[60, 480, 440, 800], [20, 380, 480, 440], [220, 60, 280, 380], [20, 0, 980, 60]]).G)

/** A composer whose layout seats the held part right of 是, over its foot. */
function composer(/** @type {string | null} */ op) {
  const c = new Composer({ manifest: { constants, spelled: [], style: 'sans', stem: [[60, 60], [60, 60]] },
    layout: { ops: ['⿺'] }, places: () => [], rec: () => null, hosts: () => [] }, { fontStyle: 'sans' })
  c.predict = () => [[0, 0, 1000, 800], [540, 100, 960, 780]]
  c.glyph = ch => ch === '是' ? whole : null
  c.ink = () => 1
  c.host = () => op ? { record: { h: '匙', op }, piece: round } : null
  return c
}
const drawn = (/** @type {typeof whole} */ part, /** @type {string} */ origin) => [placed(part, part.box, region, 1, origin)]

describe('a lower-left frame inside a stack', () => {
  for (const origin of ['glyph 是', 'instance 翨']) {
    it(`takes the 是 of 匙 where ${origin} leaves the part no room`, () => {
      const c = composer('⿺')
      const under = c.sweptUnder(['是', '扌'], drawn(whole, origin), region)
      expect(under?.swept.map(p => p.origin)).toEqual(['host 匙'])
      expect(under?.held).toEqual([540, 100, 960, 780])
      expect(within(under?.held ?? [], c.room('⿺', under?.swept, region))).toBeGreaterThanOrEqual(c.C.ROOM_TRUST)
    })
  }

  it('keeps a frame that leaves the part its room', () => {
    expect(composer('⿺').framedFoot(['是', '扌'], drawn(round, 'host 題'), region)).toBeNull()
  })

  it('leaves a frame with a corrected form as it was drawn', () => {
    const c = composer('⿺')
    c.forced = () => true
    expect(c.framedFoot(['是', '扌'], drawn(whole, 'glyph 是'), region)).toBeNull()
  })

  it('takes no 是 from a character that does not draw it round a part', () => {
    expect(composer('⿰').framedFoot(['是', '扌'], drawn(whole, 'glyph 是'), region)).toBeNull()
    expect(composer(null).framedFoot(['是', '扌'], drawn(whole, 'glyph 是'), region)).toBeNull()
  })
})
