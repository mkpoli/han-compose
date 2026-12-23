import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { hasCustomComponent } from '../src/custom-forms.js'
import { gaoForms, resolveGaoForm } from '../src/gao-forms.js'
import { gaoStem } from '../src/gao-part.js'
import { commands, fill, makePart, rings } from '../src/geometry.js'
import { onlyBundled } from '../src/local.js'
import { constants } from './fixtures/small-export.js'

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const bar = (x0, y0, x1, y1) => [
  [x0, y1],
  [x1, y1],
  [x1, y0],
  [x0, y0]
]
const reversed = (shape) => [...shape].reverse()
/** Noto Sans CJK JP's 告 squared off: its bars, stem and 口, each as [light, heavy]. */
const strokes = [
  [bar(61, 399, 942, 469), bar(50, 370, 953, 498)],
  [bar(222, 627, 868, 696), bar(210, 600, 880, 724)],
  [bar(483, 428, 561, 840), bar(450, 428, 594, 850)],
  [bar(226, -32, 786, 38), bar(226, -50, 786, 78)],
  [
    [
      [185, 299],
      [826, 299],
      [826, -89],
      [746, -89],
      [746, 230],
      [264, 230],
      [264, -89],
      [185, -89]
    ],
    [
      [170, 314],
      [841, 314],
      [841, -89],
      [700, -89],
      [700, 185],
      [310, 185],
      [310, -89],
      [170, -89]
    ]
  ]
]
const partWith = (list, turn = (shape) => shape) =>
  makePart(
    list.map(([light, heavy]) => ({
      ops: commands('M' + 'L'.repeat(light.length - 1)),
      light: Float64Array.from(turn(light).flat()),
      heavy: Float64Array.from(turn(heavy).flat()),
      width: null
    }))
  )
const plain = partWith(strokes)
/** Whether the ink of `master` covers each height on the stem's centre line. */
const inked = (part, master, heights) =>
  heights.map((y) =>
    fill(
      rings(
        part.contours,
        part.contours.map((c) => c[master])
      ),
      4,
      [520, y - 2, 524, y + 2]
    ).every(Boolean)
  )

it('names three stems of 告 and keeps them out of the custom component file', () => {
  expect(gaoForms.map((form) => form.id)).toEqual(['plain', 'gap', 'joined'])
  for (const form of gaoForms) {
    expect(resolveGaoForm(form.text)).toBe(form)
    expect(hasCustomComponent(form.text)).toBe(false)
    expect(onlyBundled(form.text)).toBe(false)
  }
  expect(resolveGaoForm('告')).toBeUndefined()
  expect(resolveGaoForm(['⿰', '木', '告'])).toBeUndefined()
})

it('ends the stem on the bar, above 口, or on 口, in both masters and either direction', () => {
  for (const turn of [(shape) => shape, reversed]) {
    const part = partWith(strokes, turn)
    for (const style of FACES) {
      expect(gaoStem(part, 'plain', style)).toBe(part)
      const gap = gaoStem(part, 'gap', style),
        joined = gaoStem(part, 'joined', style)
      for (const master of ['light', 'heavy']) {
        const under = master === 'light' ? 395 : 366,
          over = master === 'light' ? 303 : 318
        // The bar stays whole where the extension crosses it.
        expect(inked(part, master, [430, under, over])).toEqual([true, false, false])
        expect(inked(gap, master, [430, under, over])).toEqual([true, true, false])
        expect(inked(joined, master, [430, under, over, 290])).toEqual([true, true, true, true])
        expect(inked(joined, master, [150])).toEqual([false])
      }
      expect(gap.box).toEqual(part.box)
    }
  }
})

it('takes no form from a cut whose stem already passes the bar', () => {
  const pierced = strokes.map((stroke, i) =>
    i === 2 ? [bar(483, 330, 561, 840), bar(450, 335, 594, 850)] : stroke
  )
  for (const { id } of gaoForms) expect(gaoStem(partWith(pierced), id, 'sans')).toBeNull()
  expect(gaoStem(partWith(strokes.slice(0, 3)), 'gap', 'sans')).toBeNull()
})

it('draws each form from the 告 of the face, and none where 告 is left out', () => {
  const G = { b: plain.box, p: [], v: 1, _part: plain }
  const data = {
    manifest: { constants },
    rec: (ch) => (ch === '告' ? { G, ink: 70, o: 5 } : null),
    hosts: () => [],
    places: () => []
  }
  const paths = gaoForms.map(({ text }) => {
    const [drawn, ...others] = new Composer(data, { fontStyle: 'sans' }).compose(text)
    expect(others).toEqual([])
    return drawn.part.contours.length
  })
  expect(paths).toEqual([5, 6, 6])
  expect(new Composer(data, { fontStyle: 'sans', exclude: ['告'] }).rec('&VR-544A-02;')).toBeNull()
})
