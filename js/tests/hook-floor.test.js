import { expect, it } from 'bun:test'
import { ASCENT, derived, drawnBox, partOf, pathMask, pathRings, placed, pointsBox, svgPath, union } from '../src/geometry.js'
import { openHookCounters } from '../src/hook-seat.js'
import { hookFloor } from '../src/hook-floor.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { character, constants, files, shards } from './fixtures/small-export.js'
import fangsongStrokes from './fixtures/fangsong-corner-strokes.json' with { type: 'json' }
import riPieSixFaces from './fixtures/ri-pie-six-faces.json' with { type: 'json' }
// Native stroke and 日 records from f7 exports fangsong/regular/woodblock/
// pen-writing-bb67056 and sans/serif-6290a89. Font sources: docs/licensing.md.
import bareHooks from './fixtures/bare-hook.json' with { type: 'json' }
// Head, repeated stack and alternative inner leaves from the same six exports.
import canopyHooks from './fixtures/canopy-hook.json' with { type: 'json' }
// Sans export a83fc941166b: Noto Sans CJK JP and its Plangothic extension fallback.
// Serif export 8156f838798c: Noto Serif CJK JP 2.003.
// Regular export c14ee5e08798: CNS11643 TW-Kai.
// Additional 先/亀/龜 fixtures use the Sans, Serif and Zhuque Fangsong exports.
// Pen export ce3eaafda8f9: Kureedo Full 0.5.0. Sources and OFL licences in docs/licensing.md.
import donors from './fixtures/hook-floor.json' with { type: 'json' }

function source(face, extra = {}) {
  const input = { ...files, ...shards('g', Object.entries({ ...donors[face], ...extra })) }
  return createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
}

function inkBounds(d) {
  return union(pathRings(d, 48).map(pointsBox))
}

function normalizedOutline(d) {
  const [left, bottom, right, top] = inkBounds(d)
  return pathRings(d).map(ring => ring.map((value, i) =>
    i % 2 ? (value - bottom) / (top - bottom) : (value - left) / (right - left)))
}

it('preserves the three white counters of 見 in encoded and reconstructed 𡕚', async () => {
  for (const [face, fontStyle] of [['sans', 'sans'], ['pen', 'pen-writing']]) {
    const src = source(face)
    const preview = await sketch(src, '⿺𡕚自', { fontStyle })
    for (const layout of ['composed', 'cells']) {
      const { parts } = await compose(src, '⿺𡕚自', { separate: true, layout, fontStyle })
      expect(parts).toHaveLength(2)
      const [frame, inner] = parts
      expect(frame.origin).toBe('enclosing 𡕚')
      if (layout === 'composed') expect(preview.map(p => p.box)).toEqual(parts.map(p => p.box))
      expect(inner.box[2]).toBeGreaterThan(frame.box[2] * 0.24)
      expect(inner.box[3]).toBeGreaterThan(frame.box[3] * 0.40)

      // A vertical section through 目 passes its roof, three white counters,
      // and its floor. Bracket each counter with ink in the actual SVG fill.
      const mask = pathMask(frame.d, 128)
      const eye = Array.from({ length: 49 }, (_, y) => mask[(y + 51) * 128 + 35]).join('')
      expect(eye).toMatch(/1+0{2,}1+0{2,}1+0{2,}1+/)
    }
  }
})

it('uses the same enclosure for different contents and independent outer glyphs', async () => {
  for (const [face, fontStyle, char, second] of [['pen', 'pen-writing', '見', '日'], ['sans', 'sans', '𡕚', '口']]) {
    const src = source(face)
    const draw = inner => compose(src, '⿺' + char + inner, { separate: true, layout: 'composed', fontStyle })
    const preview = await sketch(src, '⿺' + char + second, { fontStyle })
    const first = await draw('自'), next = await draw(second)
    expect(next.parts.map(p => p.box)).toEqual(preview.map(p => p.box))
    expect(first.parts[0].origin).toBe('enclosing ' + char)
    // The enclosing outline is reusable even if the whole composition's ink
    // dimensions differ between the two source glyphs.
    const a = normalizedOutline(first.parts[0].d), b = normalizedOutline(next.parts[0].d)
    expect(b.map(ring => ring.length)).toEqual(a.map(ring => ring.length))
    const differences = a.flatMap((ring, i) => ring.map((v, j) => Math.abs(v - b[i][j])))
    expect(Math.max(...differences)).toBeLessThan(0.001)
    expect(next.parts[1].d).not.toBe(first.parts[1].d)
  }
})

it('carries 自 on the hook of an explicit ⿱夂見 with each stroke group editable', async () => {
  const src = source('serif')
  const ids = '⿺⿱夂見自'
  const preview = await sketch(src, ids, { fontStyle: 'serif' })
  for (const layout of ['composed', 'cells']) {
    const options = { fontStyle: 'serif', layout }
    const whole = await compose(src, ids, options)
    const { parts, d } = await compose(src, ids, { ...options, separate: true })
    expect(parts).toHaveLength(3)
    const [top, eye, inner] = parts
    if (layout === 'cells') expect(parts.map(p => p.leaf)).toEqual([0, 1, 2])
    if (layout === 'composed') expect(preview.map(p => p.box)).toEqual(parts.map(p => p.box))
    expect(top.box[0] + top.box[2]).toBeLessThan(inner.box[0])
    expect(eye.box[0] + eye.box[2]).toBeGreaterThan(inner.box[0] + inner.box[2])
    expect(eye.box[1] + eye.box[3]).toBeGreaterThan(inner.box[1] + inner.box[3])
    expect(inner.box[2]).toBeGreaterThan(250)
    expect(inner.box[3]).toBeGreaterThan(400)

    const side = 128
    const frameMasks = [top, eye].map(p => pathMask(p.d, side))
    const fill = pathMask(inner.d, side)
    expect(fill.some((ink, i) => ink && frameMasks.some(mask => mask[i]))).toBe(false)
    expect(pathMask(whole.d, side)).toEqual(pathMask(d, side))
  }
})

it('heads a described stack with the short tick over a frame', () => {
  const c = new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [] })
  c.sequenceOf = ch => ({ 田: '⿴囗十', 罒: '⿴囗〢', 夂: '' })[ch]
  expect(['田', '冂', '罒', '夂'].map(ch => c.takesTick(ch))).toEqual([true, true, false, false])
})

it('seats the parts over a foot in even shares where a source has no layout', async () => {
  const src = source('serif', { 一: character('一', [[80, 340, 920, 420]]) })
  await compose(src, '⿺⿳一夂見自', { fontStyle: 'serif' })
  const c = new Composer(new Proxy(src.store(), { get: (store, key) => key === 'layout' ? null : Reflect.get(store, key) }), { fontStyle: 'serif' })
  for (const [outer, count] of [[['⿱', '夂', '見'], 2], [['⿳', '一', '夂', '見'], 3]]) {
    expect(c.hookFrame(['⿺', outer, '自'], [0, 0, 1000, 1000], true).parts).toHaveLength(count)
  }
})

it('carries 自 on the foot of three stacked parts, however the stack is written', async () => {
  const bar = character('一', [[80, 340, 920, 420]]), src = source('serif', { 一: bar })
  const drawn = []
  for (const ids of ['⿺⿳一夂見自', '⿺⿱⿱一夂見自']) {
    const preview = await sketch(src, ids, { fontStyle: 'serif' })
    const { parts } = await compose(src, ids, { fontStyle: 'serif', separate: true, layout: 'composed' })
    expect(parts.map(p => p.origin.split(' ').at(-1))).toEqual(['一', '夂', '見', '自'])
    expect(preview.map(p => p.box)).toEqual(parts.map(p => p.box))
    const [top, middle, foot, held] = parts.map(p => p.box)
    // The upper parts stand in a column beside the held part, and the foot runs under it.
    for (const b of [top, middle]) expect(b[0] + b[2]).toBeLessThan(held[0])
    expect(top[1]).toBeLessThan(middle[1])
    expect(foot[0] + foot[2]).toBeGreaterThan(held[0] + held[2])
    expect(foot[1] + foot[3]).toBeGreaterThan(held[1] + held[3])
    expect(held[2]).toBeGreaterThan(250)
    expect(held[3]).toBeGreaterThan(400)
    drawn.push(parts.flatMap(p => p.box))
  }
  // Both spellings stand alike, to a hundredth of the em.
  drawn[1].forEach((v, i) => expect(Math.abs(v - drawn[0][i])).toBeLessThan(10))
})

it('keeps the rendered footprint of the ordinary root drawing', async () => {
  // Independent measurements of the same fixtures on main (b1893d86), in font
  // coordinates. Where 𡕚 is absent, the reconstructed Pen glyph uses the face.
  for (const [face, fontStyle, ids, expected] of [
    ['sans', 'sans', '⿺𡕚自', [43.6, -88.7, 978.6, 847.4]],
    ['serif', 'serif', '⿺⿱夂見自', [27.9, -90.1, 898, 850.7]],
    ['pen', 'pen-writing', '⿺𡕚自', [38.4, -81.5, 966.8, 840.1]],
  ]) {
    for (const separate of [false, true]) {
      const { d } = await compose(source(face), ids, { layout: 'composed', separate, fontStyle })
      const bounds = inkBounds(d)
      for (let i = 0; i < expected.length; i++) {
        expect(Math.abs(bounds[i] - expected[i])).toBeLessThan(0.2)
      }
    }
  }
})

it('respects the exclusion of a stacked donor or the frame', async () => {
  for (const char of ['夂', '見', '𡕚']) {
    await expect(compose(source('pen'), '⿺𡕚自', {
      separate: true, fontStyle: 'pen-writing', exclude: [char],
    })).rejects.toThrow('𡕚')
  }
})

it('requires a low returning tip on the floor', () => {
  function outline(tipHeight, verticalOffset) {
    const points = Float64Array.from([0, 1000, 400, 1000, 400, 100 + verticalOffset,
      890, 100 + verticalOffset, 960, tipHeight + verticalOffset, 1000, 5 + verticalOffset, 0, 0])
    const ops = Array.from({ length: points.length / 2 }, (_, i) => [i ? 'L' : 'M', 1, false])
    return { box: [0, 0, 1000, 1000], contours: [{ ops, light: points, heavy: points }] }
  }
  expect(hookFloor(outline(220, 0))).not.toBeNull()
  expect(hookFloor(outline(100, 0))).toBeNull()
  expect(hookFloor(outline(220, 400))).toBeNull()
})

it('seats 自 near the horizontal floor while clearing the upturned tip', async () => {
  for (const [face, fontStyle] of [['sans', 'sans'], ['pen', 'pen-writing']]) {
    const { parts: [frame, inner] } = await compose(source(face), '⿺𡕚自', {
      separate: true, fontStyle, layout: 'composed',
    })
    const size = 256, outline = pathMask(frame.d, size), contents = pathMask(inner.d, size)
    const x = Math.floor((inner.box[0] + inner.box[2] / 2) * size / 1000)
    let floor = size - 1, base = size - 1
    while (floor > 0 && !outline[floor * size + x]) floor--
    while (floor > 0 && outline[floor * size + x]) floor--
    while (base > 0 && !contents[base * size + x]) base--
    expect((floor - base) / size).toBeLessThan(0.16)
    expect((floor - base) / size).toBeGreaterThan(0.07)
    expect(contents.some((ink, i) => ink && outline[i])).toBe(false)
  }
})

it('opens short counters upward while keeping their baseline, width and crossbar thickness', async () => {
  // Previous baseline and height, and the width beside the lifted stem, in font units, with vertical stroke sections on a 512-pixel em.
  for (const [face, style, sequence, top, width, height, expectedShare, bars] of [
    ['serif', 'serif', '⿺⿱夂見自', 193.16, 355.75, 642.30, 0.804, [10, 11, 11, 10, 11]],
    ['pen', 'pen-writing', '⿺𡕚自', 148.99, 381.6, 680.17, 0.804, [12, 19, 17, 17, 18]],
    ['pen', 'pen-writing', '⿺見自', 162.51, 376.7, 547.51, 0.711, [10, 15, 13, 14, 15]],
    ['pen', 'pen-writing', '⿺見日', 162.74, 376.5, 547.35, 0.637, [16, 17, 17]],
  ]) {
    const { parts } = await compose(source(face), sequence, { separate: true, fontStyle: style })
    const [x, y, w, h] = parts.at(-1).box
    const frame = union(parts.slice(0, -1).map(({ box: [x, y, w, h] }) => [x, y, x + w, y + h]))
    expect(frame[2] - (x + w)).toBeGreaterThan(40)
    expect(Math.abs(y + h - top - height)).toBeLessThan(0.1)
    expect(h).toBeGreaterThan(height + 25)
    expect(h / (frame[3] - frame[1])).toBeCloseTo(expectedShare, 2)
    const size = 512, mask = pathMask(parts.at(-1).d, size)
    const column = Math.round((x + 0.53 * w) * size / 1000)
    const section = Array.from({ length: size }, (_, row) => mask[row * size + column]).join('')
    const strokes = section.match(/1+/g).map(run => run.length)
    expect(strokes).toHaveLength(bars.length)
    for (let i = 0; i < bars.length; i++) expect(Math.abs(strokes[i] - bars[i])).toBeLessThanOrEqual(1)
    expect(Math.abs(w - width)).toBeLessThan(0.1)
  }
})

it('opens three bands for 目 and leaves the gap above the roof intact for 白 and 百', () => {
  // The same four horizontal strokes expose which bands the fit opens.
  const frame = partOf(character('', [[0, 0, 80, 1000], [0, 0, 1000, 80]]).G)
  const rows = [0, 250, 500, 750]
  const inner = partOf(character('', rows.map(y => [0, y, 400, y + 50])).G)
  for (const char of ['目', '白', '百']) {
    const result = openHookCounters(frame, frame.box, inner, inner.box,
      [500, 120, 850, 600], frame.box, char, 'serif')
    expect(result).not.toBeNull()
    const bottoms = result.part.contours.map(c => pointsBox(c.light)[1])
    const gaps = bottoms.slice(1).map((y, i) => y - bottoms[i] - 50)
    expect(gaps[0]).toBeGreaterThan(200)
    expect(gaps[1]).toBeCloseTo(gaps[0])
    expect(gaps[2]).toBeCloseTo(char === '目' ? gaps[0] : 200)
  }
})

it('opens the editable cells for 見自 and 見日 above their original inset baselines', async () => {
  // Cell left and width beside the lifted stem, and the baseline on main (37c86487), in the Kureedo export.
  for (const [char, left, width, baseline, heightShare] of [
    ['自', 494.46, 363.17, 700.17, 0.686],
    ['日', 494.46, 362.97, 700.24, 0.614],
  ]) {
    const { parts: [frame, inner] } = await compose(source('pen'), '⿺見' + char, {
      fontStyle: 'pen-writing', layout: 'cells', separate: true,
    })
    const [x, y, w, h] = inner.box
    expect([frame.leaf, inner.leaf]).toEqual([0, 1])
    expect(x).toBeCloseTo(left, 1)
    expect(w).toBeCloseTo(width, 1)
    expect(y + h).toBeCloseTo(baseline, 1)
    expect(h / frame.box[3]).toBeCloseTo(heightShare, 2)
    const outline = pathMask(frame.d, 256)
    expect(pathMask(inner.d, 256).some((ink, i) => ink && outline[i])).toBe(false)
  }
})

it('opens both sides of 田 and 由 in composed and editable layouts', async () => {
  const control = '\uE001'
  for (const char of ['田', '由']) {
    // Different crossbar levels on each side force a fit to respect both white bands.
    const strokes = [[0, 0, 50, 480], [750, 0, 800, 480], [0, 0, 800, 50], [0, 480, 800, 530],
      [0, 215, 400, 265], [400, 270, 800, 320], [355, 0, 445, char === '由' ? 630 : 530]]
    const record = character(char, strokes)
    const src = source('pen', { [char]: record, [control]: record })
    for (const layout of ['composed', 'cells']) {
      const draw = async ch => (await compose(src, '⿺見' + ch, { fontStyle: 'pen-writing', separate: true, layout })).parts
      // The control puts the identical outline through the ordinary leaf fit.
      const [, before] = await draw(control)
      const [frame, after] = await draw(char)
      const [x, y, w, h] = after.box
      expect(x).toBeCloseTo(before.box[0], 1)
      expect(w).toBeCloseTo(before.box[2], 1)
      expect(y + h).toBeCloseTo(before.box[1] + before.box[3], 1)
      expect(h).toBeGreaterThan(before.box[3] + 100)

      const size = 512, outline = pathMask(frame.d, size)
      const oldMask = pathMask(before.d, size), newMask = pathMask(after.d, size)
      expect(newMask.some((ink, i) => ink && outline[i])).toBe(false)
      const section = (mask, fraction) => {
        const column = Math.floor((x + fraction * w) * size / 1000)
        return Array.from({ length: size }, (_, row) => mask[row * size + column]).join('')
      }
      for (const side of [0.30, 0.70]) {
        const runs = mask => section(mask, side).replace(/^0+|0+$/g, '').match(/1+|0+/g)
        const oldRows = runs(oldMask), newRows = runs(newMask)
        expect(newRows).toHaveLength(5)
        for (let i = 0; i < oldRows.length; i++) {
          if (i % 2) expect(newRows[i].length).toBeGreaterThan(oldRows[i].length)
          else expect(Math.abs(newRows[i].length - oldRows[i].length)).toBeLessThanOrEqual(1)
        }
      }
      expect(section(newMask, 0.50).match(/1+/g)).toHaveLength(1)
      if (char === '由') {
        const tip = mask => section(mask, 0.30).indexOf('1') - section(mask, 0.50).indexOf('1')
        expect(Math.abs(tip(oldMask) - tip(newMask))).toBeLessThanOrEqual(1)
      }
    }
  }
})

// Inner ink heights from the width-limited fit (adf3d8ba), per 1000 em.
for (const [face, style, outer, priorHeight] of [
  ['pen', 'pen-writing', '見', { composed: 598.6, cells: 577.0 }],
  ['reg', 'regular', '先', { composed: 712.0, cells: 686.4 }],
  ['reg', 'regular', '亀', { composed: 711.6, cells: 686.0 }],
]) {
  it(`fits the native 首 in ${style} ⿺${outer}首 after the root layout`, async () => {
    const src = source(face)
    const record = donors[face].馗.G, glyph = partOf(record)
    const cut = derived(glyph, record.ls.首.map(index => glyph.contours[index]))
    const native = svgPath([placed(cut, cut.box, cut.box, 1, '馗')])
    const expected = normalizedOutline(native)
    const [left, bottom, right, top] = inkBounds(native)
    for (const layout of ['composed', 'cells']) {
      const draw = async (input, exclude = []) => (await compose(input, '⿺' + outer + '首', {
        separate: true, fontStyle: style, layout, exclude,
      })).parts
      const [frame, inner] = await draw(src)
      expect(inner.origin).toBe('host 馗')
      const actual = normalizedOutline(inner.d)
      expect(actual.map(ring => ring.length)).toEqual(expected.map(ring => ring.length))
      for (let i = 0; i < actual.length; i++) {
        const error = Math.max(...actual[i].map((coordinate, j) => Math.abs(coordinate - expected[i][j])))
        expect(error).toBeLessThan(0.001)
      }
      const [x0, y0, x1, y1] = inkBounds(inner.d)
      expect(y1 - y0).toBeGreaterThan(priorHeight[layout] * 1.05)
      const nativeAspect = (top - bottom) / (right - left)
      expect(Math.abs((y1 - y0) / (x1 - x0) / nativeAspect - 1)).toBeLessThan(0.001)
      const mask = pathMask(frame.d, 256)
      expect(pathMask(inner.d, 256).some((ink, i) => ink && mask[i])).toBe(false)
      if (layout === 'cells') expect([frame.leaf, inner.leaf]).toEqual([0, 1])
      const [, fallback] = await draw(src, ['馗'])
      expect(fallback.d).not.toBe(inner.d)
      const [, unlabeled] = await draw(source(face, { 馗: { ...donors[face].馗, G: { ...record, ls: {} } } }))
      expect(unlabeled.d).toBe(fallback.d)
    }
  })
}

// Prior revision (cc86b525) inner ink measurements in a 1000-unit em. Compare centres
// separately from widths so a bigger drawing cannot stand in for a shift. The Sans sizes and the
// Regular 先 position are those of the bay beside the lifted stem.
it('positions 首 for the face and the silhouette of its hook', async () => {
  for (const [face, style, outer, x, y, w, h, changes] of [
    ['sans', 'sans', '先', 485.9, 185.1, 441.8, 607.4, ['up']],
    ['sans', 'sans', '亀', 481.5, 181.9, 458.2, 630.1, ['up']],
    ['serif', 'serif', '先', 476.2, 140.9, 461.5, 639.8, ['larger']],
    ['serif', 'serif', '龜', 477.2, 184.1, 461.5, 639.6, ['up']],
    ['fang', 'fangsong', '先', 455.2, 43.4, 438.7, 711.8, ['larger', 'right', 'down']],
    ['fang', 'fangsong', '亀', 457.4, 44.0, 484.5, 786.2, ['larger']],
    ['reg', 'regular', '先', 442.4, 46.9, 425.5, 771.1, ['unchanged']],
    ['reg', 'regular', '亀', 465.5, 42.0, 444.6, 805.8, ['left', 'up']],
    ['pen', 'pen-writing', '先', 453.5, 62.9, 445.3, 689.0, ['larger', 'down']],
    ['pen', 'pen-writing', '龜', 464.3, 70.2, 478.8, 740.8, ['lighter']],
  ]) {
    const { parts: [frame, inner] } = await compose(source(face), '⿺' + outer + '首', {
      fontStyle: style, separate: true, layout: 'composed',
    })
    expect(inner.origin).toBe('host 馗')
    const [left, bottom, right, top] = inkBounds(inner.d)
    const width = right - left, height = top - bottom
    const dx = (right + left) / 2 - (x + w / 2)
    const dy = ASCENT - (bottom + top) / 2 - (y + h / 2)
    const mask = pathMask(inner.d, 512), outline = pathMask(frame.d, 512)
    expect(mask.some((ink, i) => ink && outline[i])).toBe(false)
    expect(Math.abs(height / width - h / w)).toBeLessThan(0.005)
    if (changes.includes('up')) expect(dy).toBeLessThan(-2)
    if (changes.includes('down')) expect(dy).toBeGreaterThan(2)
    if (changes.includes('left')) expect(dx).toBeLessThan(-2)
    if (changes.includes('right')) expect(dx).toBeGreaterThan(2)
    if (changes.includes('larger')) expect(width).toBeGreaterThan(w + 2)
    else expect(Math.abs(width - w)).toBeLessThan(0.5)
    if (changes.includes('unchanged')) expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeLessThan(0.2)
    if (changes.includes('lighter')) {
      // Kureedo's prior 首 fills 29.6% of its own ink box.
      const density = mask.reduce((sum, ink) => sum + ink, 0) / (width * height * (512 / 1000) ** 2)
      expect(density).toBeLessThan(0.29)
    }
  }
})

it('seats non-counter hook operands via a narrow bay host cut or IDS expansion', async () => {
  // Narrow host cut of 羽 (aspect ~0.48) vs square standalone 羽 (aspect 1.0).
  const squareInner = character('羽', [
    [50, 50, 140, 850], [50, 760, 420, 850], [340, 50, 420, 850],
    [530, 50, 620, 850], [530, 760, 900, 850], [820, 50, 900, 850],
  ])
  const tallHost = character('翻', [
    [40, 40, 420, 860],
    [520, 40, 590, 860], [520, 790, 710, 860], [650, 40, 710, 860],
    [760, 40, 830, 860], [760, 790, 950, 860], [890, 40, 950, 860],
  ])
  const hostEntry = {
    h: '翻', op: '⿰', i: 1, r: 0,
    c: { k: [1, 2, 3, 4, 5, 6], b: [520, 40, 950, 860], fr: [0, 0, 1000, 1000] },
  }
  const input = {
    ...files,
    ...shards('g', Object.entries({
      ...donors.sans,
      羽: { ...squareInner, P: ['R'] },
      翻: tallHost,
    })),
    ...shards('p', [['R\t羽', [hostEntry]]]),
  }
  const withHost = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  const withoutHost = source('sans', { 羽: squareInner })

  const base = await compose(withoutHost, '⿺𡕚羽', { separate: true, fontStyle: 'sans' })
  const hosted = await compose(withHost, '⿺𡕚羽', { separate: true, fontStyle: 'sans' })
  const preview = await sketch(withHost, '⿺𡕚羽', { fontStyle: 'sans' })

  expect(hosted.parts[1].origin).toBe('host 翻')
  expect(hosted.parts[1].box[3]).toBeGreaterThan(base.parts[1].box[3] * 1.25)
  expect(preview.map(p => p.box)).toEqual(hosted.parts.map(p => p.box))
  const frameMask = pathMask(hosted.parts[0].d, 256)
  expect(pathMask(hosted.parts[1].d, 256).some((ink, i) => ink && frameMask[i])).toBe(false)

  // Without a bay host, a compound inner expands its IDS description into the tall bay.
  const topPart = character('亠', [[100, 100, 900, 220], [450, 220, 550, 800]])
  const botPart = character('允', [[150, 100, 850, 220], [150, 100, 250, 850], [750, 100, 850, 850]])
  const compound = { ...squareInner, s: '⿱亠允' }
  const expanded = await compose(source('sans', { 充: compound, 亠: topPart, 允: botPart }), '⿺𡕚充', {
    separate: true, fontStyle: 'sans',
  })
  const innerUnion = union(expanded.parts.slice(1).map(({ box: [x, y, w, h] }) => [x, y, x + w, y + h]))
  expect(innerUnion[3] - innerUnion[1]).toBeGreaterThan(base.parts[1].box[3] * 1.2)
})

it('seats the inner counter on a borrowed hook glyph', async () => {
  // A minimal export without the verified 儿 donor can still seat a fallback hook.
  const hook = { ...fangsongStrokes['乚'], P: ['⿺0'] }
  const counter = { G: riPieSixFaces.fangsong['日'], ink: 4000 }
  const input = {
    ...files,
    ...shards('g', Object.entries({ 乚: hook, 日: counter })),
  }
  const src = createSource(async k => input[k] === undefined ? null : new Uint8Array(Buffer.from(input[k])).buffer)
  const { parts } = await compose(src, '⿺乚日', { separate: true, fontStyle: 'fangsong' })
  expect(parts.map(p => p.origin)).toEqual(['enclosing 乚', 'glyph 日'])
  const [frame, inner] = parts
  expect(inner.box[3] / frame.box[3]).toBeGreaterThan(0.6)
  expect(inner.box[2] / frame.box[2]).toBeGreaterThan(0.5)
  const mask = pathMask(frame.d, 256)
  expect(pathMask(inner.d, 256).some((ink, i) => ink && mask[i])).toBe(false)
})

it('uses the verified FangSong 儿 stroke before the foreign fallback and preserves its outline', async () => {
  const src = source('fang', bareHooks.fangsong)
  await src.ready()
  await src.load(src.filesOf(['乚', '儿', '日']))
  const composer = new Composer(src.store(), { fontStyle: 'fangsong' })
  const native = composer.drawnGlyph('乚')
  expect(native.strokeSource).toBe('儿')
  const hook = hookFloor(native, true)
  expect(hook.part).toBe(native)
  expect(hook.room[0]).toBeLessThan(hookFloor(native).room[0])
  // The cache distinguishes the open stem from the compressed multi-stroke body.
  expect(hookFloor(native, true)).toBe(hook)
  expect(hookFloor(native).part).not.toBe(native)
  const frame = composer.hookFrame(['⿺', '乚', '日'], composer.face, false).parts[0]
  expect(frame.part.contours).toEqual(native.contours)
  const excludedDonor = new Composer(src.store(), { fontStyle: 'fangsong', exclude: ['儿'] })
  expect(excludedDonor.drawnGlyph('乚')).toBeNull()
  expect(excludedDonor.hookFrame(['⿺', '乚', '日'], composer.face, false).parts[0].part.contours)
    .toEqual(excludedDonor.borrowedGlyph('乚').contours)
  await expect(compose(src, '⿺乚日', { fontStyle: 'fangsong', exclude: ['乚'] })).rejects.toThrow('乚')
})

it('fills the bare hook bay and clears its native bend in every face and layout', async () => {
  for (const [fontStyle, records] of Object.entries(bareHooks)) {
    const src = source('sans', records)
    for (const layout of ['composed', 'cells']) {
      const { parts: [frame, inner] } = await compose(src, '⿺乚日', { fontStyle, layout, separate: true })
      expect(frame.origin).toBe('enclosing 乚')
      expect(inner.box[2] / frame.box[2]).toBeGreaterThan(0.4)
      expect(inner.box[3] / frame.box[3]).toBeGreaterThan(0.5)
      const mask = pathMask(frame.d, 512), contents = pathMask(inner.d, 512)
      expect(contents.some((ink, i) => ink && mask[i])).toBe(false)
      const x = Math.floor((inner.box[0] + inner.box[2] / 2) * 512 / 1000)
      let floor = 511, base = 511
      while (floor > 0 && !mask[floor * 512 + x]) floor--
      while (floor > 0 && mask[floor * 512 + x]) floor--
      while (base > 0 && !contents[base * 512 + x]) base--
      expect((floor - base) / (frame.box[3] * 512 / 1000)).toBeLessThan(0.23)
      expect(floor - base).toBeGreaterThan(0)
    }
  }
})

it('leaves multi-stroke hook frames unchanged by bare-stem seating', async () => {
  for (const [face, fontStyle, outer] of [
    ['sans', 'sans', '元'], ['sans', 'sans', '光'], ['sans', 'sans', '电'],
    ['pen', 'pen-writing', '見'], ['serif', 'serif', '見'],
  ]) {
    const src = source(face, bareHooks[fontStyle])
    const sequence = '⿺' + outer + '日', options = { fontStyle, separate: true }
    await compose(src, sequence, options)
    const before = new Composer(src.store(), { ...options, disableRules: ['bare-hook-layout', 'middle-canopy'] }).compose(sequence)
    const after = new Composer(src.store(), options).compose(sequence)
    expect(svgPath(after)).toBe(svgPath(before))
  }
})

it('keeps alternative bare-hook leaves readable and clear in all six faces', async () => {
  for (const [fontStyle, records] of Object.entries(bareHooks)) {
    const src = source('sans', { ...records, ...canopyHooks[fontStyle] })
    for (const leaf of ['口', '目', '木']) for (const layout of ['composed', 'cells']) {
      const { parts: [frame, inner] } = await compose(src, '⿺乚' + leaf, { fontStyle, layout, separate: true })
      expect(inner.box[2] / frame.box[2]).toBeGreaterThan(0.35)
      expect(inner.box[3] / frame.box[3]).toBeGreaterThan(0.35)
      const mask = pathMask(frame.d, 512), contents = pathMask(inner.d, 512)
      expect(contents.some((ink, i) => ink && mask[i])).toBe(false)
    }
  }
})

it('balances repeated columns beside a hook without changing the whole ink footprint', async () => {
  const sequence = '⿰⿱口口⿺乚日'
  for (const [fontStyle, records] of Object.entries(bareHooks)) {
    const src = source('sans', { ...records, ...canopyHooks[fontStyle] })
    await compose(src, sequence, { fontStyle })
    const draw = disableRules => new Composer(src.store(), { fontStyle, separate: true, disableRules }).compose(sequence)
    const after = draw([]), before = draw(['bare-hook-row'])
    const bounds = inkBounds(svgPath(after)), oldBounds = inkBounds(svgPath(before))
    for (let i = 0; i < 4; i++) expect(Math.abs(bounds[i] - oldBounds[i])).toBeLessThan(0.2)
    const left = after.filter(p => p.sharedFrame === 'bare-hook-row')
    expect(left).toHaveLength(2)
    expect(left[0].part).toBe(left[1].part)
    const leftBox = inkBounds(svgPath(left))
    expect((leftBox[2] - leftBox[0]) / (bounds[2] - bounds[0])).toBeGreaterThan(0.35)
    expect((leftBox[2] - leftBox[0]) / (bounds[2] - bounds[0])).toBeLessThan(0.41)
  }
})

it('keeps the native six-face canopy heads compact and the two 日 counters open', async () => {
  const sequence = '⿳⺈冖⿰𢑑⿺乚日'
  for (const [fontStyle, records] of Object.entries(bareHooks)) {
    const src = source('sans', { ...records, ...canopyHooks[fontStyle] })
    await compose(src, sequence, { fontStyle })
    const c = new Composer(src.store(), { fontStyle, separate: true, traceRules: true })
    const parts = c.compose(sequence), bounds = inkBounds(svgPath(parts))
    expect(c.ruleTrace.has('canopy-head')).toBe(true)
    expect(c.ruleTrace.has('bare-hook-row')).toBe(true)
    expect(c.ruleTrace.has('pen-canopy-weight')).toBe(fontStyle === 'pen-writing')
    const head = inkBounds(svgPath([parts[0]]))
    expect((head[2] - head[0]) / (bounds[2] - bounds[0])).toBeLessThan(0.55)
    expect((head[3] - head[1]) / (bounds[3] - bounds[1])).toBeGreaterThan(0.17)
    const inner = parts.at(-1), innerBounds = inkBounds(svgPath([inner]))
    const mask = pathMask(svgPath([inner]), 512), frame = parts.find(p => p.sharedFrame === 'bare-hook-layout')
    const x = Math.floor((innerBounds[0] + innerBounds[2]) * 0.256)
    const column = Array.from({ length: 512 }, (_, y) => mask[y * 512 + x]).join('')
    expect(column).toMatch(/1+0{2,}1+0{2,}1+/)
    const outer = pathMask(svgPath([frame]), 512)
    expect(mask.some((ink, i) => ink && outer[i])).toBe(false)
  }
})

const stackedHookRecords = {
  '⺈': character('⺈', [[100, 600, 900, 900]]),
  // The tall 852×264 donor aspect that narrows FangSong's middle canopy.
  '冖': character('冖', [[88, 159, 120, 423], [88, 390, 940, 423], [908, 159, 940, 423]]),
  '𢑑': character('𢑑', [[100, 0, 900, 70], [100, 300, 900, 370], [100, 600, 900, 670], [830, 0, 900, 670]]),
}

it('allocates canopy height from its donor aspect without taking space from the head', async () => {
  const src = source('sans', { ...bareHooks.fangsong, ...stackedHookRecords })
  await src.ready()
  await src.load(src.filesOf([...Object.keys(stackedHookRecords), '乚', '儿', '日']))
  const draw = disabled => {
    const c = new Composer(src.store(), { fontStyle: 'fangsong', disableRules: disabled ? ['middle-canopy'] : [] })
    c.host = (op, i, key) => key === '冖' ? { piece: partOf(stackedHookRecords.冖.G), record: { h: '冖', g: 0 } } : null
    c.ink = key => key === '冖' ? 1000 : key === '⺈' ? 1500 : 20000
    return { parts: c.shares('⿳', ['⺈', '冖', ['⿰', '𢑑', ['⿺', '乚', '日']]], c.face, true), face: c.face }
  }
  const before = draw(true), after = draw(false)
  const oldRoof = drawnBox(before.parts[1]), roof = drawnBox(after.parts[1])
  const width = after.face[2] - after.face[0]
  expect(oldRoof[2] - oldRoof[0]).toBeLessThan(width * 0.6)
  expect(roof[2] - roof[0]).toBeCloseTo(width, 6)
  expect((roof[2] - roof[0]) / (roof[3] - roof[1]) / (852 / 264)).toBeLessThanOrEqual(2.2)
  expect((roof[2] - roof[0]) / (roof[3] - roof[1]) / (852 / 264)).toBeGreaterThan(2.1)
  expect(drawnBox(after.parts[0])).toEqual(drawnBox(before.parts[0]))
  expect(drawnBox(after.parts[3])[1]).toBeCloseTo(drawnBox(before.parts[3])[1], 6)
})

it('preserves the complete stacked glyph footprint with a nested bare hook', async () => {
  const sequence = '⿳⺈冖⿰𢑑⿺乚日'
  for (const [fontStyle, records] of Object.entries(bareHooks)) {
    const src = source('sans', { ...records, ...stackedHookRecords })
    await compose(src, sequence, { fontStyle })
    for (const cells of [false, true]) {
      const draw = disableRules => {
        const c = new Composer(src.store(), { fontStyle, separate: true, disableRules })
        return cells ? c.cellLayout(c.parse(sequence)) : c.compose(sequence)
      }
      const before = inkBounds(svgPath(draw(['bare-hook-layout', 'middle-canopy'])))
      const revised = draw([]), after = inkBounds(svgPath(revised))
      for (let i = 0; i < 4; i++) expect(Math.abs(after[i] - before[i])).toBeLessThan(0.2)
      const frame = revised.find(p => p.origin === 'enclosing 乚'), inner = revised.at(-1)
      expect(inner.weight.some(Boolean)).toBe(true)
      const mask = pathMask(svgPath([frame]), 512)
      expect(pathMask(svgPath([inner]), 512).some((ink, i) => ink && mask[i])).toBe(false)
    }
  }
})

it('yields to native ⿺0 host cuts for non-dot hosts while keeping hookFrame for dot-only hosts', async () => {
  const src = source('sans', {})
  await compose(src, '⿺𡕚自', { fontStyle: 'sans' })
  const makeComposer = (hosts, hasCut = true) => {
    const c = new Composer(src.store(), { fontStyle: 'sans' })
    c.hosted = true
    c.hostsOf = (key, place) => key === '𡕚' && place === '⿺0' ? hosts : []
    c.cutOf = () => hasCut ? { box: [0, 0, 1000, 1000], contours: [] } : null
    return c
  }
  const node = ['⿺', '𡕚', '自']
  const region = [0, 0, 1000, 1000]
  // Real non-dot ⿺0 host cut: hookFrame yields so learned() can use the native host cut.
  expect(makeComposer([{ h: '規', ok: ['夫'] }]).hookFrame(node, region, true)).toBeNull()
  // Dot-only ⿺0 host cut (e.g. 尤 = ⿺尢丶): hookFrame still handles the enclosure.
  expect(makeComposer([{ h: '尤', ok: ['丶'] }]).hookFrame(node, region, true)).not.toBeNull()
  // Uncuttable host (cutOf returns null): hookFrame still handles the enclosure.
  expect(makeComposer([{ h: '規', ok: ['夫'] }], false).hookFrame(node, region, true)).not.toBeNull()
})

it('scales hook bodyShare down to widen the bay for denser inner operands and caches per share', () => {
  const points = Float64Array.from([0, 1000, 400, 1000, 400, 100, 890, 100, 960, 220, 1000, 5, 0, 0])
  const ops = Array.from({ length: points.length / 2 }, (_, i) => [i ? 'L' : 'M', 1, false])
  const glyph = { box: [0, 0, 1000, 1000], contours: [{ ops, light: points, heavy: points }] }
  const wideBody = hookFloor(glyph, false, 0.52)
  const compactBody = hookFloor(glyph, false, 0.40)
  expect(wideBody).not.toBeNull()
  expect(compactBody).not.toBeNull()
  expect(compactBody.room[0]).toBeLessThan(wideBody.room[0])
  expect(compactBody.room[2] - compactBody.room[0]).toBeGreaterThan(wideBody.room[2] - wideBody.room[0])
  expect(hookFloor(glyph, false, 0.40)).toBe(compactBody)
  expect(hookFloor(glyph, false, 0.52)).toBe(wideBody)
})

it('leaves the stems of a hook frame as pressed in a plain drawing', async () => {
  const ink = async plain => {
    const { parts } = await compose(source('pen'), '⿺見自', { fontStyle: 'pen-writing', separate: true, plain })
    return pathMask(parts[0].d, 512).reduce((sum, value) => sum + value, 0)
  }
  // Ink of the frame pressed and never lifted, on a 512-pixel em.
  expect(Math.abs(await ink(true) - 32546)).toBeLessThan(50)
  expect(await ink(false)).toBeGreaterThan(34000)
})

it('cuts the frame and the bay from the native enclosure with the most room', () => {
  // A bar, two legs and a floor, then the bars of the part inside.
  const frame = [[40, 640, 420, 720], [100, 0, 170, 640], [280, 60, 350, 640], [280, 0, 960, 70]]
  const small = [[560, 200, 860, 260], [680, 200, 740, 700]], wide = [[380, 110, 930, 180], [620, 110, 690, 820]]
  const glyphs = Object.fromEntries([['small', small], ['wide', wide], ['bare', []]]
    .map(([name, inner]) => [name, partOf(character('', [...frame, ...inner]).G)]))
  const cut = (/** @type {string[]} */ names, merged = false) => Composer.prototype.cutSweptFrame.call(
    { glyph: h => glyphs[h], ink: () => 1, face: [0, 0, 1000, 1000] },
    glyphs.bare, names.map(h => ({ h })), [0, 0, 1000, 1000], true, 0.30, merged)
  const { parts: [part], room } = cut(['small', 'wide'])
  expect(part.origin).toBe('host wide')
  expect(part.part.contours).toHaveLength(frame.length)
  expect(room.map(Math.round)).toEqual([380, 110, 930, 820])
  expect(cut(['bare'])).toBeNull()
  // A host that draws the bar and one leg joined to the floor has fewer contours than the frame alone.
  const joined = [[100, 0, 170, 640], [280, 0, 960, 70]]
  glyphs.joined = partOf(character('', [...joined, ...wide]).G)
  expect(cut(['joined'])).toBeNull()
  expect(cut(['joined'], true).room.map(Math.round)).toEqual([380, 110, 930, 820])
  // A curved counter stays with the frame stroke around it, even past the frame's left edge.
  const contour = (/** @type {number[]} */ light) => ({ ...glyphs.bare.contours[0], light, heavy: light })
  const bare = glyphs.bare
  glyphs.countered = { ...bare, box: [0, 0, 1000, 1000], contours: [
    contour([0, 0, 1000, 0, 1000, 100, 100, 100, 100, 500, 500, 500, 500, 1000, 0, 1000]),
    contour([350, 600, 350, 900, 600, 750, 350, 600]), contour([600, 400, 900, 400, 900, 900, 600, 900])] }
  const countered = cut(['countered'], true)
  expect(countered.parts[0].part.contours).toHaveLength(2)
  expect(countered.room.map(Math.round)).toEqual([600, 400, 900, 900])
  // A host is passed over where strokes of the part inside stand in for the frame's missing ones.
  glyphs.few = partOf(character('', [...joined, [380, 110, 420, 180], [530, 110, 570, 300], [750, 110, 900, 820]]).G)
  expect(cut(['few'], true)).toBeNull()
  // A dot over the frame's bar is the frame's, though it starts right of the others.
  glyphs.dotted = partOf(character('', [[100, 0, 170, 640], [40, 640, 460, 720], [350, 740, 420, 800], [280, 0, 960, 70], [560, 110, 930, 180], [700, 110, 760, 820]]).G)
  glyphs.bare = partOf(character('', [...frame, [60, 740, 120, 800], [200, 740, 260, 800], [350, 740, 420, 800]]).G)
  const dotted = cut(['dotted'], true)
  expect(dotted.parts[0].part.contours).toHaveLength(4)
  expect(dotted.room.map(Math.round)).toEqual([560, 110, 930, 820])
  glyphs.bare = bare
  // One whose bar runs on over the bay is joined to the part inside too.
  glyphs.fused = partOf(character('', [[40, 640, 800, 720], ...frame.slice(1), ...wide]).G)
  expect(cut(['fused'], true)).toBeNull()
})

it('frames an encoded character drawn in parts from its own drawing, and leaves a dot alone', async () => {
  const src = source('sans', {})
  await compose(src, '⿺𡕚自', { fontStyle: 'sans' })
  const tried = [], frame = { parts: [], room: [300, 100, 900, 900] }
  const composer = (/** @type {boolean} */ separate, inner = '自') => {
    tried.length = 0
    const c = new Composer(src.store(), { fontStyle: 'sans', separate })
    c.hosted = true
    c.hostsOf = () => [{ h: '甲', ok: ['夫'] }, { h: '乙', ok: ['夫'] }, { h: '丙', ok: ['自'] }]
    c.cutOf = () => null
    c.bySequence = key => key === `⿺𡕚${inner}` ? '丙' : undefined
    c.cutSweptFrame = (_, [host]) => { tried.push(host.h); return frame }
    c.seatInNativeBay = () => ({ room: frame.room })
    return c
  }
  const hooked = (/** @type {boolean} */ separate, inner = '自') =>
    composer(separate, inner).hookFrame(['⿺', '𡕚', inner], [0, 0, 1000, 1000], true)
  expect(hooked(true).room).toEqual(frame.room)
  expect(tried).toEqual(['丙'])
  // Drawn whole, the character needs no frame; the dot of 尤 has no bay to fill.
  expect(hooked(false)).toBeNull()
  expect(hooked(true, '丶')).toBeNull()
  // The boxes shown ahead of the drawing are those of its parts.
  expect(composer(false).sketched('⿺𡕚自').at(-1).box).toEqual(frame.room)
})

it('stackedHookPart defaults to even vertical seats when multiple tops omit seats', async () => {
  const { stackedHookPart } = await import('../src/stacked-hook.js')
  const topA = partOf(character('', [[0, 0, 400, 400]]).G)
  const topB = partOf(character('', [[0, 0, 400, 400]]).G)
  const base = partOf(character('', [[0, 0, 80, 1000], [0, 0, 1000, 80]]).G)
  const part = stackedHookPart([topA, topB], base)
  expect(part).not.toBeNull()
  expect(part.contours).toHaveLength(4)
  const boxA = pointsBox(part.contours[0].light)
  const boxB = pointsBox(part.contours[1].light)
  expect(boxA[1]).toBeGreaterThan(boxB[1])
})
