import { expect, test } from 'bun:test'
import { componentParts, onlyTianForms, tianCut, tianPair } from '../src/component-forms.js'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import seats from '../src/enclosure-seats.json' with { type: 'json' }
import { commands, makePart, mapped, raster, svgPath } from '../src/geometry.js'
import { compose, sketch } from '../src/loader.js'
import { onlyBundled } from '../src/local.js'
import { sourceFor } from '../src/source.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { tianFamily } from '../src/variants.js'

const longer = '天\u{E0100}', shorter = '天'
const lengths = [shorter, longer]
const pairs = ['⿰', '⿱'].flatMap(op => lengths.flatMap(a => lengths.map(b => [op, a, b])))

test('selects each 天 independently and reopens its exact spelling', () => {
  const registry = createVariationRegistry([tianFamily])
  for (const [op, first, second] of pairs) {
    const choose = text => text === longer ? 'longer' : 'shorter'
    const start = registry.select(op + '天天', [0], tianFamily.id, choose(first))
    const pair = registry.select(start, [1], tianFamily.id, choose(second))
    expect(pair).toBe(op + first + second)
    expect(registry.at(pair, [0])[0].forms[0].text).toBe(first)
    expect(registry.at(pair, [1])[0].forms[0].text).toBe(second)
    expect(registry.select(pair, [1], tianFamily.id, choose(first))).toBe(op + first + first)
  }
  expect(registry.at('&GW-u5929-g;', [])[0].forms[0].id).toBe('shorter')
  expect(registry.familiesFor('天\u{E0101}')).toEqual([])
})

test('only the longer TW-Kai form borrows its first stroke from 不', () => {
  const withoutBu = text => componentParts(text, undefined, 'regular', true, new Set(['不']))
  expect(withoutBu(longer)).toBeNull()
  expect(withoutBu(shorter)).toHaveLength(1)
})

test('only a horizontal pair borrows the short stroke of 規', () => {
  const without = (op, pair, donor) => tianPair(op, pair, [0, -120, 1000, 880], 'regular', new Set([donor]))
  for (const [op, a, b] of pairs) {
    expect(without(op, [a, b], '規') === null).toBe(op === '⿰')
    expect(without(op, [a, b], '不') === null).toBe(a === longer || b === longer)
  }
})

// In all six faces the first stroke ends above row 180 and the second below it.
function edges(mask, start, end) {
  let left = 500, right = 0
  for (let i = start * 500; i < end * 500; i++) {
    if (!mask[i]) continue
    left = Math.min(left, i % 500)
    right = Math.max(right, i % 500)
  }
  return { left, right }
}

function span(mask, start, end) {
  const { left, right } = edges(mask, start, end)
  return right - left
}

for (const fontStyle of ['sans', 'serif', 'woodblock', 'regular', 'fangsong', 'pen-writing']) {
  test(`only the first horizontal changes length in ${fontStyle}`, () => {
    const [long, short] = [longer, shorter].map(text => componentParts(text, undefined, fontStyle))
    expect(long[0].target).toEqual(short[0].target)
    const a = raster(long, 500), b = raster(short, 500)
    const second = span(a, 190, 320)
    expect(span(a, 0, 180)).toBeGreaterThan(second)
    expect(span(b, 0, 180)).toBeLessThan(second)
    expect(a.subarray(180 * 500)).toEqual(b.subarray(180 * 500))
    expect(componentParts('&GW-u5929-g;', undefined, fontStyle)[0].part).toBe(short[0].part)
    expect(componentParts('天\u{E0101}', undefined, fontStyle)).toBeNull()
  })

  test(`the inner sweep yields independently of stroke length in ${fontStyle}`, async () => {
    const opts = { fontStyle, separate: true }
    const draw = text => compose(sourceFor(text, opts), text, opts)
    const region = [0, -120, 1000, 880]
    for (const first of [shorter, longer]) for (const second of [shorter, longer]) {
      const pair = tianPair('⿰', [first, second], region, fontStyle)
      const [left, right] = pair.map(group => raster(group, 500))
      const gap = (start, end) => edges(right, start, end).left - edges(left, start, end).right - 1
      for (const [mask, form] of [[left, first], [right, second]]) {
        expect(span(mask, 0, 105) < span(mask, 146, 253)).toBe(form === shorter)
      }
      // Measure the ink. The two feet share horizontal space at different heights.
      expect(left.some((ink, i) => ink && right[i])).toBe(false)
      expect(gap(0, 105)).toBeGreaterThan(5)
      expect(gap(0, 105)).toBeLessThan(42)
      expect(gap(150, 255)).toBeGreaterThan(8)
      expect(gap(150, 255)).toBeLessThan(22)
      // 𭑈 shares a stem below the second bar before it forks. The short
      // stroke bows out as it descends, unlike a compressed full-length 捺.
      const row = y => left.subarray(500 * y, 500 * (y + 1))
      const runs = y => row(y).filter((ink, x, pixels) => ink && !pixels[x - 1]).length
      expect(runs(275)).toBe(1)
      expect(runs(320)).toBe(2)
      const outside = y => row(y).findLastIndex(Boolean)
      expect(outside(360) - outside(310)).toBeGreaterThan(outside(410) - outside(360))
      expect(gap(280, 500)).toBeLessThan(0)
      expect(edges(left, 450, 500).right).toBeLessThan(130)
      expect(edges(right, 450, 500).left).toBeLessThan(225)
    }
    const base = await draw('⿰天天')
    const stacked = await draw('⿱天天')
    const alias = '&GW-u5929-g;'
    for (const a of [shorter, longer, alias]) {
      for (const b of [shorter, longer, alias]) {
        const side = await draw('⿰' + a + b)
        const vertical = await draw('⿱' + a + b)
        expect(side.parts.map(p => p.box)).toEqual(base.parts.map(p => p.box))
        expect(vertical.parts.map(p => p.box)).toEqual(stacked.parts.map(p => p.box))
        if (a === alias || b === alias) {
          const plain = (a + b).replaceAll(alias, shorter)
          expect(side.d).toBe((await draw('⿰' + plain)).d)
          expect(vertical.d).toBe((await draw('⿱' + plain)).d)
        }
      }
    }
  })

  test(`both 天 spellings draw as single leaves offline in ${fontStyle}`, async () => {
    for (const [op, first, second] of pairs) for (const separate of [false, true]) {
      const pair = op + first + second
      const options = { fontStyle, separate }
      expect(onlyBundled(pair, separate, false, fontStyle)).toBe(true)
      const source = sourceFor(pair, options)
      const drawing = await compose(source, pair, options)
      expect(drawing.parts).toHaveLength(2)
      expect(drawing.origins[0]).toEndWith(first)
      expect(drawing.origins[1]).toEndWith(second)
      const [a, b] = drawing.parts.map(part => part.box)
      if (op === '⿰') {
        expect(a[0]).toBeLessThan(b[0])
        expect(a[0] + a[2]).toBeGreaterThan(b[0])
      } else {
        const gap = b[1] - (a[1] + a[3])
        expect(gap).toBeGreaterThan(0)
        expect(gap).toBeLessThan(40)
      }
      expect(await sketch(source, pair, options)).toHaveLength(2)
    }
  })
}

// 天 in four bars: two horizontals, a stem and a foot, above or below a plain block.
const rect = ([x0, y0, x1, y1]) => [x0, y0, x1, y0, x1, y1, x0, y1]
const bars = (firstLeft, firstRight) => [[firstLeft, 380, firstRight, 440], [100, 240, 900, 300], [470, 290, 530, 390], [60, -60, 940, 0], [470, -10, 530, 250]]
const cutOf = rects => makePart(rects.map(r => ({ ops: commands('MLLL'), light: rect(r), heavy: rect(r) })))
const firstOf = part => [part.contours[0].light[0], part.contours[0].light[2]]

test('a neighbour’s cut takes the first stroke its spelling asks for and keeps the rest', () => {
  const long = cutOf(bars(60, 940)), short = cutOf(bars(200, 800))
  expect(tianCut(short, shorter, 'sans')).toBe(short)
  expect(tianCut(long, longer, 'sans')).toBe(long)
  for (const [cut, text] of [[long, shorter], [short, longer]]) {
    const set = tianCut(cut, text, 'sans'), [left, right] = firstOf(set)
    expect(right - left < 800).toBe(text === shorter)
    expect(left + right).toBeCloseTo(1000, -1)
    expect(set.box).toEqual(cut.box)
    expect(set.contours.slice(1).map(c => c.light)).toEqual(cut.contours.slice(1).map(c => c.light))
  }
})

test('a point of the first stroke moves alike in both masters', () => {
  const cut = cutOf(bars(60, 940))
  const weight = [-30, 20, 400, 20, 30, 20, -400, 20]
  cut.contours[0].heavy = cut.contours[0].light.map((v, i) => v + weight[i])
  const { light, heavy } = tianCut(cut, shorter, 'sans').contours[0]
  expect(heavy.map((v, i) => Math.round(v - light[i]))).toEqual(weight)
})

test('a cut whose stem stands above the first stroke is no 天', () => {
  expect(tianCut(cutOf([...bars(200, 800), [470, 430, 530, 560]]), shorter, 'sans')).toBeNull()
})

test('only an unpaired 天 is laid out as the face lays out its own', () => {
  for (const text of ['⿱口天', '⿱口' + longer, '⿰氵⿱口&GW-u5929-g;']) expect(onlyTianForms(text)).toBe(true)
  for (const text of ['⿰天天', '⿱天' + longer, '⿱⿰天天口', '⿱口大']) expect(onlyTianForms(text)).toBe(false)
})

function store(first = [120, 880]) {
  const encode = values => Buffer.from(Int16Array.from(values.map(v => Math.round(v * 4))).buffer).toString('base64')
  const glyph = rects => ({ b: cutOf(rects).box, v: 1, p: rects.map(r => ['MLLL', encode(rect(r)), encode(Array(8).fill(0))]) })
  const mouth = [250, 560, 750, 820], drawn = [mouth, ...bars(...first)]
  const usual = { B: [[50, -80, 950, 430], [1, 1, 1, 1], 9] }
  const records = {
    天: { G: glyph(bars(60, 940)), s: '⿱一大', ink: 7000, o: 5, u: usual, f: [1, 2, 3] },
    口: { G: glyph([mouth]), ink: 3000, o: 1 },
    吴: { G: glyph(drawn), s: '⿱口天', ink: 9000, o: 6 },
    '⿱口天': { e: '吴' },
  }
  const host = (k, j, ok) => ({ h: '吴', op: '⿱', i: j, r: j, j, k, b: cutOf(k.map(i => drawn[i])).box, v: 1, d: 0, wh: 1, si: 5000, ok: [ok] })
  const hosts = { '口:T': [host([0], 0, '天')], '天:B': [host([1, 2, 3, 4, 5], 1, '口')] }
  return {
    manifest: { constants, style: 'sans', face: constants.face, stem: constants.stem, rooms: {}, files: { hosts: {} } },
    missing: new Set(), layout: null, rec: key => records[key] ?? null, hosts: (key, place) => hosts[`${key}:${place}`] ?? [],
    places: key => Object.keys(hosts).filter(k => k.startsWith(key + ':')).map(k => k.split(':')[1]),
    identity: key => records[key] ?? null, kin: () => null, usual,
  }
}

test('both spellings keep the layout record the face has for 天', () => {
  const data = store(), composer = new Composer(data, { fontStyle: 'sans' })
  for (const text of [shorter, longer, '&GW-u5929-g;']) {
    expect(composer.rec(text).u).toEqual(data.usual)
    expect(composer.rec(text).G).toBeUndefined()
  }
})

test('a described character keeps its own proportions with either first stroke', () => {
  const draw = (text, exclude) => new Composer(store(), { fontStyle: 'sans', exclude }).compose(text)
  for (const text of [shorter, longer]) {
    const [mouth, tian] = draw('⿱口' + text)
    expect(mouth.target).toEqual([250, 560, 750, 820])
    expect([tian.target[1], tian.target[3]]).toEqual([-60, 440])
    const [left, right] = firstOf(tian.part)
    expect(right - left < 800).toBe(text === shorter)
  }
  const small = new Composer(store(), { fontStyle: 'sans', face: [0, -120, 500, 380] }).compose('⿱口天')
  expect(small[0].target).toEqual(mapped([250, 560, 750, 820], constants.face, [0, -120, 500, 380]))
  expect(svgPath(draw('⿱口天', ['吴']))).not.toBe(svgPath(draw('⿱口天')))
})

test('天 keeps both weight masters where no neighbour has a cut of it', () => {
  const data = store()
  const composer = new Composer(data, { fontStyle: 'sans' })
  for (const text of [shorter, longer]) {
    const [part] = composer.declaredParts(text, [300, 0, 700, 400])
    expect(part.fixed).toBeFalsy()
    expect(part.target).toEqual([300, 0, 700, 400])
    const [left, right] = firstOf(part.part)
    expect(right - left < 800).toBe(text === shorter)
  }
  expect(new Composer(data, { fontStyle: 'sans', exclude: ['天'] }).weightedTian(longer, [0, 0, 1, 1])).toBeNull()
})

test('天 is told apart in a glyph whose cuts the export lacks', () => {
  const one = [60, -60, 170, -60, 470, 240, 530, 240, 830, -60, 940, -60, 570, 240, 900, 240, 900, 300, 530, 300, 530, 380, 940, 380, 940, 440, 60, 440, 60, 380, 470, 380, 470, 300, 100, 300, 100, 240, 430, 240]
  const ring = points => ({ ops: commands('M' + 'L'.repeat(points.length / 2 - 1)), light: points, heavy: points })
  const glyph = makePart([ring(rect([250, 560, 750, 820])), ring(one)])
  const composer = new Composer({ ...store(), layout: { ops: ['⿱'] } }, { fontStyle: 'sans' })
  composer.learnedBoxes = () => [[250, 560, 750, 820], [50, -80, 950, 450]]
  const [mouth, tian] = composer.tianApart(glyph, '⿱', ['口', '天'])
  expect(mouth.box).toEqual([250, 560, 750, 820])
  expect(tian.box).toEqual([60, -60, 940, 440])
  composer.learnedBoxes = () => [[0, 0, 100, 100], [500, 700, 900, 800]]
  expect(composer.tianApart(glyph, '⿱', ['口', '天'])).toBeNull()
})

test('天 inside 門 takes the seat measured on the face’s own characters', () => {
  const frameOf = rects => {
    const part = cutOf(rects)
    return [{ part, source: part.box, target: part.box, weight: [0, 0], native: 0, origin: 'frame' }]
  }
  const region = constants.face, style = 'sans', seat = seats.sans.門
  const posts = [[0, -100, 60, 900], [940, -100, 1000, 900]]
  const seated = (rects, text = shorter, box = [150, 0, 850, 900]) =>
    new Composer(store(), { fontStyle: style }).tianInGate(['門', text], frameOf(rects), box, region)[0]
  const open = seated(posts).target
  const expected = mapped(seat, [0, 0, 1, 1], [0, -100, 1000, 900])
  open.forEach((edge, i) => expect(edge).toBeCloseTo(expected[i], 6))
  expect(seated(posts, shorter, [150, 0, 850, 400]).target[3]).toBe(400)
  for (const text of lengths) {
    const [left, right] = firstOf(seated(posts, text).part)
    expect(right - left < 800).toBe(text === shorter)
  }
  const hooked = seated([...posts, [700, -100, 940, open[1] + 20]]).target
  expect(hooked[1]).toBeGreaterThan(open[1])
  expect(hooked[3]).toBe(open[3])
  const barred = seated([...posts, [60, open[3] - 10, 940, open[3] + 40]]).target
  expect(barred[3]).toBeLessThan(open[3])
  expect(barred[1]).toBe(open[1])
})

test('only 天 in 門, 门 or 鬥 has a seat', () => {
  const seat = (style, op, children) => new Composer(store(), { fontStyle: style }).gateSeat(op, children)
  for (const text of lengths) {
    expect(seat('sans', '⿵', ['門', text])).toEqual(seats.sans.門)
    expect(seat('sans', '⿵', ['鬥', text])).toEqual(seats.sans.門)
    expect(seat('regular', '⿵', ['门', text])).toEqual(seats.fangsong.门)
    expect(seat('pen-writing', '⿵', ['門', text])).toEqual(seats['pen-writing'].門)
    expect(seat('pen-writing', '⿵', ['门', text])).toBeNull()
  }
  for (const [op, children] of [['⿵', ['門', '夫']], ['⿵', ['冂', '天']], ['⿴', ['囗', '天']], ['⿵', ['門', ['⿱', '天', '口']]]]) {
    expect(seat('sans', op, children)).toBeNull()
  }
})

test('天 that its weight has grown onto 門 is cleared again', () => {
  const composer = new Composer(store(), { fontStyle: 'sans' })
  const part = (rects, rest) => {
    const cut = cutOf(rects)
    return { part: cut, source: cut.box, target: cut.box.slice(), weight: [0, 0], native: 0, origin: 'frame', ...rest }
  }
  const gate = {}, frame = part([[0, -100, 60, 900], [700, -100, 940, -50], [100, 430, 400, 600]], { gate })
  const tian = part(bars(120, 880), { gate, gated: true }), other = part([[0, 0, 1000, 800]])
  const region = [0, -100, 1000, 900]
  expect(composer.collide([frame], [tian], region, 512)).toBeGreaterThan(0)
  composer.clearGate([other, frame, tian])
  expect(composer.collide([frame], [tian], region, 512)).toBe(0)
  expect([tian.target[0], tian.target[2]]).toEqual([60, 940])
  expect(frame.target).toEqual(frame.source)
})

test('the corner of a serif that hangs below the first stroke moves with its end', () => {
  const hung = [[60, -60, 940, 0], [470, -10, 530, 390], [100, 240, 900, 300]]
  const first = [120, 440, 200, 365, 220, 380, 880, 380, 880, 440]
  const piece = makePart([{ ops: commands('MLLLL'), light: first, heavy: first },
    ...hung.map(r => ({ ops: commands('MLLL'), light: rect(r), heavy: rect(r) }))])
  const points = tianCut(piece, longer, 'sans').contours[0].light
  expect(points[0]).toBeLessThan(120)
  expect(points[2] - points[0]).toBeCloseTo(80, 6)
  expect(points[4] - points[0]).toBeCloseTo(100, 6)
})

test('the shoulder of the stem stays put when a short first stroke is lengthened', () => {
  // The stem broadens to 560 under the stroke, past the share of it that counts as its middle.
  const first = [340, 380, 470, 380, 470, 300, 530, 300, 560, 365, 535, 380, 660, 380, 660, 440, 340, 440]
  const rest = [[100, 240, 900, 300], [60, -60, 940, 0], [470, -10, 530, 250]]
  const piece = makePart([{ ops: commands('M' + 'L'.repeat(first.length / 2 - 1)), light: first, heavy: first },
    ...rest.map(r => ({ ops: commands('MLLL'), light: rect(r), heavy: rect(r) }))])
  const points = tianCut(piece, longer, 'sans').contours[0].light
  expect(points.slice(2, 12)).toEqual(first.slice(2, 12))
  expect(points[12] - points[0]).toBeGreaterThan(800)
})

test('a lengthened first stroke is drawn out along its whole upper edge', () => {
  const first = [340, 380, 660, 400, 660, 460, 540, 452, 460, 447, 340, 440]
  const rest = [[100, 240, 900, 300], [60, -60, 940, 0], [470, -10, 530, 390]]
  const piece = makePart([{ ops: commands('M' + 'L'.repeat(first.length / 2 - 1)), light: first, heavy: first },
    ...rest.map(r => ({ ops: commands('MLLL'), light: rect(r), heavy: rect(r) }))])
  const points = tianCut(piece, longer, 'sans').contours[0].light
  expect(points[6] - points[8]).toBeGreaterThan(2 * (first[6] - first[8]))
  expect(points.filter((_, i) => i % 2)).toEqual(first.filter((_, i) => i % 2))
})

test('a stem drawn up into the first stroke keeps its width when the stroke is lengthened', () => {
  const stem = [470, -10, 530, 440]
  const piece = cutOf([[340, 380, 660, 440], [100, 240, 900, 300], [60, -60, 940, 0], stem])
  expect(tianCut(piece, longer, 'sans').contours[3].light).toEqual(rect(stem))
})

test('a short first stroke over ink as wide as itself is still lengthened', () => {
  const piece = cutOf([[355, 380, 645, 440], [100, 240, 900, 300], [360, 290, 640, 390], [60, -60, 940, 0], [470, -10, 530, 250]])
  const [left, right] = firstOf(tianCut(piece, longer, 'sans'))
  expect(right - left).toBeGreaterThan(800)
})

test('天 in 門 takes the form whose last stroke yields', () => {
  const composer = new Composer(store(), { fontStyle: 'sans' })
  const piece = cutOf(bars(120, 880)), asked = []
  composer.designedCut = (node, table) => (asked.push(table[node][0]), table[node][0] === '癸' ? { record: { h: '癸' }, piece } : null)
  composer.ink = () => 7000
  const frame = cutOf([[0, -100, 60, 900], [940, -100, 1000, 900]])
  const outer = [{ part: frame, source: frame.box, target: frame.box, weight: [0, 0], native: 0, origin: 'frame' }]
  for (const text of lengths) {
    const [part] = composer.tianInGate(['門', text], outer, [150, 0, 850, 900], constants.face)
    expect(part.origin).toBe('learned 癸')
    const [left, right] = firstOf(part.part)
    expect(right - left < 800).toBe(text === shorter)
  }
  expect(asked.slice(0, 3)).toEqual(['関', '𨳨', '癸'])
})

test('a glyph whose parts share one outline is not told apart by its holes', () => {
  // 吞 as one outline: 天 reaching down into a 口 whose counter is the only other contour.
  const joined = [[60, 380, 940, 440], [100, 240, 900, 300], [470, 290, 530, 390], [60, -60, 940, 0], [470, -10, 530, 250]]
  const tian = cutOf(joined), outline = { ops: tian.contours.flatMap(c => [...c.ops]), light: tian.contours.flatMap(c => [...c.light]), heavy: tian.contours.flatMap(c => [...c.heavy]) }
  const hole = rect([200, -50, 400, -10]), glyph = makePart([outline, { ops: commands('MLLL'), light: hole, heavy: hole }])
  const apart = rect([200, 560, 400, 820]), split = makePart([outline, { ops: commands('MLLL'), light: apart, heavy: apart }])
  const composer = new Composer({ ...store(), layout: { ops: ['⿱'] } }, { fontStyle: 'sans' })
  composer.learnedBoxes = () => [[60, -60, 940, 440], [200, -50, 400, -10]]
  expect(composer.tianApart(split, '⿱', ['天', '口'])).not.toBeNull()
  expect(composer.tianApart(glyph, '⿱', ['天', '口'])).toBeNull()
})

test('天 stays clear of the component above, however far the cut’s own glyph overlapped it', () => {
  const data = { ...store([300, 700]), layout: { ops: ['⿱'] } }, { rec, hosts } = data
  data.rec = key => key === '⿱口天' ? null : rec(key === '叩' ? '吴' : key)
  data.hosts = (key, place) => hosts(key, place).map(host => ({ ...host, h: key === '口' ? '叩' : host.h, g: -150 }))
  const composer = new Composer(data, { fontStyle: 'sans' })
  composer.learnedBoxes = () => [[250, 560, 750, 820], [60, -60, 940, 500]]
  const [mouth, tian] = composer.compose('⿱口天')
  expect(tian.origin).toBe('learned 吴')
  expect(tian.target[3]).toBeLessThan(mouth.target[1])
})
