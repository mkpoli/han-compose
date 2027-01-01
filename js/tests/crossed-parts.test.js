import { expect, test } from 'bun:test'
import { Composer, LookupError } from '../src/compose.js'
import { partOf, placed } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }
// TW-Kai 四 and Nôm Na Tống 乀 from export bb67056.
import forms from './fixtures/crossed-forms.json' with { type: 'json' }

const box = (x0, y0, x1, y1) => { const at = [x0, y0, x1, y0, x1, y1, x0, y1]; return { ops: ['M', 'L', 'L', 'L'].map(op => [op, 1, false]), light: Float64Array.from(at), heavy: Float64Array.from(at), width: [80, 80] } }
const GLYPHS = {
  一: [box(50, 340, 950, 420)],
  丨: [box(460, -80, 540, 820)],
  丿: [box(100, -80, 600, 820)],
  '㇏': [box(100, -80, 900, 500)],
  丷: [box(200, 500, 300, 700), box(700, 500, 800, 700)],
  冂: [box(100, 740, 900, 820), box(100, -80, 180, 820), box(820, -80, 900, 820)],
  舟: [
    box(240, 650, 780, 720), // top bar
    box(50, 330, 950, 400),  // crossing bar
    box(40, -80, 280, 720),  // left curved wall
    box(580, -80, 820, 720), // right hook wall
    box(410, 690, 550, 840), // head tick
    box(420, 430, 560, 600), // upper inner dot (dropped)
    box(450, 50, 540, 290),  // lower inner dot (dropped)
  ],
  乃: [box(50, -80, 950, 820)],
}
class Fixture extends Composer {
  node(node, region) {
    return [placed(this.glyph(node) ?? { contours: [box(0, 0, 1000, 1000)], box: [0, 0, 1000, 1000] }, [0, 0, 1000, 1000], region.slice(), 1, `node ${JSON.stringify(node)}`)]
  }

  room(op, outer, region) { return [region[0] + 100, region[1], region[2] - 100, region[3] - 100] }

  strokeWidth() { return 80 }

  glyph(ch) {
    const contours = GLYPHS[ch]
    if (!contours) return null
    const xs = contours.flatMap(c => [...c.light].filter((_, i) => i % 2 === 0)), ys = contours.flatMap(c => [...c.light].filter((_, i) => i % 2))
    return { contours, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
  }
}
const composer = (options = {}) => new Fixture({ manifest: { constants, spelled: [], components: {} }, layout: null, rec: () => null, hosts: () => [], places: () => [], pending: () => false, missing: new Set() }, options)
const crossed = (node, options) => composer(options).crossedParts(node, node.slice(1), [0, 0, 1000, 1000])

test('a bar through a frame that holds 丿 runs past both legs', () => {
  const parts = crossed(['⿻', ['⿵', '冂', '丿'], '一']), frame = parts[0].target, bar = parts.at(-1).target
  expect(bar[0]).toBeLessThan(frame[0])
  expect(bar[2]).toBeGreaterThan(frame[2])
})

test('⺌ on 冂 puts the crosses of 㸚 on both sides of its stem', () => {
  const [, stem, , ...crosses] = crossed(['⿻', '⺌', ['⿵', '冂', '㸚']])
  expect(crosses).toHaveLength(4)
  expect(crosses.filter(p => p.target[2] < stem.target[0])).toHaveLength(2)
  expect(crosses.filter(p => p.target[0] > stem.target[2])).toHaveLength(2)
})

test('other parts keep the ordinary layouts', () => {
  for (const node of [['⿻', '⺌', ['⿵', '冂', '口']], ['⿻', '丆', '日'], ['⿺', '辶', '目'], ['⿵', '冂', '三']]) expect(crossed(node)).toBeNull()
  expect(crossed(['⿵', '乃', '多'], { exclude: ['乃'] })).toBeNull()
  expect(crossed(['⿺', '丄', '目'], { exclude: ['一'] })).toBeNull()
})

test('the stem of 爾 reaches the bar over it, and 舟 uses the native 舟 outline with inner dots dropped', () => {
  const [bar, , stem] = crossed(['⿱', '一', ['⿻', '⺌', ['⿵', '冂', '㸚']]])
  expect(stem.target[3]).toBeGreaterThan(bar.target[1])
  const [frame, inner] = crossed(['⿱', '丿', ['⿻', ['⿵', '冂', '丿'], '一']])
  expect(frame.origin).toBe('glyph 舟')
  expect(frame.part.contours).toHaveLength(5)
  expect(inner.origin).toBe('node "丿"')
  expect(inner.target[1]).toBeGreaterThan(frame.target[1])
  expect(inner.target[3]).toBeLessThan(frame.target[3])
})

test('a tiny cell keeps the ordinary layout', () => {
  expect(composer().crossedParts(['⿺', '丄', '目'], ['丄', '目'], [0, 0, 60, 60])).toBeNull()
})

test('a face without a stroke the layout needs keeps the ordinary layout', () => {
  const lacking = composer()
  lacking.node = () => { throw new LookupError('no 𠃊') }
  expect(lacking.crossedParts(['⿺', '丄', '木'], ['丄', '木'], [0, 0, 1000, 1000])).toBeNull()
})

test('an abandoned layout leaves no record, and a kept one none of its trial frame', () => {
  const c = composer(), node = c.node.bind(c), stale = { origin: 'trial' }
  c.node = (child, region) => { const parts = node(child, region); c.sweeps.push([[stale], parts]); return parts }
  c.crossedParts(['⿺', '丄', '目'], ['丄', '目'], [0, 0, 1000, 1000])
  expect(c.sweeps).toEqual([])
  c.node = () => { c.sweeps.push([[stale], [stale]]); throw new LookupError('no stroke') }
  expect(c.crossedParts(['⿺', '丄', '目'], ['丄', '目'], [0, 0, 1000, 1000])).toBeNull()
  expect(c.sweeps).toEqual([])
})

test('the counter of 更 fills its seat below the full crown', () => {
  const [lid, sweep, day, foot] = crossed(['⿻', '丆', ['⿱', '日', '乀']])
  expect(foot.origin).toBe('glyph ㇏')
  expect(day.target[3]).toBeLessThan(lid.target[1])
  expect(day.target[1]).toBeGreaterThan(foot.target[3])
  expect(day.target[2] - day.target[0]).toBeCloseTo(730)
  expect(sweep.target[3]).toBeGreaterThan(lid.target[1])
})

test('the part in 乃 leaves room at the knee and hook in every face', () => {
  for (const fontStyle of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const [, inside] = crossed(['⿵', '乃', '又'], { fontStyle })
    expect(inside.target[1]).toBeGreaterThan(100)
    expect(inside.target[3]).toBeLessThan(560)
  }
})

test('舟 keeps outer frame contours and counter holes while dropping only inner dots', () => {
  const [frame, inner] = crossed(['⿱', '丿', ['⿻', ['⿵', '冂', '丿'], '一']])
  expect(frame.part.contours).toHaveLength(5)
  expect(frame.sharedFrame).toBeUndefined()
  // Inner cavity is centered horizontally between the inner walls [280, 580] -> mid 430 mapped from [40, 950] to [0, 1000].
  const expectedMid = (430 - 40) / (950 - 40) * 1000
  expect((inner.target[0] + inner.target[2]) / 2).toBeCloseTo(expectedMid, 1)
  expect(crossed(['⿱', '丿', ['⿻', ['⿵', '冂', '丿'], '一']], { exclude: ['舟'] })).toBeNull()
})

test('舟 excises a fused lower inner-dot peninsula from a counter-hole hull', () => {
  const poly = pts => {
    const flat = Float64Array.from(pts.flat())
    return { ops: pts.map((_, i) => [i === 0 ? 'M' : 'L', 1, false]), light: flat, heavy: Float64Array.from(flat), width: [80, 80] }
  }
  const c = composer({ fontStyle: 'pen-writing' }), glyph = c.glyph.bind(c)
  const hull = poly([
    [674, 343], [750, -88], [950, 343], [950, 816], [42, 816], [42, -88], [341, 327],
    [466, 333], [475, 90], [520, 90], [521, 318], [499, 335],
  ])
  const hole = poly([[343, 621], [676, 621], [676, 372], [343, 372]])
  const upperDot = poly([[413, 414], [599, 414], [599, 565], [413, 565]])
  c.glyph = ch => ch === '舟' ? { contours: [hull, hole, upperDot], box: [42, -88, 950, 816] } : glyph(ch)
  const [frame, inner] = c.crossedParts(['⿱', '丿', ['⿻', ['⿵', '冂', '丿'], '一']], ['丿', ['⿻', ['⿵', '冂', '丿'], '一']], [0, 0, 1000, 1000])
  expect(frame.part.contours).toHaveLength(2)
  expect(frame.part.contours[0].ops).toHaveLength(7)
  const expectedMid = ((343 + 676) / 2 - 42) / (950 - 42) * 1000
  expect((inner.target[0] + inner.target[2]) / 2).toBeCloseTo(expectedMid, 1)
})

test('the Woodblock stroke keeps its tip and loses only the left entry tick', () => {
  const c = composer({ fontStyle: 'woodblock' }), glyph = c.glyph.bind(c), stroke = partOf(forms.乀)
  c.glyph = ch => ch === '㇏' ? stroke : glyph(ch)
  const node = ['⿻', '丆', ['⿱', '日', '乀']]
  const fall = c.crossedParts(node, node.slice(1), c.face).at(-1).part
  expect(fall.box[0]).toBeGreaterThan(stroke.box[0] + 200)
  expect(fall.box[1]).toBe(stroke.box[1])
  expect(fall.box[2]).toBe(stroke.box[2])
  expect(stroke.contours[0].ops).toHaveLength(15)
})

test('the rising floor of Regular 四 stays below the inner seat', () => {
  const c = composer({ fontStyle: 'regular' }), glyph = c.glyph.bind(c), frame = partOf(forms.四)
  c.glyph = ch => ch === '四' ? frame : glyph(ch)
  const [outer, inner] = c.crossedParts(['⿴', '四', '土'], ['四', '土'], frame.box)
  const [l, b, r, t] = frame.box
  const original = frame.contours[1].light
  const high = b + 0.26 * (t - b)
  let checked = 0
  for (let j = 1; j < original.length; j += 2) {
    if (original[j] >= high || original[j - 1] < (l + r) / 2) continue
    expect(outer.part.contours[1].light[j]).toBe(original[j])
    checked++
  }
  expect(checked).toBeGreaterThan(3)
  expect(inner.target[1]).toBeGreaterThan(high)
})

test('the narrow 爾 column keeps four equal crosses and respects an explicit contact', () => {
  const c = composer(), node = ['⿻', '⺌', ['⿵', '冂', '㸚']]
  const parts = c.crossedParts(node, node.slice(1), [0, 0, 600, 900])
  const sizes = parts.slice(3).map(({ target: [x, y, r, t] }) => [Math.round(r - x), Math.round(t - y)])
  expect(sizes).toEqual(Array(4).fill(sizes[0]))
  expect(crossed(Object.assign(node, { ga: 'c0' }))).toBeNull()
})
