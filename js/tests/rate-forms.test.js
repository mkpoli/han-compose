import { expect, test } from 'bun:test'
import { rateFormsFor, rateHosts } from '../src/rate-forms.js'
import { rateDrawing } from '../src/rate-drawing.js'
import { Composer } from '../src/compose.js'
import { commands, pathRings, pointsBox, svgPath, union } from '../src/geometry.js'
import regular from '../data/rate-forms/regular.json' with { type: 'json' }
import woodblock from '../data/rate-forms/woodblock.json' with { type: 'json' }
import pen from '../data/rate-forms/pen-writing.json' with { type: 'json' }
import sans from '../data/rate-forms/sans.json' with { type: 'json' }
import serif from '../data/rate-forms/serif.json' with { type: 'json' }
import fangsong from '../data/rate-forms/fangsong.json' with { type: 'json' }
import { onlyBundled } from '../src/local.js'
import { constants, records } from './fixtures/small-export.js'

const store = {manifest:{constants, spelled:[]}, rec:key=>records[key], hosts:()=>[], places:()=>[], layout:null}
test('all 37 hosts round-trip through four selectable IDS forms and each face draws them', () => {
  expect(rateHosts.length).toBe(37)
  for (const host of rateHosts) {
    const forms = rateFormsFor(host)
    for (const form of forms) expect(rateFormsFor(form.text)).toBe(forms)
    for (const style of ['regular','sans','serif','fangsong','pen-writing','woodblock']) {
      const composer = new Composer(store,{fontStyle:style,separate:true})
      const paths = forms.map(({text}) => {
        expect(onlyBundled(text,true,false,style)).toBe(true)
        const d = svgPath(composer.compose(text))
        expect(d).toBe(rateDrawing(text,style))
        return d
      })
      expect(new Set(paths).size).toBe(4)
    }
  }
  expect(rateFormsFor('木')).toEqual([])
  expect(rateFormsFor('蟀󠄀')).toBe(rateFormsFor('蟀'))
})
test('one nested choice leaves its sibling independently selectable', () => {
  const c = new Composer(store,{fontStyle:'serif'})
  const [first,second] = rateFormsFor('𳅀')
  const a = svgPath(c.compose('⿰'+first.text+second.text))
  const b = svgPath(c.compose('⿰'+second.text+second.text))
  expect(a).not.toEqual(b)
})

test('every spelling owns one editable subtree and leaves its sibling in place', async () => {
  const { compose, sketch } = await import('../src/loader.js')
  const { sourceFor } = await import('../src/source.js')
  const { groupParts } = await import('../src/group-parts.js')
  for (const host of ['率', '蟀', '𳅀']) {
    const forms = rateFormsFor(host)
    for (const operator of ['⿰', '⿱']) {
      const boxes = []
      for (const form of forms) {
        const text = operator + form.text + forms[0].text
        const source = sourceFor(text)
        const { parts } = await compose(source, text, { separate: true })
        const leaves = await sketch(source, text)
        expect(groupParts(parts, leaves)?.map(group => group.parts)).toEqual([[0], [1]])
        boxes.push(parts[1].box)
      }
      expect(boxes).toEqual(Array(4).fill(boxes[0]))
    }
  }
})

test('each bundled rate-form contour consumes all of its control points', () => {
  for (const data of [regular, woodblock, pen, sans, serif, fangsong]) {
    for (const [ops, coordinates] of data.contours) {
      const points = commands(ops).reduce((sum, [, count]) => sum + count, 0)
      expect(coordinates.split(' ').length).toBe(2 * points)
    }
  }
})

test('woodblock native hosts carry the face vertical lift and stay within the em bottom', () => {
  for (const form of rateFormsFor('𳅀')) {
    const [, yMin, , yMax] = union(pathRings(rateDrawing(form.text, 'woodblock'), 8).map(pointsBox))
    expect(yMin).toBeGreaterThanOrEqual(-120.5)
    expect(yMax).toBeLessThanOrEqual(885)
  }
})

test('𳅀 left 率 matches 遺 vertical height across all six faces without 1.6x stretch crushing', () => {
  for (const [style, data] of [['sans', sans], ['serif', serif], ['woodblock', woodblock], ['fangsong', fangsong], ['regular', regular], ['pen-writing', pen]]) {
    for (const cell of data.forms['𳅀']) {
      let leftMin = Infinity, leftMax = -Infinity, rightMin = Infinity, rightMax = -Infinity
      for (const idx of cell) {
        const vals = data.contours[idx][1].split(' ').map(Number)
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
        for (let i = 0; i < vals.length; i += 2) {
          x0 = Math.min(x0, vals[i]); x1 = Math.max(x1, vals[i])
          y0 = Math.min(y0, vals[i + 1]); y1 = Math.max(y1, vals[i + 1])
        }
        if ((x0 + x1) / 2 < 420) { leftMin = Math.min(leftMin, y0); leftMax = Math.max(leftMax, y1) }
        else { rightMin = Math.min(rightMin, y0); rightMax = Math.max(rightMax, y1) }
      }
      expect((leftMax - leftMin) / (rightMax - rightMin), style).toBeGreaterThan(0.92)
    }
  }
})

/** Contour `index` of the woodblock drawings as points along its outline. */
const outline = index => {
  const [ops, coords] = woodblock.contours[index]
  const values = coords.split(' ').map(Number)
  const points = []
  let at = 0, last
  for (const [, count] of commands(ops)) {
    const hull = Array.from({ length: count }, (_, k) => [values[at + 2 * k], values[at + 2 * k + 1]])
    at += 2 * count
    if (!last) points.push(hull[0])
    else for (let step = 1; step <= 24; step++) {
      let curve = [last, ...hull]
      const t = step / 24
      while (curve.length > 1) curve = curve.slice(1).map((q, k) => curve[k].map((v, axis) => v + (q[axis] - v) * t))
      points.push(curve[0])
    }
    last = hull.at(-1)
  }
  return points
}
const apart = (a, b) => Math.min(...a.flatMap(p => b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))))

test('woodblock doubled dots stand as far from 幺 on the right as on the left', () => {
  for (const [host, forms] of Object.entries(woodblock.forms)) {
    // 𫧦 draws its dots between other strokes, and its folded 幺 in one outline with 十.
    const [yao, left, right] = host === '𫧦'
      ? [504, [501, 499], [503, 502]]
      : [forms[1].at(-5), forms[1].slice(-4, -2), forms[1].slice(-2)]
    const middle = outline(yao)
    const gap = dots => dots.reduce((sum, dot) => sum + apart(outline(dot), middle), 0) / dots.length
    expect(Math.abs(gap(right) - gap(left)), host).toBeLessThan(4)
    for (const dot of right) expect(apart(outline(dot), middle), host).toBeGreaterThan(15)
  }
})

test('every woodblock 率 contour stays within the em across', () => {
  for (const [host, forms] of Object.entries(woodblock.forms))
    for (const index of new Set(forms.flat()))
      for (const [x] of outline(index)) {
        expect(x, host).toBeGreaterThan(-30)
        expect(x, host).toBeLessThan(1030)
      }
})
