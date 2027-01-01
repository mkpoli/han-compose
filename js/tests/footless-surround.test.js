import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { makePart } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'

/** A closed square, which has no foot to draw out under a part beside it. */
const square = [0, 0, 1000, 0, 1000, 1000, 0, 1000]
const box = [0, 0, 1000, 1000]
const outerOf = (/** @type {string} */ char) => [{
  part: makePart([{ light: square, heavy: square, ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['Z', 0]] }], box),
  source: box, target: box, weight: [0, 0], origin: `glyph ${char}`,
}]
/** Outline lengths. @type {Record<string, number>} */
const INK = { 両: 8000, 林: 9000, 火: 4937, 卜: 2687, 𠃍: 5200 }
const leavesNoRoom = (/** @type {string[]} */ children, /** @type {number[] | null} */ room) =>
  Composer.prototype.leavesNoRoom.call(/** @type {any} */ ({
    ink: (/** @type {string} */ ch) => INK[ch], room: () => room, tailForm: () => null, C: { FACING: [72, 53], SWEEP_REACH: [0.15, 0.25], SWEEP_PRESSED: 0.4, SWEEP_END: 0.12, SWEEP_RISE: 0.3, SWEEP_FOOT: 0.3 },
  }), children, outerOf(children[0]), [500, 300, 950, 950], box)

describe('a lower-left surround drawn from a glyph with no foot', () => {
  it('sets a component beside the glyph where its opening is too small', () => {
    expect(leavesNoRoom(['両', '林'], [600, 100, 800, 300])).toBe(true)
    expect(leavesNoRoom(['両', '火'], [600, 100, 800, 300])).toBe(true)
  })
  it('keeps the part inside an opening that holds it', () => {
    expect(leavesNoRoom(['両', '林'], [300, 300, 900, 900])).toBe(false)
    expect(leavesNoRoom(['両', '林'], null)).toBe(false)
  })
  it('leaves a small mark and a single-stroke frame where the layout seats them', () => {
    expect(leavesNoRoom(['両', '卜'], [600, 100, 800, 300])).toBe(false)
    expect(leavesNoRoom(['𠃍', '林'], [600, 100, 800, 300])).toBe(false)
  })
})

describe('the same surround inside a stack', () => {
  const region = [0, 0, 1000, 700]
  const nested = (/** @type {any[]} */ children, /** @type {any} */ under = null) => {
    const c = new Composer(/** @type {any} */ ({ manifest: { constants, spelled: [], style: 'sans', stem: [[60, 60], [60, 60]] },
      layout: { ops: ['⿺'] }, places: () => [], rec: () => null, hosts: () => [] }), { fontStyle: 'sans' })
    Object.assign(c, {
      splitFrame: () => null, enclosing: () => outerOf('両'), topFrameInner: () => null, sweptUnder: () => under,
      learnedBoxes: () => [region, [500, 200, 950, 650]], leavesNoRoom: () => true, footlessRow: () => 'row', node: () => [],
    })
    return c.shares('⿺', children, region)
  }
  it('stands beside the component it has no room for', () => {
    expect(nested(['両', '林'])).toBe('row')
  })
  it('keeps a part under which a foot is drawn out, and a described part', () => {
    expect(nested(['両', '林'], { swept: outerOf('両'), held: [500, 200, 950, 650] })).not.toBe('row')
    expect(nested(['両', ['⿰', '木', '木']])).not.toBe('row')
  })
})

describe('the boxes of a surround before it is drawn', () => {
  const sketch = (/** @type {boolean} */ row) => {
    const c = new Composer(/** @type {any} */ ({ manifest: { constants, spelled: [], style: 'sans', stem: [[60, 60], [60, 60]] },
      layout: null, places: () => [], rec: () => null, hosts: () => [] }), { fontStyle: 'sans' })
    Object.assign(c, {
      node: () => [],
      compose(/** @type {string} */ _sequence) { if (row) /** @type {any} */ (this).footlessRow(['両', '林'], box); return [] },
    })
    return c.sketch('⿺両林').map(leaf => leaf.box)
  }
  it('stand side by side where the drawing sets a row', () => {
    const [outer, inner] = sketch(true)
    expect(outer[2]).toBeLessThanOrEqual(inner[0])
  })
  it('stay one inside the other where it does not', () => {
    const [outer, inner] = sketch(false)
    expect(outer[2]).toBeGreaterThanOrEqual(inner[2])
  })
  it('leave what the last drawing gathered as it was', () => {
    const c = new Composer(/** @type {any} */ ({ manifest: { constants, spelled: [], style: 'sans', stem: [[60, 60], [60, 60]] },
      layout: null, places: () => [], rec: () => null, hosts: () => [] }), { fontStyle: 'sans' })
    c.approximate.add('⿾')
    c.missingGlyphs.add('両')
    c.sketch('⿺両林')
    expect([...c.approximate]).toEqual(['⿾'])
    expect([...c.missingGlyphs]).toEqual(['両'])
  })
})

it('balances a short left glyph and clears the facing ink within the same row', () => {
  const l = { ...outerOf('両')[0], branch: [0] }, r = { ...outerOf('林')[0], branch: [1] }
  l.target = [50, 200, 500, 620]
  r.target = [500, 0, 950, 800]
  const c = { columns: [], node: () => [l, r], ink: () => 8000, C: constants }
  Composer.prototype.footlessRow.call(c, ['両', '林'], box)
  expect(l.target[3] - l.target[1]).toBeCloseTo(0.84 * 800)
  expect(l.target[2]).toBeLessThan(r.target[0])
  expect([l.target[0], r.target[2]]).toEqual([50, 950])
  r.branch = [0]
  l.target = [50, 200, 500, 620]
  Composer.prototype.footlessRow.call(c, ['両', '林'], box)
  expect(l.target).toEqual([50, 200, 500, 620])
})
