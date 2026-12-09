import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { BOAT_VERTICAL_KEY, boatVerticalDonors, findTwoDotBoatContours } from '../src/boat-vertical.js'
import { fill, mapped, partOf, pointsBox, rings } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

function rectGlyph(boxes, v = 1) {
  const b = [
    Math.min(...boxes.map(x => x[0])),
    Math.min(...boxes.map(x => x[1])),
    Math.max(...boxes.map(x => x[2])),
    Math.max(...boxes.map(x => x[3])),
  ]
  const p = boxes.map(([x0, y0, x1, y1]) => {
    const pts = Int16Array.from([x0, y0, x1, y0, x1, y1, x0, y1].map(n => Math.round(n * 4)))
    const light = Buffer.from(pts.buffer).toString('base64')
    const zero = Buffer.from(new Int16Array(8).buffer).toString('base64')
    return ['MLLL', light, zero]
  })
  return { b, p, v }
}

// Hollow boat contour polygon with left/right legs, crossbar, and a bottom return hook
// intruding up to y=40 across x=470..680 (mirroring TW-Kai / Zhuque FangSong 舟).
function hollowBoatGlyph(xScale = 1, xShift = 0, v = 1, yScale = 1, yShift = 0) {
  const sx = x => Math.round(x * xScale + xShift)
  const sy = y => Math.round(y * yScale + yShift)
  const boxes = [
    [sx(120), sy(-98), sx(210), sy(760)], // left wall
    [sx(740), sy(-98), sx(830), sy(760)], // right wall
    [sx(78), sy(310), sx(925), sy(375)], // crossbar
    [sx(210), sy(650), sx(740), sy(730)], // top roof bar
    [sx(440), sy(690), sx(540), sy(806)], // top tick
    [sx(470), sy(-60), sx(740), sy(40)], // bottom return hook intruding under center x
    [sx(390), sy(351), sx(624), sy(609)], // upper window counter hole box
    [sx(429), sy(408), sx(556), sy(527)], // upper dot 丶 (index 7)
    [sx(426), sy(134), sx(560), sy(260)], // lower dot 丶 (index 8)
  ]
  return rectGlyph(boxes, v)
}

// Synthetic vertical-stroke 舟 matching Noto Sans / Source Han Serif geometry:
// lower interior stroke is tall (h/bh = 0.33, h/w = 4.1).
const verticalBoatBoxes = [
  [35, -83, 950, 843], // outer frame
  [383, 419, 613, 619], // upper dot 丶
  [455, -10, 530, 296], // lower vertical 丨
]

const verticalBarBoxes = [[450, -27, 563, 794]]

function makeStore(records, identities = {}, hostsByKey = {}) {
  return {
    manifest: { constants, style: 'regular', face: constants.face, stem: constants.stem, rooms: {} },
    missing: new Set(),
    layout: null,
    rec: key => records[key] ?? null,
    hosts: (key, place) => hostsByKey[`${key}:${place}`] ?? [],
    places: key => Object.keys(hostsByKey).filter(k => k.startsWith(`${key}:`)).map(k => k.split(':')[1]),
    identity: key => identities[key] ?? records[key] ?? null,
    kin: () => null,
  }
}

describe('boat vertical stroke for ⿻𠔾⿱丶丨', () => {
  it('lists 舟 and 丨 as donors only for ⿻𠔾⿱丶丨', () => {
    expect(boatVerticalDonors(BOAT_VERTICAL_KEY)).toEqual(['舟', '丨'])
    expect(boatVerticalDonors('舟')).toEqual([])
    expect(boatVerticalDonors('⿻𠔾⿱丶丶')).toEqual([])
  })

  it('detects the detached lower and upper dots only in two-dot 舟 glyphs', () => {
    const twoDot = findTwoDotBoatContours(partOf(hollowBoatGlyph()))
    expect(twoDot).not.toBeNull()
    expect(twoDot.lowerDotIndex).toBe(8)
    expect(twoDot.upperDotIndex).toBe(7)

    const vertical = findTwoDotBoatContours(partOf(rectGlyph(verticalBoatBoxes, 1)))
    expect(vertical).toBeNull()

    // Narrow L host with a wide slanted lower dot (w/bw = 0.32, as in Noto Sans 舠) must still be
    // recognized as two-dot so pickBoatSource skips it in favour of a vertical-stroke host like 舡.
    const sansDaoBoxes = [
      [35, -81, 478, 845],
      [236, 450, 361, 614],
      [234, 132, 373, 308], // w=139, bw=443 -> w/bw=0.314, h/w=1.27
    ]
    const sansDao = findTwoDotBoatContours(partOf(rectGlyph(sansDaoBoxes, 1)))
    expect(sansDao).not.toBeNull()
    expect(sansDao.lowerDotIndex).toBe(2)
  })

  it('replaces the lower dot with a clear non-overlapping native 丨 and exposes three editable leaves', () => {
    const boatG = hollowBoatGlyph()
    const records = {
      '舟': { G: boatG, s: BOAT_VERTICAL_KEY, o: boatG.p.length, ink: 4000 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
    }
    const identities = {
      [BOAT_VERTICAL_KEY]: { e: '舟' },
      '舟': { s: BOAT_VERTICAL_KEY },
    }
    const store = makeStore(records, identities)

    const whole = new Composer(store, { fontStyle: 'regular' }).compose(BOAT_VERTICAL_KEY)
    expect(whole.map(p => p.origin)).toEqual(['glyph 舟', 'glyph 舟', 'glyph 丨'])
    // The placed 丨 must be a vertical stroke clearing both crossbar and return hook (0% overlap).
    const barTarget = whole[2].target
    expect((barTarget[3] - barTarget[1]) / (barTarget[2] - barTarget[0])).toBeGreaterThan(2.0)
    const frameOnly = whole[0].part.contours.slice(0, 6) // exclude synthetic counter box for overlap check
    const frameMask = fill(rings(frameOnly, frameOnly.map(c => c.light), 4), 128, barTarget)
    // Verify the substituted 丨 stays strictly above the return hook (y=40) and below the crossbar (y=310).
    expect(barTarget[1]).toBeGreaterThan(40)
    expect(barTarget[3]).toBeLessThan(310)
    expect(frameMask.some(Boolean)).toBe(false)
    expect(whole[0].part.contours.length).toBe(boatG.p.length - 2)
    expect(whole[1].part.contours.length).toBe(1)

    const separated = new Composer(store, { fontStyle: 'regular', separate: true }).compose(BOAT_VERTICAL_KEY)
    expect(separated.map(p => p.leaf)).toEqual([0, 1, 2])
    const leaves = new Composer(store, { fontStyle: 'regular' }).sketch(BOAT_VERTICAL_KEY)
    expect(leaves.length).toBe(3)

    // Plain 舟 stays untouched with all original contours.
    const plainBoat = new Composer(store, { fontStyle: 'regular' }).compose('舟')
    expect(plainBoat.map(p => p.origin)).toEqual(['glyph 舟'])
    expect(plainBoat[0].part.contours.length).toBe(boatG.p.length)
  })

  it('leaves faces whose native 舟 already draws 丨 unchanged', () => {
    const records = {
      '舟': { G: rectGlyph(verticalBoatBoxes, 1), s: BOAT_VERTICAL_KEY, o: 3, ink: 4000 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
    }
    const identities = {
      [BOAT_VERTICAL_KEY]: { e: '舟' },
      '舟': { s: BOAT_VERTICAL_KEY },
    }
    const parts = new Composer(makeStore(records, identities), { fontStyle: 'sans' }).compose(BOAT_VERTICAL_KEY)
    expect(parts.map(p => p.origin)).toEqual(['glyph 舟'])
    expect(parts[0].part.contours.length).toBe(3)
  })

  it('uses a narrow native L host cut inside ⿰ compounds to preserve full compound height', () => {
    const boatG = hollowBoatGlyph()
    const narrowBoatG = hollowBoatGlyph(0.48, 20)
    const records = {
      '舟': { G: boatG, s: BOAT_VERTICAL_KEY, o: boatG.p.length, ink: 4000 },
      '舠': { G: narrowBoatG, s: '⿰舟刀', o: narrowBoatG.p.length, ink: 4500 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
      '工': { G: rectGlyph([[100, -50, 900, 60], [450, -50, 550, 760], [100, 660, 900, 760]], 1), o: 3, ink: 2500 },
      '舡': { G: rectGlyph([[50, -98, 950, 806]], 1), s: '⿰舟工', o: 1, ink: 6500 },
    }
    const identities = {
      [BOAT_VERTICAL_KEY]: { e: '舟' },
      '舟': { s: BOAT_VERTICAL_KEY },
      '⿰舟工': { e: '舡' },
      '舡': { s: '⿰舟工' },
    }
    const hostsL = [
      { h: '舠', op: '⿰', r: 1, k: narrowBoatG.p.map((_, i) => i), b: narrowBoatG.b, v: 1, j: 1, d: 0, wh: 1, si: 2000, ok: ['刀'] },
    ]
    const store = makeStore(records, identities, { '舟:L': hostsL })
    const parts = new Composer(store, { fontStyle: 'regular' }).compose(`⿰${BOAT_VERTICAL_KEY}工`)
    expect(parts.map(p => p.origin)).toEqual(['host 舠', 'host 舠', 'glyph 丨', 'glyph 工'])
    // Full height is preserved (not shrunk by STRETCH cap on square standalone 舟).
    const frameBox = parts[0].target
    const nativeH = new Composer(store, { fontStyle: 'regular' }).compose('舡')[0].target
    expect(frameBox[3] - frameBox[1]).toBeGreaterThan((nativeH[3] - nativeH[1]) * 0.92)
    // The vertical stroke stays inside the left operand's horizontal band.
    const barBox = parts[2].target
    expect(barBox[0]).toBeGreaterThan(frameBox[0])
    expect(barBox[2]).toBeLessThan(frameBox[2])
  })

  it('replaces the lower dot in a two-dot T host (盘) even when standalone 舟 already draws 丨', () => {
    const flatTwoDotBoat = hollowBoatGlyph(1, 0, 1, 0.65, 320)
    const records = {
      '舟': { G: rectGlyph(verticalBoatBoxes, 1), s: BOAT_VERTICAL_KEY, o: 3, ink: 4000 },
      '盘': { G: flatTwoDotBoat, s: '⿱舟皿', o: flatTwoDotBoat.p.length, ink: 6500 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
      '皿': { G: rectGlyph([[100, -50, 900, 260]], 1), o: 1, ink: 2500 },
    }
    const identities = {
      [BOAT_VERTICAL_KEY]: { e: '舟' },
      '舟': { s: BOAT_VERTICAL_KEY },
      '⿱舟皿': { e: '盘' },
      '盘': { s: '⿱舟皿' },
    }
    const hostsT = [
      { h: '盘', op: '⿱', r: 1, k: flatTwoDotBoat.p.map((_, i) => i), b: flatTwoDotBoat.b, v: 1, j: 0, d: 0, wh: 1, si: 2500, ok: ['皿'] },
    ]
    const store = makeStore(records, identities, { '舟:T': hostsT })
    const parts = new Composer(store, { fontStyle: 'sans' }).compose(`⿱${BOAT_VERTICAL_KEY}皿`)
    expect(parts.map(p => p.origin)).toEqual(['host 盘', 'host 盘', 'glyph 丨', 'glyph 皿'])
    const barTarget = parts[2].target
    const frameTarget = parts[0].target
    const origDotHeight = ((260 - 134) * 0.65) / (flatTwoDotBoat.b[3] - flatTwoDotBoat.b[1]) * (frameTarget[3] - frameTarget[1])
    expect(barTarget[3] - barTarget[1]).toBeGreaterThan(origDotHeight * 1.4)
    expect(barTarget[0]).toBeGreaterThan(frameTarget[0])
    expect(barTarget[2]).toBeLessThan(frameTarget[2])
  })

  it('respects donor exclusions and non-native donor glyphs', () => {
    const boatG = hollowBoatGlyph(1, 0, 0)
    const fallbackRecords = {
      '舟': { G: boatG, s: BOAT_VERTICAL_KEY, o: boatG.p.length, ink: 4000 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
      '𠔾': { G: rectGlyph([[100, 0, 900, 800]], 0), o: 1, ink: 3000 },
      '丶': { G: rectGlyph([[440, 440, 560, 560]], 1), o: 1, ink: 500 },
    }
    const identities = { [BOAT_VERTICAL_KEY]: { e: '舟' } }
    // Non-native 舟 (v=0) does not trigger surgical replacement.
    const nonNative = new Composer(makeStore(fallbackRecords, identities), { fontStyle: 'regular' }).compose(BOAT_VERTICAL_KEY)
    expect(nonNative.map(p => p.origin)).toEqual(['glyph 舟'])

    // Excluding 丨 falls back to ordinary composition rather than using 丨 surgically.
    const nativeBoatG = hollowBoatGlyph(1, 0, 1)
    const nativeRecords = { ...fallbackRecords, '舟': { G: nativeBoatG, s: BOAT_VERTICAL_KEY, o: nativeBoatG.p.length, ink: 4000 } }
    const exclBar = new Composer(makeStore(nativeRecords, identities), { fontStyle: 'regular', exclude: ['丨'] })
    expect(exclBar.identity(BOAT_VERTICAL_KEY)).toEqual({ e: '舟' })
    const exclBoat = new Composer(makeStore(nativeRecords, identities), { fontStyle: 'regular', exclude: ['舟'] })
    expect(exclBoat.compose(BOAT_VERTICAL_KEY).map(p => p.origin)).not.toContain('glyph 舟')
    expect(pointsBox(partOf(nativeRecords['舟'].G).contours[8].light)[1]).toBe(134)
  })

  it('keeps the substituted 丨 strictly below the crossbar even in a tight corridor', () => {
    const tightBoxes = [
      [120, -98, 210, 760], // left wall
      [740, -98, 830, 760], // right wall
      [78, 210, 925, 275], // unusually low crossbar
      [210, 650, 740, 730], // top roof bar
      [440, 690, 540, 806], // top tick
      [470, -60, 740, 90], // high return hook leaving a tight 120-unit corridor (90..210)
      [390, 351, 624, 609], // upper counter hole
      [429, 408, 556, 527], // upper dot
      [426, 120, 560, 195], // lower dot inside tight corridor
    ]
    const boatG = rectGlyph(tightBoxes, 1)
    const records = {
      '舟': { G: boatG, s: BOAT_VERTICAL_KEY, o: boatG.p.length, ink: 4000 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
    }
    const parts = new Composer(makeStore(records, { [BOAT_VERTICAL_KEY]: { e: '舟' } }), { fontStyle: 'regular' }).compose(BOAT_VERTICAL_KEY)
    const barTarget = parts[2].target
    const corridor = mapped([0, 90, 0, 210], boatG.b, parts[0].target)
    // Must stay strictly below the crossbar underside and above the return hook in target coordinates.
    expect(barTarget[3]).toBeLessThan(corridor[3])
    expect(barTarget[1]).toBeGreaterThan(corridor[1])
  })

  it('balances low-dot corridors (Woodblock 舠) and joins crossbar in pen-writing two-dot 盘', () => {
    const boatG = hollowBoatGlyph()
    // Two-dot L host whose lower dot sits low in a tall corridor (like Woodblock 舠).
    const lowDotHost = rectGlyph([
      [60, -120, 110, 880],
      [390, -120, 440, 880],
      [40, 400, 490, 465],
      [110, 740, 390, 820],
      [230, 780, 280, 880],
      [210, -80, 390, 10],
      [190, 470, 340, 710],
      [225, 510, 305, 640],
      [220, 140, 310, 300], // low-hanging lower dot well below crossbar at 400
    ], 1)
    const records = {
      '舟': { G: boatG, s: BOAT_VERTICAL_KEY, o: boatG.p.length, ink: 4000 },
      '舠': { G: lowDotHost, s: '⿰舟刀', o: lowDotHost.p.length, ink: 4500 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
      '工': { G: rectGlyph([[100, -50, 900, 60], [450, -50, 550, 760], [100, 660, 900, 760]], 1), o: 3, ink: 2500 },
    }
    const hostsL = [
      { h: '舠', op: '⿰', r: 1, k: lowDotHost.p.map((_, i) => i), b: lowDotHost.b, v: 1, j: 1, d: 0, wh: 1, si: 2000, ok: ['刀'] },
    ]
    const store = makeStore(records, { [BOAT_VERTICAL_KEY]: { e: '舟' } }, { '舟:L': hostsL })
    const parts = new Composer(store, { fontStyle: 'woodblock' }).compose(`⿰${BOAT_VERTICAL_KEY}工`)
    expect(parts.map(p => p.origin)).toEqual(['host 舠', 'host 舠', 'glyph 丨', 'glyph 工'])
    const corridor = mapped([0, 10, 0, 400], lowDotHost.b, parts[0].target)
    const barTarget = parts[2].target
    const topGap = corridor[3] - barTarget[3]
    const botGap = barTarget[1] - corridor[1]
    expect(topGap).toBeGreaterThan(20)
    expect(botGap).toBeGreaterThan(20)
    expect(topGap).toBeLessThan(botGap * 1.4)
    expect(botGap).toBeLessThan(topGap * 1.8)

    // In pen-writing whose native 舟 already draws a crossbar-joined 丨, two-dot T host 盘
    // connects its substituted 丨 up into the crossbar while staying above the bottom hook.
    const flatTwoDotBoat = hollowBoatGlyph(1, 0, 1, 0.65, 320)
    const penRecords = {
      '舟': { G: rectGlyph(verticalBoatBoxes, 1), s: BOAT_VERTICAL_KEY, o: 3, ink: 4000 },
      '盘': { G: flatTwoDotBoat, s: '⿱舟皿', o: flatTwoDotBoat.p.length, ink: 6500 },
      '丨': { G: rectGlyph(verticalBarBoxes, 1), o: 1, ink: 1000 },
      '皿': { G: rectGlyph([[100, -50, 900, 260]], 1), o: 1, ink: 2500 },
    }
    const penStore = makeStore(penRecords, { [BOAT_VERTICAL_KEY]: { e: '舟' } }, {
      '舟:T': [{ h: '盘', op: '⿱', r: 1, k: flatTwoDotBoat.p.map((_, i) => i), b: flatTwoDotBoat.b, v: 1, j: 0, d: 0, wh: 1, si: 2500, ok: ['皿'] }],
    })
    const penParts = new Composer(penStore, { fontStyle: 'pen-writing' }).compose(`⿱${BOAT_VERTICAL_KEY}皿`)
    const penCorridor = mapped([0, 320 + 28 * 0.65, 0, 320 + 275 * 0.65], flatTwoDotBoat.b, penParts[0].target)
    expect(penParts[2].target[3]).toBeGreaterThanOrEqual(penCorridor[3])
    expect(penParts[2].target[1]).toBeGreaterThan(penCorridor[1])
  })
})
