import { expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { EM, mapped, pathMask, pathRings, pointsBox, union } from '../src/geometry.js'
import { character, files, shardOf, shards } from './fixtures/small-export.js'
// Dotted 器 from Noto Sans CJK JP 2.004 (Adobe and Google, SIL OFL 1.1).
// https://ids-input-composer.mkpoli.workers.dev/0bd3ee83a5e2-sans-compose-layout-v4-f7+kin/g/7a/7a62.json
import dottedVessel from './fixtures/sans-dotted-vessel.json' with { type: 'json' }
// 噐 from Noto Sans CJK JP 2.004 (Adobe and Google, SIL OFL 1.1).
// https://ids-input-composer.mkpoli.workers.dev/6290a89809fd-sans-compose-layout-v4-f7/g/52/5290.json
import gongVessel from './fixtures/sans-gong-vessel.json' with { type: 'json' }
// 侯 from the same Noto Sans CJK JP export.
// https://ids-input-composer.mkpoli.workers.dev/6290a89809fd-sans-compose-layout-v4-f7/g/86/8638.json
import hou from './fixtures/sans-hou.json' with { type: 'json' }

// 器 from TW-Kai 11510.1, Ministry of Digital Affairs, 2026 (Open Government Data License 1.0).
// https://ids-input-composer.mkpoli.workers.dev/c14ee5e08798-regular-compose-layout-v4-regular-f7/g/65/6599.json
import regularVessel from './fixtures/regular-vessel.json' with { type: 'json' }
// 器 from Nôm Na Tống 5.20, Vietnamese Nôm Preservation Foundation, 2011–2026 (data/licences/MIT-NomNaTong.txt).
// https://ids-input-composer.mkpoli.workers.dev/771909314e60-woodblock-compose-layout-v4-woodblock-f7/g/65/6599.json
import woodblockVessel from './fixtures/woodblock-vessel.json' with { type: 'json' }

const mouth = x => [[x, 100, x + 360, 160], [x, 640, x + 360, 700],
  [x, 160, x + 60, 640], [x + 300, 160, x + 360, 640]]
const body = [[90, 440, 910, 510], [440, 110, 500, 700]]
const records = {
  吅: character('吅', [...mouth(60), ...mouth(580)]),
  犬: character('犬', [...body, [900, 710, 1000, 780]]),
  太: character('太', [...body, [560, 130, 700, 210]]),
  大: character('大', body),
  '𫝀': character('𫝀', [[70, 80, 930, 135], [150, 465, 780, 520], [320, 105, 385, 740], [720, 120, 780, 500]]),
  口: character('口', mouth(180)),
  工: character('工', [[60, 90, 940, 150], [160, 670, 840, 730], [470, 135, 530, 710]]),
  侯: { G: hou },
  丶: character('丶', [[320, 260, 630, 510]]),
  半: character('半', [[240, 570, 360, 720], [650, 570, 780, 720], [450, 50, 520, 800]]),
  丨: character('丨', [[480, 0, 535, 780]]),
  '𫩏': character('𫩏', [...mouth(180), [345, 160, 400, 640]]),
}
const assets = { ...files, ...shards('g', Object.entries(records)) }
const withVessel = (G, ch = '器') => ({ ...assets, ...shards('g', Object.entries({ ...records, [ch]: { G } })) })
const withDottedVessel = withVessel(dottedVessel, '器')
const source = (reads = [], input = assets) => createSource(async name => {
  reads.push(name)
  return input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer
})
const ink = d => union(pathRings(d, 16).map(pointsBox))
const variants = ['⿳吅犬𫩏', '⿳吅太吅', '⿳吅𡗜吅', '⿳吅大𫩏', '⿳𫩏犬吅', '⿳𫩏大吅']

it('preserves the three written operands of every four-mouth variant', async () => {
  const src = source()
  for (const ids of variants) {
    const whole = await compose(src, ids)
    for (const layout of ['composed', 'cells']) {
      const edited = await compose(src, ids, { separate: true, layout })
      expect(edited.parts.map(p => p.origin)).toEqual([...ids].slice(1).map(ch => ch + ' in 器'))
      expect(edited.d).toEqual(whole.d)
    }
  }
})

it('draws the missing 𡗜 within the reference footprint, with a stroke on each side of 大', async () => {
  const src = source(), reference = await compose(src, '⿳吅犬吅')
  const result = await compose(src, '⿳吅𡗜吅')
  expect(ink(result.d)).toEqual(ink(reference.d))
  expect(pathRings(result.parts[1].d)).toHaveLength(4)
  const boxes = await sketch(source(), '⿳吅𡗜吅')
  expect(boxes.map(p => p.box)).toEqual(result.parts.map(p => p.box))
})

it('retains the ordinary ink bounds when the left and right mouths become one frame', async () => {
  const src = source(), ids = '⿳吅犬𫩏'
  const ordinary = await compose(src, ids, { exclude: ['丨'] })
  const result = await compose(src, ids)
  const reads = []
  expect((await sketch(source(reads), ids)).map(p => p.box)).toEqual(result.parts.map(p => p.box))
  expect(reads).toContain(shardOf('g', '𫩏'))
  expect(ink(result.d)).toEqual(ink(ordinary.d))
  expect(pathRings(result.parts[2].d)).toHaveLength(5)
})

it('keeps the Sans vessel’s mouth counters, walls and crossbar at the native row proportions', async () => {
  const native = () => source([], withDottedVessel)
  // Measured on the light outlines of 器, in font units. Mapping all rows with one
  // transform detects independent stretching of a row or thickening of either wall.
  const vessel = [30.5, -79.75, 971.75, 795.25]
  const upper = [128.25, 524, 874.75, 795.25], lower = [128.25, -79.75, 875.25, 229]
  const dog = [30.5, 140.5, 971.75, 531.75], bar = [52, 352.75, 949, 420]
  const upperLeft = [128.25, 524, 437.5, 795.25], counter = [196.5, 589.5, 365.75, 730.5]
  for (const ids of ['⿳吅犬𫩏', '⿳𫩏犬吅']) {
    const previous = await compose(source(), ids)
    const extent = ink(previous.d)
    const expectBox = (box, original) => {
      const expected = mapped(original, vessel, extent)
      expected.forEach((value, i) => expect(Math.abs(box[i] - value)).toBeLessThan(0.2))
    }
    const leaves = await sketch(native(), ids)
    const src = native(), whole = await compose(src, ids)
    for (const layout of ['composed', 'cells']) {
      const result = await compose(src, ids, { separate: true, layout })
      expect(result.d).toBe(whole.d)
      expect(result.parts.map(p => p.box)).toEqual(leaves.map(p => p.box))
      const rows = result.parts.map(p => pathRings(p.d, 16).map(pointsBox))
      const upperPair = ids.startsWith('⿳吅')
      if (upperPair) {
        expectBox(union(rows[0]), upper)
        const left = rows[0].filter(b => b[2] < (extent[0] + extent[2]) / 2).sort((a, b) => a[0] - b[0])
        expect(left).toHaveLength(2)
        expectBox(left[0], upperLeft)
        expectBox(left[1], counter)
      } else {
        expectBox(union(rows[2]), lower)
      }
      expectBox(union(rows[1]), dog)
      const widest = rows[1].reduce((best, b) => b[2] - b[0] > best[2] - best[0] ? b : best)
      expectBox(widest, bar)
    }
    expect((await compose(src, ids, { exclude: ['器'] })).d).toBe(previous.d)
  }
})

it('uses the same lower rows of 器 for stacks and enclosures, changing only the dot', async () => {
  for (const input of [assets, withDottedVessel, withVessel(regularVessel), withVessel(woodblockVessel)]) {
    const src = source([], input)
    for (const bottom of ['吅', '𫩏']) {
      const plain = await compose(src, '⿱大' + bottom)
      for (const middle of ['大', '犬', '太']) {
        const stack = await compose(src, '⿱' + middle + bottom)
        expect(stack.origins).toEqual([middle + ' in 器', bottom + ' in 器'])
        expect(stack.parts[1].d).toEqual(plain.parts[1].d)
        const body = pathRings(plain.parts[0].d), strokes = pathRings(stack.parts[0].d)
        expect(strokes.slice(0, body.length)).toEqual(body)
        expect(strokes).toHaveLength(body.length + Number(middle !== '大'))
        const enclosure = '⿵' + middle + bottom
        expect((await compose(src, enclosure)).d).toEqual(stack.d)
        expect((await compose(src, enclosure, { separate: true, layout: 'cells' })).d).toEqual(stack.d)
        expect((await sketch(src, enclosure)).map(p => p.box)).toEqual(stack.parts.map(p => p.box))
      }
    }
  }
})

it('reads paired mouths and divided mouths in flat and nested 器 spellings', async () => {
  const src = source([], withDottedVessel)
  for (const upper of ['吅', '𫩏']) for (const middle of ['太', '犬', '大']) for (const lower of ['𫩏', '吅']) {
    const ids = '⿳' + upper + middle + lower
    const whole = await compose(src, ids)
    expect(whole.origins).toEqual([upper, middle, lower].map(ch => ch + ' in 器'))
    for (const nested of ['⿱' + upper + '⿱' + middle + lower, '⿱' + upper + '⿵' + middle + lower, '⿱⿱' + upper + middle + lower]) {
      expect((await compose(src, nested, { separate: true })).d).toEqual(whole.d)
      expect((await sketch(src, nested)).map(p => p.box)).toEqual(whole.parts.map(p => p.box))
    }
  }
})

it('separates the Woodblock falling strokes from both mouths at their joins', async () => {
  const src = source([], withVessel(woodblockVessel))
  const full = await compose(src, '⿳吅犬吅')
  expect(full.parts.map(p => pathRings(p.d).length)).toEqual([4, 2, 4])
  const variant = await compose(src, '⿳吅太𫩏')
  expect(variant.parts.map(p => pathRings(p.d).length)).toEqual([4, 2, 3])
  const [body, dot] = pathRings(variant.parts[1].d).map(pointsBox)
  expect(dot[3]).toBeLessThan((body[1] + body[3]) / 2)
  expect(dot[1]).toBeGreaterThan(ink(variant.parts[2].d)[3])
})

it('uses each lower row’s stack bounds and respects excluded donors', async () => {
  const src = source([], withDottedVessel)
  const divided = await compose(src, '⿱大𫩏', { exclude: ['丨'] })
  expect(ink((await compose(src, '⿵太𫩏')).d)).toEqual(ink(divided.d))
  for (const exclude of [['犬', '吅'], ['大']]) {
    const stack = await compose(src, '⿱太𫩏', { exclude })
    expect(stack.origins).toEqual(['太 in 器', '𫩏 in 器'])
    expect((await compose(src, '⿵太𫩏', { exclude })).d).toEqual(stack.d)
  }
  expect((await compose(src, '⿱太𫩏', { exclude: ['丨'] })).origins).not.toContain('𫩏 in 器')
})

it('uses the matching Kureedo 器 when the Pen export omits both vessels', async () => {
  const pen = hash => source([], { ...assets, 'manifest.json': JSON.stringify({
    ...JSON.parse(files['manifest.json']), composer: { font_sha256: { 'KureedoFull-Regular.ttf': hash } },
  }) })
  const src = pen('737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6')
  const options = { fontStyle: 'pen-writing' }, ids = '⿳吅太𫩏'
  const full = await compose(src, ids, options)
  expect(full.origins).toEqual(['吅 in 器', '太 in 器', '𫩏 in 器'])
  expect(full.parts.map(p => pathRings(p.d).length)).toEqual([4, 2, 3])
  expect((await sketch(src, ids, options)).map(p => p.box)).toEqual(full.parts.map(p => p.box))
  for (const lower of ['吅', '𫩏']) for (const middle of ['大', '犬', '太']) {
    const stack = await compose(src, '⿱' + middle + lower, options)
    expect(stack.parts.map(p => pathRings(p.d).length)).toEqual([middle === '大' ? 1 : 2, lower === '吅' ? 4 : 3])
    expect((await compose(src, '⿵' + middle + lower, options)).d).toBe(stack.d)
  }
  const excluded = await compose(src, ids, { ...options, exclude: ['器'] })
  expect(excluded.d).not.toBe(full.d)
  expect((await compose(pen('other'), ids, options)).d).toBe(excluded.d)
})

const gongAssets = { ...assets, ...shards('g', Object.entries({ ...records, 噐: gongVessel })) }

it('fits ユ to the native 工 band and keeps its lower dot clear of both frames', async () => {
  const src = source([], gongAssets)
  for (const top of ['吅', '𫩏']) for (const bottom of ['吅', '𫩏']) {
    const stack = middle => '⿳' + top + middle + bottom
    for (const middle of ['工', 'ユ']) {
      const plain = await compose(src, stack(middle))
      expect(plain.origins).toEqual([top + ' in 噐', middle + ' in 噐', bottom + ' in 噐'])
      const reference = pathRings((await compose(src, '噐')).d, 16).map(pointsBox)
      const expected = mapped(union(reference.slice(8)), union(reference), ink(plain.d))
      ink(plain.parts[1].d).forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThan(1))
      const dotted = await compose(src, stack('⿱' + middle + '丶'))
      const [, bar, dot, lower] = dotted.parts.map(p => ink(p.d))
      expect(dot[3]).toBeLessThan(bar[1])
      if (middle === 'ユ' && bottom === '吅') {
        expect(dot[1]).toBeLessThan(lower[3])
        for (const ring of pathRings(dotted.parts[3].d)) {
          const b = pointsBox(ring)
          expect(b[2] < dot[0] || b[0] > dot[2]).toBe(true)
        }
      } else expect(dot[1]).toBeGreaterThan(lower[3])
      expect(dot[2] - dot[0]).toBeLessThan((bar[2] - bar[0]) / 5)
      for (const centre of [middle, '⿱' + middle + '丶']) {
        const flat = await compose(src, stack(centre))
        for (const nested of ['⿱' + top + '⿱' + centre + bottom, '⿱' + top + '⿵' + centre + bottom, '⿱⿱' + top + centre + bottom]) {
          expect((await compose(src, nested, { separate: true, layout: 'cells' })).d).toBe(flat.d)
        }
        expect((await compose(src, '⿱' + centre + bottom)).d).toBe((await compose(src, '⿵' + centre + bottom)).d)
      }
    }
  }
})

it('keeps a selectable dot through regrouping, including a cold sketch', async () => {
  const reference = await compose(source([], gongAssets), '⿳吅⿱ユ丶吅')
  const ids = ['⿳吅⿱ユ丶吅', '⿳吅ユ⿱丶吅', '⿱吅⿳ユ丶吅', '⿱⿳吅ユ丶吅', '⿳吅⿵ユ丶吅', '⿳吅⿱ユ㇔吅']
  for (const spelling of ids) {
    const edited = await compose(source([], gongAssets), spelling, { separate: true })
    expect(edited.d).toBe(reference.d)
    expect(edited.parts).toHaveLength(4)
    expect((await sketch(source([], gongAssets), spelling)).map(p => p.box)).toEqual(edited.parts.map(p => p.box))
  }
})

it('honours dot position and leaf order for all five centres', async () => {
  for (const body of ['大', '太', '犬', '工', 'ユ']) {
    const src = source([], ['工', 'ユ'].includes(body) ? gongAssets : withDottedVessel)
    const seen = new Set()
    for (const op of ['⿱', '⿰', '⿺', '⿽', '⿸', '⿹', '⿻']) {
      const middle = op + body + '丶'
      const flat = await compose(src, '⿳𫩏' + middle + '吅')
      expect(flat.parts).toHaveLength(4)
      expect(flat.origins[2]).toStartWith('丶 in ')
      seen.add(flat.d)
      expect((await compose(src, '⿱𫩏⿵' + middle + '吅')).d).toBe(flat.d)
    }
    expect(seen.size).toBe(7)
    const both = await compose(src, '⿳吅⿲丶' + body + '丶𫩏')
    const [, left, centre, right] = both.parts.map(p => ink(p.d))
    expect(left[2]).toBeLessThan(centre[0])
    expect(right[0]).toBeGreaterThan(centre[2])
  }
})

it('draws explicit 犬 and 太 strokes like the named centre', async () => {
  const src = source([], withDottedVessel)
  for (const top of ['吅', '𫩏']) for (const bottom of ['吅', '𫩏']) {
    for (const [middle, alias] of [['犬', '⿺大丶'], ['太', '⿵大丶'], ['太', '⿱大丶']]) {
      const named = await compose(src, '⿳' + top + middle + bottom)
      const explicit = await compose(src, '⿳' + top + alias + bottom)
      expect(explicit.parts).toHaveLength(4)
      expect(explicit.d).toBe(named.d)
    }
  }
})

it('assigns both 吅 rows of a split enclosure to 㗊 in the editor', async () => {
  const src = source([], gongAssets), ids = '⿴㗊⿱ユ丶'
  const flat = await compose(src, '⿳吅⿱ユ丶吅')
  expect((await compose(src, ids)).d).toBe(flat.d)
  for (const layout of ['composed', 'cells']) {
    const result = await compose(src, ids, { separate: true, layout })
    expect(result.d).toBe(flat.d)
    expect(result.parts.map(p => p.leaf)).toEqual([0, 1, 2, 0])
  }
  const handles = await sketch(source([], gongAssets), ids)
  expect(handles).toHaveLength(3)
  expect(handles.slice(1).map(p => p.box)).toEqual(flat.parts.slice(1, -1).map(p => p.box))
})

it('orders selectable dots from top to bottom and left to right', async () => {
  const src = source([], gongAssets)
  for (const op of ['⿳', '⿲']) {
    const result = await compose(src, '⿳吅' + op + '丶丶工吅', { separate: true })
    const [, first, second, base] = result.parts.map(p => p.box)
    const axis = op === '⿳' ? 1 : 0
    expect(first[axis] + first[axis + 2]).toBeLessThan(second[axis])
    expect(second[axis] + second[axis + 2]).toBeLessThan(base[axis])
  }
})

it('places an overlaid dot between the two bars and avoids unrelated stacks', async () => {
  const src = source([], gongAssets)
  for (const base of ['工', 'ユ']) {
    const result = await compose(src, '⿳吅⿻' + base + '丶吅')
    const bars = pathRings(result.parts[1].d).map(pointsBox).sort((a, b) => a[1] - b[1])
    const dot = ink(result.parts[2].d)
    expect(dot[1]).toBeGreaterThan(bars[0][3])
    // In 侯 the short upright and top bar share a contour.
    const top = bars.at(-1)
    const upperEdge = base === '工' ? top[1] : top[3] - (bars[0][3] - bars[0][1])
    expect(dot[3]).toBeLessThan(upperEdge)
  }
  for (const ids of ['⿳吅⿰工大吅', '⿳吅丶吅', '⿱吅犬', '⿳吅工犬']) {
    expect((await compose(src, ids)).origins.some(o => o.endsWith(' in 噐'))).toBe(false)
  }
})

it('uses the same Han strokes for every X-00014 spelling without a kana glyph', async () => {
  const src = source([], gongAssets)
  for (const dot of [false, true]) {
    const stack = body => '⿳吅' + (dot ? '⿱' + body + '丶' : body) + '吅'
    const reference = await compose(src, stack('ユ'))
    expect(pathRings(reference.parts[1].d)).toHaveLength(2)
    for (const alias of ['&X-00014;', '&CDP-8BC8;', '{14}', '\u{F000E}']) {
      const ids = stack(alias)
      const result = await compose(src, ids, { separate: true, layout: 'cells' })
      expect(result.d).toEqual(reference.d)
      expect(result.origins[1]).toBe(alias + ' in 噐')
      expect((await sketch(source([], gongAssets), ids)).map(p => p.box)).toEqual(result.parts.map(p => p.box))
    }
  }
})

it('places the enclosed dot under the right arm of 大 in paired and divided frames', async () => {
  const src = source([], withDottedVessel)
  for (const top of ['吅', '𫩏']) for (const bottom of ['吅', '𫩏']) {
    const one = await compose(src, '⿳' + top + '⿷大丶' + bottom)
    const [, body, dot] = one.parts.map(p => ink(p.d))
    const bar = pathRings(one.parts[1].d).map(pointsBox).sort((a, b) => (b[2] - b[0]) - (a[2] - a[0]))[0]
    expect(dot[0]).toBeGreaterThan((body[0] + body[2]) / 2)
    expect(dot[2]).toBeLessThan(bar[2])
    expect(dot[3]).toBeLessThan(bar[1])
    const overlay = await compose(src, '⿳' + top + '⿻大丶' + bottom, { separate: true })
    expect(overlay.d).toBe(one.d)
  }
})

it('retains a single selectable base for compact written vessels', async () => {
  for (const [ids, flat, input] of [
    ['⿻噐丶', '⿳吅⿻工丶吅', gongAssets], ['⿴器丶', '⿳吅⿱犬丶吅', withDottedVessel], ['⿱哭𫩏', '⿳吅犬𫩏', withDottedVessel],
  ]) {
    const src = source([], input), full = await compose(src, flat)
    for (const layout of ['composed', 'cells']) {
      const result = await compose(src, ids, { separate: true, layout })
      expect(result.parts).toHaveLength(2)
      expect(result.parts[1].d).toBe(full.parts[2].d)
      expect((await sketch(source([], input), ids)).map(p => p.box)).toEqual(result.parts.map(p => p.box))
    }
  }
})

it('shares the two openings across mixed overlay and enclosure spellings', async () => {
  const src = source([], withDottedVessel)
  const result = await compose(src, '⿳吅⿻⿷大丶丶吅')
  const [, , right, left] = result.parts.map(p => ink(p.d))
  expect(left[2]).toBeLessThan(right[0])
})

it('seats 𫝀 in the 工 band with two clear bars and its own upright', async () => {
  const src = source([], gongAssets)
  const result = await compose(src, '⿳吅𫝀吅')
  expect(result.origins).toEqual(['吅 in 噐', '𫝀 in 噐', '吅 in 噐'])
  const [upper, middle, lower] = result.parts.map(p => ink(p.d))
  expect(middle[0]).toBeLessThan(upper[0])
  expect(middle[1]).toBeGreaterThan(lower[3])
  expect(middle[3]).toBeLessThan(upper[1])
  const [bottom, bar, stem] = pathRings(result.parts[1].d).map(pointsBox)
  expect(stem[3]).toBeGreaterThan(bar[3])
  expect(bar[1]).toBeGreaterThan(bottom[3])
  expect(bar[3] - bar[1]).toBeGreaterThan((middle[3] - middle[1]) * .15)
  for (const ids of ['⿳吅㇯五一吅', '⿱吅⿵𫝀吅', '⿱⿱吅𫝀吅']) {
    expect((await compose(src, ids)).d).toBe(result.d)
    expect((await compose(src, ids, { separate: true, layout: 'cells' })).d).toBe(result.d)
    expect((await sketch(source([], gongAssets), ids)).map(p => p.box)).toEqual(result.parts.map(p => p.box))
  }
})

it('widens the single lower mouth of ⿳𫩏大口 to the native wall weight', async () => {
  const src = source([], withDottedVessel)
  const full = await compose(src, '⿳𫩏大口')
  expect(full.origins).toEqual(['𫩏 in 器', '大 in 器', '口 in 器'])
  const [top, , lower] = full.parts.map(p => ink(p.d))
  expect(pathRings(full.parts[2].d)).toHaveLength(2)
  expect(lower[0]).toBeGreaterThan(top[0])
  expect(lower[2]).toBeLessThan(top[2])
  expect(Math.abs(lower[0] + lower[2] - top[0] - top[2])).toBeLessThan(2)
  const [sweeps, mouth] = full.parts.slice(1).map(p => pathMask(p.d, EM))
  expect(mouth.some((v, i) => v && sweeps[i])).toBe(false)
  const ratio = (lower[2] - lower[0]) / (top[2] - top[0])
  expect(ratio).toBeGreaterThan(.77)
  expect(ratio).toBeLessThan(.81)
  // Both frames share the same scale inside this spelling.
  const wall = part => {
    const row = Math.floor(part.box[1] + part.box[3] / 2)
    const line = pathMask(part.d, EM).subarray(row * EM, (row + 1) * EM)
    const left = line.findIndex(Boolean)
    expect(left).toBeGreaterThan(0)
    return line.indexOf(0, left) - left
  }
  expect(Math.abs(wall(full.parts[2]) - wall(full.parts[0]))).toBeLessThan(4)
  for (const ids of ['⿱𫩏⿱大口', '⿱𫩏⿵大口']) {
    const edited = await compose(src, ids, { separate: true })
    expect(edited.d).toEqual(full.d)
    expect((await sketch(source([], withDottedVessel), ids)).map(p => p.box)).toEqual(full.parts.map(p => p.box))
  }
  for (const [named, written] of [['太', '⿱大丶'], ['犬', '⿺大丶']]) {
    const compact = await compose(src, '⿳𫩏' + named + '口')
    expect((await compose(src, '⿳𫩏' + written + '口')).d).toBe(compact.d)
  }
  expect((await compose(src, '⿱大口')).origins).not.toContain('口 in 器')
})

it('keeps reduced and dotted lower mouths stable in editor and cold sketch', async () => {
  const src = source([], withDottedVessel)
  const cases = [
    ['⿳𫩏大罒', ['⿱𫩏⿵大罒'], ['𫩏 in 器', '大 in 器', '罒 in 器']],
    ['⿳吅大⿰⿰丶丶口', ['⿱吅⿵大⿰⿰丶丶口'], ['吅 in 器', '大 in 器', '丶 in 器', '丶 in 器', '口 in 器']],
    ['⿱吅⿻犬吅', [], ['吅 in 器', '犬 in 器', '吅 in 器']],
  ]
  for (const [ids, equivalent, origins] of cases) {
    const full = await compose(src, ids)
    expect(full.origins).toEqual(origins)
    expect((await sketch(source([], withDottedVessel), ids)).map(p => p.box)).toEqual(full.parts.map(p => p.box))
    for (const layout of ['composed', 'cells']) {
      const edited = await compose(src, ids, { separate: true, layout })
      expect(edited.d).toBe(full.d)
      expect(edited.origins).toEqual(origins)
      expect(edited.parts.map(p => p.box)).toEqual(full.parts.map(p => p.box))
    }
    for (const spelling of equivalent) {
      const alternate = await compose(src, spelling)
      expect(alternate.d).toBe(full.d)
      for (const layout of ['composed', 'cells']) {
        const edited = await compose(src, spelling, { separate: true, layout })
        expect(edited.d).toBe(full.d)
        expect((await sketch(source([], withDottedVessel), spelling)).map(p => p.box)).toEqual(edited.parts.map(p => p.box))
      }
    }
  }
  const net = await compose(src, '⿳𫩏大罒')
  expect(pathRings(net.parts[2].d, 16)).toHaveLength(4)
  const dotted = await compose(src, '⿳吅大⿰⿰丶丶口')
  expect(dotted.parts.map(p => pathRings(p.d, 16).length)).toEqual([4, 3, 1, 1, 2])
  const overlay = await compose(src, '⿱吅⿻犬吅')
  const [upper, dog, lower] = overlay.parts.map(p => ink(p.d))
  expect(dog[3]).toBeLessThan(upper[1])
  expect(dog[1]).toBeLessThan(lower[1])
  const extra = await compose(src, '⿳吅⿸大丶⿰⿰丶丶口')
  const [, , mark, , , east] = extra.parts.map(p => ink(p.d))
  expect(mark[1]).toBeGreaterThan(east[3])
})

it('uses the complete 犬 bounds when positioning another upper dot', async () => {
  for (const assets of [withVessel(regularVessel), withDottedVessel]) {
    const src = source([], assets)
    const named = await compose(src, '⿳吅⿺犬丶吅')
    const split = await compose(src, '⿳吅⿺⿺大丶丶吅', { separate: true })
    expect(split.parts).toHaveLength(5)
    expect(split.d).toBe(named.d)
  }
})
