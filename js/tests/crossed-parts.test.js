import { expect, test } from 'bun:test'
import { Composer, LookupError } from '../src/compose.js'
import { placed } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

const box = (x0, y0, x1, y1) => { const at = [x0, y0, x1, y0, x1, y1, x0, y1]; return { ops: ['M', 'L', 'L', 'L'].map(op => [op, 1, false]), light: Float64Array.from(at), heavy: Float64Array.from(at), width: [80, 80] } }
const GLYPHS = {
  一: [box(50, 340, 950, 420)],
  丨: [box(460, -80, 540, 820)],
  丿: [box(100, -80, 600, 820)],
  '㇏': [box(100, -80, 900, 500)],
  丷: [box(200, 500, 300, 700), box(700, 500, 800, 700)],
  冂: [box(100, 740, 900, 820), box(100, -80, 180, 820), box(820, -80, 900, 820)],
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

test('the stem of 爾 reaches the bar over it, and the head of 舟 stands on its frame', () => {
  const [bar, , stem] = crossed(['⿱', '一', ['⿻', '⺌', ['⿵', '冂', '㸚']]])
  expect(stem.target[3]).toBeGreaterThan(bar.target[1])
  const [head, frame] = crossed(['⿱', '丿', ['⿻', ['⿵', '冂', '丿'], '一']])
  expect(head.target[1]).toBeLessThan(frame.target[3])
  expect(head.target[3]).toBeGreaterThan(frame.target[3])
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
  expect(day.target[2] - day.target[0]).toBeCloseTo(700)
  expect(sweep.target[3]).toBeGreaterThan(lid.target[1])
})

test('the part in 乃 leaves room at the knee and hook in every face', () => {
  for (const fontStyle of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const [, inside] = crossed(['⿵', '乃', '又'], { fontStyle })
    expect(inside.target[1]).toBeGreaterThan(100)
    expect(inside.target[3]).toBeLessThan(560)
  }
})
