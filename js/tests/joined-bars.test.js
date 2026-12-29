import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { placed } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

const ring = points => ({ ops: points.map((_, i) => [i ? 'L' : 'M', 1, false]), light: Float64Array.from(points.flat()), heavy: Float64Array.from(points.flat()), width: [80, 80] })
const box = (x0, y0, x1, y1) => ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const hole = (x0, y0, x1, y1) => ring([[x0, y0], [x0, y1], [x1, y1], [x1, y0]])
const GLYPHS = {
  一: [box(50, 340, 950, 420)],
  二: [box(150, 600, 850, 680), box(50, 60, 950, 140)],
  三: [box(150, 700, 850, 780), box(200, 360, 800, 440), box(50, 0, 950, 80)],
  冂: [ring([[100, -80], [180, -80], [180, 740], [820, 740], [820, -80], [900, -80], [900, 820], [100, 820]])],
  𠃌: [ring([[100, 740], [820, 740], [820, -80], [900, -80], [900, 820], [100, 820]])],
  且: [ring([[50, -80], [950, -80], [950, 0], [800, 0], [800, 820], [200, 820], [200, 0], [50, 0]]), hole(280, 520, 720, 740), hole(280, 260, 720, 440), hole(280, 0, 720, 180)],
  艹: [box(50, 340, 950, 420), box(250, 100, 330, 700), box(670, 100, 750, 700)],
}
class Fixture extends Composer {
  node(ch, region) {
    const glyph = this.glyph(ch)
    return [placed(glyph, glyph.box, region.slice(), 1, `glyph ${ch}`)]
  }

  glyph(ch) {
    const contours = GLYPHS[ch]
    if (!contours) return null
    const xs = contours.flatMap(c => [...c.light].filter((_, i) => i % 2 === 0)), ys = contours.flatMap(c => [...c.light].filter((_, i) => i % 2))
    return { contours, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
  }
}
const composer = (options = {}) => new Fixture({ manifest: { constants, spelled: [], components: {} }, layout: null, rec: () => null, hosts: () => [], places: () => [], pending: () => false, missing: new Set() }, options)
const REGION = [0, 0, 1000, 1000]
const bars = (op, outer, inner, options) => composer(options).joinedBars(op, [outer, inner], REGION)
const across = part => part.part.contours.map(c => { const xs = [...c.light].filter((_, i) => i % 2 === 0); return [Math.min(...xs), Math.max(...xs)] })

test('三 in 冂 starts and ends inside the legs, evenly spaced', () => {
  const [frame, crossing] = bars('⿵', '冂', '三'), [x0, , x1] = frame.target
  expect(crossing.part.contours).toHaveLength(3)
  for (const [from, to] of across(crossing)) {
    expect(from).toBeGreaterThan(x0)
    expect(from).toBeLessThan(x0 + 0.1 * (x1 - x0))
    expect(to).toBeLessThan(x1)
    expect(to).toBeGreaterThan(x1 - 0.1 * (x1 - x0))
  }
  const [a, b, c] = crossing.part.contours.map(k => k.light[1])
  expect(a - b).toBeCloseTo(b - c, 6)
})

test('二 in 冂 is 冃 and is left alone; so is a frame that is excluded', () => {
  expect(bars('⿵', '冂', '二')).toBeNull()
  expect(bars('⿵', '冂', '三', { exclude: ['冂'] })).toBeNull()
})

test('二 in 𠃌 starts at the open side and ends in the leg', () => {
  const [frame, crossing] = bars('⿹', '𠃌', '二')
  for (const [from] of across(crossing)) expect(from).toBeCloseTo(frame.target[0], 6)
})

test('𠀃 is 且 with its rooms opened into one', () => {
  const [stand] = composer().standFrame(REGION)
  expect(stand.part.contours).toHaveLength(2)
  expect([...stand.part.contours[1].light].sort((a, b) => a - b)).toEqual([0, 0, 280, 280, 720, 720, 740, 740])
  expect(composer({ exclude: ['且'] }).standFrame(REGION)).toBeNull()
})

test('the bar of 艹 rises and leaves its stems room for two bars', () => {
  const [grass, crossing] = bars('⿵', '艹', '二')
  const top = Math.max(...grass.part.contours[0].light.filter((_, i) => i % 2))
  expect(top).toBeGreaterThan(0.75 * grass.part.box[3])
  expect(crossing.part.contours).toHaveLength(2)
})

test('the white between bars is wider than a bar, and a frame too narrow for bars keeps the plain layout', () => {
  const low = composer().joinedBars('⿵', ['冂', '三'], [0, 0, 1000, 350]).at(-1)
  const rows = low.part.contours.map(c => { const ys = [...c.light].filter((_, i) => i % 2); return [Math.min(...ys), Math.max(...ys)] }).sort((a, b) => a[0] - b[0])
  for (let k = 1; k < rows.length; k++) expect(rows[k][0] - rows[k - 1][1]).toBeGreaterThan(rows[k][1] - rows[k][0])
  expect(composer().joinedBars('⿵', ['冂', '三'], [0, 0, 50, 500])).toBeNull()
})

test('冂 gives up its hook only for 三 with a 一 right under it', () => {
  const stand = (op, children) => {
    const drawing = composer(), node = [op, ...children]
    // Only the choice of the frame is asked for, so the stack is recorded instead of drawn.
    let asked = null
    drawing.node = drawn => { asked = JSON.stringify(drawn); return [] }
    drawing.barredStand(node, children, REGION, true)
    return asked
  }
  const barred = ['⿵', '冂', '三']
  expect(stand('⿱', [barred, '一'])).toContain('𠀃')
  expect(stand('⿳', [barred, '一', '八'])).toContain('𠀃')
  // 同, 冏, 冃 on a 一, 三 in 冂 over another part, and 三 in 冂 under the 一.
  expect(stand('⿵', ['冂', ['⿱', '一', '口']])).toBeNull()
  expect(stand('⿵', ['冂', ['⿱', '儿', '口']])).toBeNull()
  expect(stand('⿱', [['⿵', '冂', '二'], '一'])).toBeNull()
  expect(stand('⿱', [barred, '八'])).toBeNull()
  expect(stand('⿱', ['一', barred])).toBeNull()
  // A second frame of the same kind beside it, and a face with neither 𠀃 nor 且.
  expect(stand('⿳', [['⿴', '𠀃', '三'], barred, '一'])).toBeNull()
  const bare = composer({ exclude: ['且'] })
  expect(bare.barredStand(['⿱', barred, '一'], [barred, '一'], REGION, true)).toBeNull()
})

test('the legs of 艹 with 二 stand on the bar of a 匸 right under them, and on nothing else', () => {
  const c = composer(), lay = foot => c.grassOnBar(['⿱', ['⿵', '艹', '二'], foot], [['⿵', '艹', '二'], foot], REGION)
  c.apart = (node, region) => c.node('冂', region)
  const parts = lay(['⿷', '匸', '儿']), head = parts[0].target, foot = parts.at(-1).target
  expect(head[1]).toBeLessThan(foot[3])
  expect(head[1]).toBeGreaterThan(foot[3] - 200)
  expect(foot[0]).toBeLessThan(head[0])
  expect(lay('儿')).toBeNull()
  expect(lay(['⿱', '一', '儿'])).toBeNull()
})

test('月 under 𠂇 begins as low as in 有, beside the sweep, and keeps its foot', () => {
  const c = composer(), whole = [0, 0, 1000, 1000]
  const frame = [placed({ box: whole, contours: [box(300, 0, 360, 1000), box(0, 800, 1000, 860)] }, whole, whole.slice(), 1, 'glyph 𠂇')]
  const moon = placed({ box: [0, 0, 600, 700], contours: [box(150, 0, 210, 700), box(540, 0, 600, 700), box(0, 0, 150, 60)] }, [0, 0, 600, 700], [400, 50, 1000, 750], 1, 'glyph 月')
  c.seatMoon(frame, moon, 60)
  expect(moon.target[3]).toBeCloseTo(600)
  expect(moon.target[2]).toBeCloseTo(880)
  expect(moon.target[1]).toBe(50)
  expect(moon.target[0] + 0.25 * (moon.target[2] - moon.target[0])).toBeGreaterThan(360)
})
