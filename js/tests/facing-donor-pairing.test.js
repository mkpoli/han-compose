import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import { makePart, placed } from '../src/geometry.js'

function part(...rects) {
  const contours = rects.map(([x0, y0, x1, y1]) => {
    const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
    return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light }
  })
  return makePart(contours)
}

function mockComposer({ style = 'serif', ownChars = new Set(), glyphs = {}, missing = new Set() } = {}) {
  const data = {
    manifest: {
      constants: { ...constants, FACING_LEAST: [8, 4] },
      style,
      face: [0, -120, 1000, 880],
    },
    missing,
    rec: () => null,
    hosts: () => [],
    places: () => [],
  }
  const c = new Composer(data, { fontStyle: style })
  c.ink = () => 10
  c.own = ch => ownChars.has(ch)
  c.glyph = ch => glyphs[ch] ?? null
  c.forced = () => false
  return c
}

it('re-pairs a pinching left donor to a compact higher-compatibility alternative', () => {
  const flaredLeft = part([40, 0, 340, 800], [340, 0, 440, 80])
  const compactLeft = part([40, 0, 360, 800])
  const right = part([460, 0, 960, 800], [390, 0, 460, 80])
  const boxes = [[40, 0, 440, 800], [390, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']) })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: flaredLeft }],
       [0.35, { record: { h: '乙', v: 1, wh: 0 }, piece: compactLeft }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(flaredLeft, flaredLeft.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['魚', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 乙')
  expect(groups[1][0].origin).toBe('learned 丙')
})

it('skips candidate search when the top pair is already unpushed and tight', () => {
  const left0 = part([40, 0, 390, 800])
  const right = part([445, 0, 960, 800])
  const boxes = [[40, 0, 390, 800], [445, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '丙']) })
  let calls = 0
  c.ranked = () => { calls++; return [] }

  const groups = [
    [placed(left0, left0.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['木', '公'], boxes, groups, null)
  expect(calls).toBe(0)
  expect(groups[0][0].origin).toBe('learned 甲')
})

it('never downgrades an own-font donor to a foreign fallback host', () => {
  const flaredOwn = part([40, 0, 340, 800], [340, 0, 440, 80])
  const compactForeign = part([40, 0, 360, 800])
  const right = part([460, 0, 960, 800], [390, 0, 460, 80])
  const boxes = [[40, 0, 440, 800], [390, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '丙']) })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: flaredOwn }],
       [0.20, { record: { h: '乙', v: 0, wh: 0 }, piece: compactForeign }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(flaredOwn, flaredOwn.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['魚', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 甲')
})

it('considers the right operand bare glyph when right hosts are sparse and overhanging', () => {
  const left = part([40, 0, 370, 800], [370, 700, 440, 780])
  const overhangingHost = part([460, 0, 960, 800], [350, 700, 460, 780])
  const cleanGlyph = part([420, 0, 960, 800])
  const boxes = [[40, 0, 440, 800], [350, 0, 960, 800]]

  const c = mockComposer({ style: 'fangsong', ownChars: new Set(['甲', '乙', '恵']), glyphs: { 恵: cleanGlyph } })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: left }]]
    : [[0.20, { record: { h: '乙', v: 1, wh: 0 }, piece: overhangingHost }]]

  const groups = [
    [placed(left, left.box, boxes[0], 10, 'learned 甲')],
    [placed(overhangingHost, overhangingHost.box, boxes[1], 10, 'learned 乙')],
  ]
  c.pairHorizontalDonors(['石', '恵'], boxes, groups, null)
  expect(groups[1][0].origin).toBe('glyph 恵')
})

it('waits without mutating groups when loading candidate pieces triggers missing shards', () => {
  const flaredLeft = part([40, 0, 340, 800], [340, 0, 440, 80])
  const right = part([460, 0, 960, 800], [390, 0, 460, 80])
  const boxes = [[40, 0, 440, 800], [390, 0, 960, 800]]

  const missing = new Set()
  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']), missing })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: flaredLeft }],
       [0.35, { record: { h: '乙', v: 1, wh: 0 }, get piece() { missing.add('outlines/eth.json.gz'); return makePart([], [40, 0, 360, 800]) } }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(flaredLeft, flaredLeft.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['魚', '惠'], boxes, groups, null)
  expect(missing.has('outlines/eth.json.gz')).toBe(true)
  expect(groups[0][0].origin).toBe('learned 甲')

  // Once the missing shard is loaded, the retry selects the compact donor cleanly.
  missing.clear()
  const compactLeft = part([40, 0, 360, 800])
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: flaredLeft }],
       [0.35, { record: { h: '乙', v: 1, wh: 0 }, piece: compactLeft }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]
  c.pairHorizontalDonors(['魚', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 乙')
})

it('clamps lower-ranked score delta at zero so exact-tier #0 never loses to identical contours', () => {
  const left = part([40, 0, 340, 800], [340, 0, 440, 80])
  const right = part([460, 0, 960, 800], [390, 0, 460, 80])
  const boxes = [[40, 0, 440, 800], [390, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']) })
  c.ranked = (_op, i) => i === 0
    ? [[0.80, { record: { h: '甲', v: 1, wh: 0 }, piece: left }],
       [0.50, { record: { h: '乙', v: 1, wh: 0 }, piece: left }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(left, left.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['魚', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 甲')
})

it('applies pieceFor contour adjustments to replacement donors', () => {
  const flaredLeft = part([40, 0, 340, 800], [340, 0, 440, 80])
  const altLeft = part([40, 0, 340, 800], [40, 0, 360, 40], [40, 380, 360, 420], [40, 760, 360, 800])
  const right = part([460, 0, 960, 800], [390, 0, 460, 80])
  const boxes = [[40, 0, 440, 800], [390, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']) })
  let calledWith = null
  const origPieceFor = c.pieceFor.bind(c)
  c.pieceFor = (child, piece) => {
    if (piece === altLeft) calledWith = child
    return origPieceFor(child, piece)
  }
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: flaredLeft }],
       [0.35, { record: { h: '乙', v: 1, wh: 0 }, piece: altLeft }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(flaredLeft, flaredLeft.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['丑', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 乙')
  expect(calledWith).toBe('丑')
})

it('triggers search on large collision pushes even when post-p10 is below the broad target', () => {
  const colliding = part([40, 0, 380, 800], [380, 0, 470, 50])
  const clean = part([40, 0, 410, 800])
  const right = part([460, 0, 960, 800], [425, 0, 460, 50])
  const boxes = [[40, 0, 470, 800], [425, 0, 960, 800]]

  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']), style: 'fangsong' })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: colliding }],
       [0.25, { record: { h: '乙', v: 1, wh: 0 }, piece: clean }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(colliding, colliding.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['鳥', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 乙')
})

it('rejects candidates whose simulated minimum gap remains overlapping after capped squeeze', () => {
  const left = part([40, 0, 200, 800], [200, 720, 440, 800])
  const right = part([650, 0, 960, 800], [260, 0, 650, 80])
  const overlappingAlt = part([40, 0, 440, 800])
  const boxes = [left.box, right.box]

  const c = mockComposer({ ownChars: new Set(['甲', '乙', '丙']) })
  c.ranked = (_op, i) => i === 0
    ? [[0.10, { record: { h: '甲', v: 1, wh: 0 }, piece: left }],
       [0.15, { record: { h: '乙', v: 1, wh: 0 }, piece: overlappingAlt }]]
    : [[0.10, { record: { h: '丙', v: 1, wh: 0 }, piece: right }]]

  const groups = [
    [placed(left, left.box, boxes[0], 10, 'learned 甲')],
    [placed(right, right.box, boxes[1], 10, 'learned 丙')],
  ]
  c.pairHorizontalDonors(['鳥', '惠'], boxes, groups, null)
  expect(groups[0][0].origin).toBe('learned 甲')
})
