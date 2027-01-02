// The components whose font cut draws a stroke wrong: each correction is named by the description
// and tied to the outlines it was read against, so these tests exercise the correction itself on
// the shapes it was written for, and the guard that leaves another export's drawing alone.
import { describe, expect, it } from 'bun:test'
import { baMiWuSources, geFrameDonors, geFrameParts, eulSources, nativeEulParts, COMPONENT_FIXES, INCOME_IDS, WEALTH_IDS, clippedAbove, componentFix, dotIn, incomeBoxes, moOverlayBoxes, respanned, wealthBoxes, withoutContours, woodblockGeParts, woodblockGeSources } from 'han-compose/component-fixes'
import { Composer, designedSources } from 'han-compose/compose'
import cuanForms from '../src/cuan-forms.json' with { type: 'json' }
import { compose } from 'han-compose/loader'
import { drawnBox, drawnContours, svgPath, fill, groupRings, makePart, mapped, partOf, placed, pointsBox, union } from 'han-compose/geometry'
import { character, constants as smallConstants, layout as smallLayout, shards } from './fixtures/small-export.js'
import { sourceOver } from './support.js'
import zhou from './fixtures/zhou-miao.json' with { type: 'json' }
import gongRecord from './fixtures/fangsong-gong.json' with { type: 'json' }
import kuruma from './fixtures/kuruma-to.json' with { type: 'json' }
import regularBirdHost from './fixtures/regular-bird-host.json' with { type: 'json' }
import huKnife from './fixtures/regular-hu-knife.json' with { type: 'json' }
import riPieSixFaces from './fixtures/ri-pie-six-faces.json' with { type: 'json' }
import { outlineDigest } from 'han-compose/sha256'
import eulFixture from './fixtures/eul-final.json' with { type: 'json' }
import geRecords from './fixtures/ge-frames.json' with { type: 'json' }
import baMiWuSixFaces from './fixtures/ba-mi-wu-six-faces.json' with { type: 'json' }
import woodblockHuYi from './fixtures/woodblock-hu-yi.json' with { type: 'json' }
import woodblockTripleZi from './fixtures/woodblock-triple-zi.json' with { type: 'json' }

/** A placed part of rectangular contours: `boxes` in font units, drawn from `source` into `target`. */
function part(origin, source, target, boxes) {
  const contours = boxes.map(([x0, y0, x1, y1]) => {
    const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
    return { ops: [{ code: 'M' }, { code: 'L' }, { code: 'L' }, { code: 'L' }], light, heavy: light.slice(), width: null }
  })
  return placed(makePart(contours, source), source, target, 0, origin)
}

const box = contour => pointsBox(contour.light)
/** A contour's box where the part is drawn, in target units. */
const targetBox = (p, contour) => {
  const b = box(contour), s = p.source, t = p.target
  const sx = (t[2] - t[0]) / Math.max(s[2] - s[0], 1), sy = (t[3] - t[1]) / Math.max(s[3] - s[1], 1)
  return [t[0] + (b[0] - s[0]) * sx, t[1] + (b[1] - s[1]) * sy, t[0] + (b[2] - s[0]) * sx, t[1] + (b[3] - s[1]) * sy]
}

/** A composer whose 丶 is a rectangle glyph and whose face is the usual one. */
function dotComposer() {
  const glyph = part('glyph 丶', [265, 211, 721, 616], [265, 211, 721, 616], [[265, 211, 721, 616]])
  return { face: [38, -81, 967, 840], glyph: () => glyph.part, ink: () => 1000 }
}

describe('a stroke correction', () => {
  it('enlarges 幸 without distorting its contours until it meets 龹’s splayed legs', () => {
    const rectOps = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
    const juan = part('龹', [0, 500, 1000, 1000], [0, 500, 1000, 1000], [
      [150, 720, 850, 770], [80, 500, 220, 740], [780, 500, 920, 740],
    ])
    const xingPart = part('glyph 幸', [0, 0, 1000, 1000], [0, 0, 1000, 500], [
      [460, 0, 540, 1000], [100, 800, 900, 880],
    ])
    for (const p of [juan, xingPart]) for (const c of p.part.contours) c.ops = rectOps
    const composer = {
      fontStyle: 'serif', excluded: () => false, glyph: ch => ch === '幸' ? xingPart.part : null, ink: () => 1000,
    }
    const [upper, lower] = COMPONENT_FIXES['⿱龹幸'].apply([juan, xingPart], composer)
    // Contours stay unstretched (same part object, no stem elongation).
    expect(lower.part).toBe(xingPart.part)
    expect(lower.target[1]).toBe(0)
    expect(lower.target[3]).toBeGreaterThan(560)
    expect(lower.target[3]).toBeLessThan(720)
    expect(upper.target[3]).toBe(1000)
    // Woodblock lifts 龹 cleanly into [.04, .53, .96, 1] so 幸 rises into its arch.
    const [wbUpper, wbLower] = COMPONENT_FIXES['⿱龹幸'].apply([juan, xingPart], { ...composer, fontStyle: 'woodblock' })
    expect(wbUpper.target).toEqual([40, 530, 960, 1000])
    expect(wbLower.target[1]).toBe(0)
    expect(wbLower.target[3]).toBeGreaterThan(560)
    // Excluded 幸 leaves both parts unchanged.
    expect(COMPONENT_FIXES['⿱龹幸'].apply([juan, xingPart], { ...composer, excluded: () => true })).toEqual([juan, xingPart])
  })

  it('cuts a contour off at a height in the box it is drawn into', () => {
    const slash = part('x', [0, 0, 100, 1000], [0, 0, 1000, 1000], [[20, 0, 80, 1000]])
    const cut = clippedAbove(slash, [0], 600)
    expect(targetBox(cut, cut.part.contours[0])[3]).toBeCloseTo(600, 6)
  })

  it('shortens a bar about its centre and moves another to a span', () => {
    const bar = part('x', [0, 0, 1000, 1000], [0, 0, 1000, 1000], [[100, 200, 900, 280], [100, 700, 900, 780]])
    expect(box(respanned(bar, [0], 200, 1000).part.contours[0])[0]).toBeCloseTo(200, 6)
    expect(box(respanned(bar, [0], 200, 1000).part.contours[0])[2]).toBeCloseTo(1000, 6)
  })

  it('drops a contour and places a 丶 at its own size on the band’s bottom', () => {
    const bar = part('x', [0, 0, 1000, 1000], [0, 0, 1000, 1000], [[100, 200, 900, 280], [100, 700, 900, 780]])
    expect(withoutContours(bar, [1]).part.contours).toHaveLength(1)
    const dot = dotIn(dotComposer(), [400, -80, 900, 500])
    const placed = targetBox(dot, dot.part.contours[0])
    expect(dot.origin).toBe('dot 丶')
    expect(placed[1]).toBeCloseTo(-80, 6)
    expect(placed[2] - placed[0]).toBeLessThanOrEqual(500)
  })
})

describe('a composition fix', () => {
  it('leaves the drawing alone unless the outlines are the ones the correction was read against', () => {
    const earth = part('glyph 土', [0, 0, 1000, 1000], [0, 0, 1000, 1000], [[100, 500, 900, 570]])
    expect(componentFix('⿻口土', [earth], { glyphRecord: () => null })).toEqual([earth])
    expect(componentFix('⿻土口', [earth], { glyphRecord: () => null })).toEqual([earth])
  })
})

describe('FangSong ⿳吅工吅', () => {
  const gong = partOf(gongRecord)
  const composer = { fontStyle: 'fangsong', glyphRecord: () => gongRecord, glyph: () => gong }
  const ink = group => union(groupRings(group, 24).map(pointsBox))
  for (const split of [false, true]) {
    it(`fits the two bars to the stroke weight of ${split ? 'separate mouths' : 'paired mouth cuts'}`, () => {
      const row = (y, overhang = false) => (split ? [[0, 450], [550, 1000]] : [[0, 1000]]).map(([left, right]) => {
        const source = [0, 0, right - left, 330]
        const boxes = overhang ? [[0, 30, right - left, 330], [0, 0, 40, 330]] : [source]
        const mouth = part('mouth', source, [left, y, right, y + 330], boxes)
        Object.assign(mouth.part.contours[0], {
          ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], width: [50, split ? 30 : 50],
        })
        if (mouth.part.contours[1]) mouth.part.contours[1].ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
        return mouth
      })
      const upper = row(670, true), lower = row(0)
      const input = [...upper, placed(gong, gong.box, [0, 410, 1000, 590], 0, 'glyph 工'), ...lower]
      const result = componentFix('⿳吅工吅', input, composer)
      const bar = result[upper.length], mask = fill(groupRings([bar], 24), 1000, [0, 0, 1000, 1000])
      // Sample each stroke through its body, away from the terminals and centre stem.
      const edges = x => Array.from({ length: 999 }, (_, i) => i + 1)
        .filter(y => mask[y * 1000 + x] !== mask[(y - 1) * 1000 + x])
      const left = edges(300), right = edges(700)
      expect(left).toHaveLength(4)
      expect(right).toHaveLength(4)
      for (const i of [0, 2]) {
        const thickness = left[i + 1] - left[i]
        const rise = ((left[i] + left[i + 1]) - (right[i] + right[i + 1])) / 800
        expect(rise).toBeGreaterThan(0.025)
        expect(rise).toBeLessThan(0.077)
        expect(thickness).toBeGreaterThan(split ? 22 : 38)
        expect(thickness).toBeLessThan(split ? 34 : 56)
      }
      expect(ink([bar])[3]).toBeLessThan(ink(result.slice(0, upper.length))[1])
      expect(ink([bar])[1]).toBeGreaterThan(ink(result.slice(upper.length + 1))[3])
      // The facing vertical channels above and below 工 stay optically balanced.
      const gap = (a, b) => {
        const ma = fill(groupRings(a, 24), 200, ink(result)), mb = fill(groupRings(b, 24), 200, ink(result)), gs = []
        for (let col = 0; col < 200; col++) {
          let la = -1, fb = -1
          for (let row = 0; row < 200; row++) {
            const k = row * 200 + col
            if (ma[k]) la = row
            if (mb[k] && fb < 0) fb = row
          }
          if (la >= 0 && fb >= 0) gs.push(fb - la)
        }
        gs.sort((x, y) => x - y)
        return gs[gs.length >> 1]
      }
      expect(Math.abs(gap(result.slice(0, upper.length), [bar]) - gap([bar], result.slice(upper.length + 1)))).toBeLessThanOrEqual(2)
      ink(result).forEach((edge, i) => expect(edge).toBeCloseTo(ink(input)[i], 5))
      expect(componentFix('⿳吅工吅', result, composer)).toEqual(result)
      expect(bar.part.strokes).toEqual(gong.strokes)
    })
  }
})

describe('⿱呼乙', () => {
  const left = part('host 呼', [0, 200, 320, 800], [0, 400, 460, 1000], [[0, 200, 320, 800]])
  const right = part('host 呼', [300, 0, 1000, 1000], [500, 400, 1000, 1000], [[300, 0, 1000, 1000]])
  const bottom = part('learned 乴', [0, 0, 800, 420], [100, 0, 900, 420], [[0, 0, 800, 420]])
  const mouth = part('glyph 口', [0, 0, 100, 100], [0, 0, 100, 100], [[0, 0, 100, 100]])
  const composer = { glyph: ch => ch === '口' ? mouth.part : null, ink: () => 1000, excluded: () => false }

  it('recovers 呼’s width shares and leaves a gap beside 口 and above 乙', () => {
    const fixed = componentFix('⿱呼乙', [left, right, bottom], composer)
    expect(fixed[0].origin).toBe('glyph 口')
    expect(fixed[0].target).toEqual([0, 600, 260, 860])
    expect(fixed[1].target).toEqual([300, 460, 1000, 1000])
    expect(fixed[1].part).toBe(right.part)
    expect(fixed[2]).toBe(bottom)
  })

  it('fits the three Serif parts into the selected bands above the wide base', () => {
    const serif = { ...composer, fontStyle: 'serif', glyphRecord: () => null }
    const [lip, hu, yi] = componentFix('⿱呼乙', [left, right, bottom], serif)
    expect(lip.target).toEqual([168, 580, 388, 910])
    expect(hu.target).toEqual([412, 410, 852, 1000])
    expect(yi.target).toEqual([172, 0, 852, 370])
  })

  it('preserves the host cuts when standalone 口 is excluded', () => {
    const layout = [left, right, bottom]
    expect(componentFix('⿱呼乙', layout, { ...composer, excluded: ch => ch === '口' })).toBe(layout)
  })

  it('leaves the weight pass in control of other mouth outlines', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'pen-writing']) {
      const other = { ...composer, fontStyle, glyphRecord: () => ({ p: [] }) }
      const [lip] = componentFix('⿱呼乙', [left, right, bottom], other)
      expect(lip.fixed).toBeUndefined()
      expect(lip.weight).toEqual([0, 0])
    }
  })

  it('raises the foot of whole 呼 clear of 乙 in Regular Kai', () => {
    const hu = { ...left, origin: 'glyph 呼' }
    const [raised, yi] = componentFix('⿱呼乙', [hu, bottom], { fontStyle: 'regular', glyphRecord: () => null })
    expect(raised.target).toEqual([0, 470, 460, 1000])
    expect(yi).toBe(bottom)
  })

  it('narrows WenKai’s 乎 around the row centre and carries 口 with it', () => {
    const [lip, hu] = componentFix('⿱呼乙', [left, right, bottom], {
      ...composer, fontStyle: 'pen-writing', glyphRecord: () => null,
    })
    expect(hu.target[2] - hu.target[0]).toBeCloseTo(540 * 0.7 * 1.25)
    expect(hu.target[0] - lip.target[2]).toBeCloseTo(40)
    expect(lip.target[0] + hu.target[2]).toBeCloseTo(1000)
  })

  it('keeps whole-glyph and unrelated layouts intact', () => {
    for (const layout of [[mouth, bottom], [mouth, right, bottom], [left, mouth, bottom]]) {
      expect(componentFix('⿱呼乙', layout, composer)).toBe(layout)
    }
  })
})

it('uses 舳’s unemboldened 舟 beside 苗 and fits it at its final nested size', () => {
  const source = partOf(zhou)
  const boat = placed(source, source.box, [20, 70, 410, 850], 0, 'learned 艃', [0, 0.575])
  const sprout = part('glyph 苗 kept', [0, 0, 500, 700], [440, 80, 900, 810], [[0, 0, 480, 670]])
  const pair = [boat, sprout], face = {
    fontStyle: 'regular', staticFace: true, excluded: () => false, glyphRecord: ch => ch === '舳' ? zhou : null,
  }
  const [tagged, right] = componentFix('⿰舟苗', pair, face)
  expect(right).toBe(sprout)
  const nested = { ...tagged, target: [25, 70, 220, 430], flips: [{ x: true, about: [240, 0] }] }
  const corrected = { ...nested, ...tagged.finishOutline(nested) }
  expect(corrected.part.contours).toEqual(zhou.ls.舟.map(i => source.contours[i]))
  expect(corrected.weight).toEqual([0, 0])
  const ink = p => union(groupRings([p], 24).map(pointsBox))
  ink(nested).forEach((edge, i) => expect(ink(corrected)[i]).toBeCloseTo(edge, 6))
  expect(tagged.finishOutline({ ...nested, cut: true })).toEqual({})
  for (const override of [{ fontStyle: 'serif' }, { staticFace: false }, { partial: true },
    { excluded: ch => ch === '舳' }, { glyphRecord: () => null }, { glyphRecord: () => ({ ...zhou, p: [] }) }]) {
    expect(componentFix('⿰舟苗', pair, { ...face, ...override })).toBe(pair)
  }
  const otherHost = [{ ...boat, origin: 'learned 艘' }, sprout]
  expect(componentFix('⿰舟苗', otherHost, face)).toBe(otherHost)
})

it('fits the native left 車 from 軋 and native 卜 into the final Regular ink bounds of ⿰車ト', () => {
  const car = part('learned 䡎', [0, 0, 160, 300], [40, 60, 200, 360], [[10, 20, 150, 280]])
  car.part.contours[0].ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
  const glyph = partOf(kuruma.ト)
  const kana = placed(glyph, glyph.box, [230, 60, 330, 360], 0, 'glyph ト')
  const pair = [car, kana], face = {
    fontStyle: 'regular', staticFace: true, excluded: () => false, glyphRecord: ch => kuruma[ch],
  }
  const fixed = componentFix('⿰車ト', pair, face)
  const box = p => union(groupRings([p], 24).map(pointsBox))
  const [left, right] = fixed.map((p, i) => {
    const nested = { ...p, target: [10 + 120 * i, 20, 90 + 120 * i, 170], flips: [{ x: true, about: [100, 0] }] }
    const result = { ...nested, ...p.finishOutline(nested) }
    for (const [axis, edge] of box(nested).entries()) expect(box(result)[axis]).toBeCloseTo(edge)
    expect(p.finishOutline({ ...nested, fixed: true })).toEqual({})
    return result
  })
  expect(left.origin).toBe('車 from 軋')
  expect(left.part.contours).toEqual(partOf(kuruma.軋).contours.slice(0, 5))
  expect(right.part).toBe(partOf(kuruma.卜))
  expect(right.origin).toBe('glyph 卜')
  for (const override of [{ excluded: ch => ch === '卜' }, { glyphRecord: ch => ch === '卜' ? null : kuruma[ch] },
    { glyphRecord: ch => ch === '卜' ? { ...kuruma.卜, v: 0 } : kuruma[ch] }]) {
    const fallback = componentFix('⿰車ト', pair, { ...face, ...override })
    expect(fallback[0].finishOutline(fallback[0]).origin).toBe('車 from 軋')
    expect(fallback[1].finishOutline(fallback[1]).part).toBe(glyph)
    expect(fallback[1].finishOutline(fallback[1]).weight).toEqual([-0.8, -0.6])
  }
  for (const override of [{ partial: true }, { fontStyle: 'pen-writing' }, { excluded: ch => ch === '軋' },
    { glyphRecord: ch => ch === '軋' ? null : kuruma[ch] }]) {
    expect(componentFix('⿰車ト', pair, { ...face, ...override })).toBe(pair)
  }
})

describe('⿱一心', () => {
  it('lowers Regular Kai’s 一 within its band at its own bar height', () => {
    const top = part('host 亍', [0, 0, 1000, 1000], [100, 544, 900, 880], [[100, 544, 900, 880]])
    const bottom = part('host 芯', [0, 0, 1000, 1000], [100, 0, 900, 510], [[100, 0, 900, 510]])
    const bar = part('glyph 一', [0, 0, 1000, 1000], [100, 0, 900, 100], [[100, 0, 900, 100]])
    bar.part.box = [100, 0, 900, 100]
    const composer = { fontStyle: 'regular', glyph: () => bar.part }
    const [fixed] = componentFix('⿱一心', [top, bottom], composer)
    expect(fixed.target[3] - fixed.target[1]).toBeCloseTo(100, 6)
    expect(fixed.target[3]).toBeCloseTo(880 - 0.65 * 236, 6)
    expect(fixed.fixed).toBe(true)
  })

  it('fits the Fangsong 心 below 一 while keeping its baseline and width', () => {
    const top = part('learned 亘', [0, 0, 800, 150], [100, 600, 900, 750], [[0, 0, 800, 150]])
    const heart = part('learned 芯', [0, 0, 800, 550], [80, 0, 920, 640], [[0, 0, 800, 550]])
    const fixed = componentFix('⿱一心', [top, heart], { fontStyle: 'fangsong' })
    expect(fixed[0]).toBe(top)
    expect(fixed[1].target).toEqual([80, 0, 920, 540])
    expect(fixed[1].part).toBe(heart.part)
  })
})

it('fits FangSong 魚 and 遂 to the space between their outer ink edges', () => {
  const fish = part('learned 鯝', [0, 0, 400, 900], [0, 50, 400, 950], [[40, 80, 360, 720]])
  const follow = part('learned 𬭼', [0, 0, 500, 800], [450, 100, 950, 900], [[35, 10, 500, 700]])
  const pair = [fish, follow]
  const corrected = componentFix('⿰魚遂', pair, { fontStyle: 'fangsong' })
  const [left, right] = corrected.map(p => targetBox(p, p.part.contours[0]))
  expect(left[0]).toBeCloseTo(40)
  expect(right[2]).toBeCloseTo(950)
  expect(left[2]).toBeCloseTo(right[0])
  expect([left[1], left[3], right[1], right[3]]).toEqual([130, 770, 110, 800])
  expect(corrected[0].part).toBe(fish.part)
  expect(corrected[1].part).toBe(follow.part)
  expect(componentFix('⿰魚遂', pair, { fontStyle: 'serif' })).toBe(pair)
  const otherCut = [fish, { ...follow, origin: 'glyph 遂' }]
  expect(componentFix('⿰魚遂', otherCut, { fontStyle: 'fangsong' })).toBe(otherCut)
})

it('balances Regular 身 and 化 at their placed scale and preserves their ink bounds', () => {
  const body = part('learned 躭', [0, 0, 400, 800], [0, 0, 400, 800], [[10, 20, 390, 780]])
  const flower = part('glyph 花 kept', [0, 0, 800, 800], [420, 0, 820, 800], [[30, 10, 780, 620]])
  const grass = part('TW-Kai: 艹', [0, 0, 400, 80], [420, 700, 820, 780], [[0, 0, 400, 80]])
  for (const p of [body, flower]) {
    const c = p.part.contours[0], [l, b, r, t] = pointsBox(c.light)
    c.ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
    c.heavy = Float64Array.from([l - 20, b - 20, r + 20, b - 20, r + 20, t + 20, l - 20, t + 20])
    c.width = [50, 40]
  }
  const parts = [body, flower, grass], stroke = [50, 40]
  const face = {
    fontStyle: 'regular', stem0: [[50, 90], [40, 80]], staticFace: true, stroke,
    staticBalance(group) {
      group[0].weight = [0, 0.5]
      this.stroke = [45, 36]
    },
  }
  const fixed = componentFix('⿰身花', parts, face)
  expect(50 + fixed[0].weight[0] * 40).toBeCloseTo(Math.sqrt(50 * 25))
  expect((50 + fixed[1].weight[0] * 40) / 2).toBeCloseTo(Math.sqrt(50 * 25))
  for (const i of [0, 1]) {
    const original = i === 0 ? { ...body, weight: [0, 0.5] } : flower
    const a = pointsBox(drawnContours(original)[0]), b = pointsBox(drawnContours(fixed[i])[0])
    for (const [edge, value] of a.entries()) expect(b[edge]).toBeCloseTo(value)
    expect(fixed[i].fixed).toBe(true)
  }
  expect(fixed[2]).toBe(grass)
  expect(body.weight).toEqual([0, 0])
  expect(face.stroke).toBe(stroke)
  expect(componentFix('⿰身花', parts, face)).toEqual(fixed)
  expect(componentFix('⿰身花', parts, { ...face, fontStyle: 'serif' })).toBe(parts)
  expect(componentFix('⿰身花', parts, { ...face, stem0: [[50, 50], [40, 40]] })).toBe(parts)
})

describe('C087 ⿻日丿', () => {
  it('keeps 丿 under 日’s top bar', () => {
    const frame = part('overlay 甲', [126, 178, 877, 777], [38, 173, 967, 757],
      [[126, 178, 877, 777], [165, 468, 833, 539], [164, 233, 833, 305]])
    const slash = part('overlay 屮', [168, -82, 537, 832], [329, -81, 547, 830], [[168, -82, 537, 832]])
    const out = COMPONENT_FIXES['⿻日丿'].apply([frame, slash])
    const top = targetBox(out[1], out[1].part.contours[0])[3]
    expect(top).toBeLessThan(757 - 50)
    expect(top).toBeGreaterThan(650)
  })

  it('frames clipped centered glyph 丿 inside 昌’s wide lower 日 across all six faces and honors guards', async () => {
    const face = [50, -100, 950, 860]
    for (const [fontStyle, faceRecs] of Object.entries(riPieSixFaces)) {
      const staticFace = !['sans', 'serif'].includes(fontStyle)
      const glyphs = Object.fromEntries(Object.entries(faceRecs).map(([ch, rec]) => [ch, partOf(rec)]))
      const mockComposer = (overrides = {}) => ({
        fontStyle,
        staticFace,
        face,
        excluded: () => false,
        glyphRecord: ch => faceRecs[ch] ?? null,
        glyph: ch => glyphs[ch] ?? null,
        ink: () => 1000,
        ...overrides,
      })
      const input = [
        { ...placed(glyphs.日, glyphs.日.box, face, 1000, 'glyph 日'), leaf: 0 },
        { ...placed(glyphs.丿, glyphs.丿.box, face, 1000, 'glyph 丿'), leaf: 1 },
      ]
      for (const region of [face, [420, 320, 940, 860]]) {
        const [ri, pie] = componentFix('⿻日丿', input, mockComposer(), region)
        expect(ri.origin).toBe('日 from 昌')
        expect(pie.origin).toBe('glyph 丿')
        expect(ri.leaf).toBe(0)
        expect(pie.leaf).toBe(1)
        expect(Boolean(ri.fixed)).toBe(staticFace)
        expect(Boolean(pie.fixed)).toBe(staticFace)
        const riBox = union(groupRings([ri], 24).map(pointsBox))
        const pieBox = union(groupRings([pie], 24).map(pointsBox))
        // Wide 日 sits in the upper band; 丿 stays beneath the top bar, sweeps below 日, and never crosses the left leg.
        expect(pieBox[3]).toBeLessThan(riBox[3])
        expect(pieBox[1]).toBeLessThan(riBox[1])
        expect(pieBox[0]).toBeGreaterThanOrEqual(riBox[0] - 2)
      }

      const manifest = {
        format: 7,
        ...(staticFace ? { weighted: false } : {}),
        files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
        constants: { ...smallConstants, face },
        spelled: [],
      }
      const entries = Object.entries(faceRecs).map(([ch, G]) => [ch, { G, ink: 1000, nl: G.p.length, o: G.p.length }])
      const source = sourceOver({
        'manifest.json': JSON.stringify(manifest),
        'layout.json': JSON.stringify(smallLayout),
        ...shards('g', entries),
      })
      const normal = await compose(source, '⿻日丿', { fontStyle })
      const separated = await compose(source, '⿻日丿', { fontStyle, separate: true })
      expect(normal.origins).toEqual(['日 from 昌', 'glyph 丿'])
      expect(separated.origins).toEqual(['日 from 昌', 'glyph 丿'])
      expect(normal.d).toBe(separated.d)
      expect(designedSources(['⿻', '日', '丿'], fontStyle)).toContain('昌')
      if (!staticFace) {
        // Variable-face weighting keeps 丿 anchored inside 日’s top horizontal bar even in tall slots.
        for (const tallFace of [face, [50, -100, 950, 1500]]) {
          const store = {
            manifest: { format: 7, constants: { ...smallConstants, face: tallFace }, spelled: [] },
            layout: smallLayout,
            rec: ch => faceRecs[ch] ? { G: faceRecs[ch], ink: 1000, nl: faceRecs[ch].p.length, o: faceRecs[ch].p.length } : null,
            hosts: () => [],
            places: () => [],
          }
          const [wRi, wPie] = new Composer(store, { fontStyle, separate: true }).compose('⿻日丿')
          const riRings = groupRings([wRi], 24)
          const pieBox = union(groupRings([wPie], 24).map(pointsBox))
          const cx = (pieBox[0] + pieBox[2]) / 2
          const hits = []
          for (const ring of riRings) {
            for (let i = 0; i < ring.length; i += 2) {
              const j = (i + 2) % ring.length
              const x1 = ring[i], y1 = ring[i + 1], x2 = ring[j], y2 = ring[j + 1]
              if ((x1 <= cx && cx < x2) || (x2 <= cx && cx < x1)) hits.push(y1 + (cx - x1) / (x2 - x1) * (y2 - y1))
            }
          }
          hits.sort((a, b) => a - b)
          expect(pieBox[3]).toBeGreaterThanOrEqual(hits[hits.length - 2])
          expect(pieBox[3]).toBeLessThanOrEqual(hits[hits.length - 1])
        }
      }

      for (const ch of ['日', '丿', '昌']) {
        expect(componentFix('⿻日丿', input, mockComposer({ excluded: x => x === ch }), face)).toBe(input)
      }
      for (const bad of [
        { glyphRecord: () => null },
        { glyphRecord: ch => ch === '昌' ? { ...faceRecs.昌, p: [] } : faceRecs[ch] },
        { glyphRecord: ch => ch === '丿' ? { ...faceRecs.丿, p: [] } : faceRecs[ch] },
      ]) {
        expect(componentFix('⿻日丿', input, mockComposer(bad), face)).toBe(input)
      }
    }
    const unknown = [
      part('glyph 日', face, face, [face]),
      part('glyph 丿', face, face, [face]),
    ]
    expect(componentFix('⿻日丿', unknown, { fontStyle: 'unknown', glyphRecord: () => null }, face)).toBe(unknown)
  })

  it('frames ⿱㇒⿻日丿, ⿱⿻日丿十, and ⿱⿱㇒⿻日丿十 with native top ㇒ and lower 十 across all six faces', () => {
    const face = [50, -100, 950, 860]
    const narrow = [420, -100, 940, 860]
    const expectedTop = { sans: '卑', serif: '卑', fangsong: '光', regular: '妥', 'pen-writing': '光', woodblock: '采' }
    const expectedShiWide = { sans: '卑', serif: '卑', fangsong: '粹', regular: '萃', 'pen-writing': '俾', woodblock: '早' }
    const expectedShiNarrow = { ...expectedShiWide, woodblock: '陴' }

    for (const [fontStyle, faceRecs] of Object.entries(riPieSixFaces)) {
      const staticFace = !['sans', 'serif'].includes(fontStyle)
      const glyphs = Object.fromEntries(Object.entries(faceRecs).map(([ch, rec]) => [ch, partOf(rec)]))
      const mockComposer = (overrides = {}) => ({
        fontStyle,
        staticFace,
        face,
        excluded: () => false,
        glyphRecord: ch => faceRecs[ch] ?? null,
        glyph: ch => glyphs[ch] ?? null,
        ink: () => 1000,
        ...overrides,
      })
      const stub = leaf => ({ ...placed(glyphs.日, glyphs.日.box, face, 1000, 'stub'), leaf })

      // designedSources preloads昌, 丿, top ㇒, and lower 十 donors for all three compound forms.
      expect(designedSources(['⿱', '㇒', ['⿻', '日', '丿']], fontStyle)).toEqual(
        expect.arrayContaining(['昌', '丿', expectedTop[fontStyle]]),
      )
      expect(designedSources(['⿱', ['⿻', '日', '丿'], '十'], fontStyle)).toEqual(
        expect.arrayContaining(['昌', '丿', expectedShiNarrow[fontStyle]]),
      )
      expect(designedSources(['⿱', ['⿱', '㇒', ['⿻', '日', '丿']], '十'], fontStyle)).toEqual(
        expect.arrayContaining(['昌', '丿', expectedTop[fontStyle], expectedShiNarrow[fontStyle]]),
      )

      // 1. ⿱㇒⿻日丿 (both 3-leaf separate and 1-part bundled normal mode)
      const [tp, ri1, pie1] = componentFix('⿱㇒⿻日丿', [stub(0), stub(1), stub(2)], mockComposer(), face)
      expect([tp.origin, ri1.origin, pie1.origin]).toEqual([`㇒ from ${expectedTop[fontStyle]}`, '日 from 昌', 'glyph 丿'])
      expect([tp.leaf, ri1.leaf, pie1.leaf]).toEqual([0, 1, 2])
      const tpBox = union(groupRings([tp], 24).map(pointsBox))
      const ri1Box = union(groupRings([ri1], 24).map(pointsBox))
      const pie1Box = union(groupRings([pie1], 24).map(pointsBox))
      expect(tpBox[3]).toBeLessThanOrEqual(face[3] + 2)
      expect(tpBox[1]).toBeLessThan(ri1Box[3]) // top ㇒ joins into 日 top bar with no floating gap
      expect(tpBox[0]).toBeGreaterThan(ri1Box[0] + 0.20 * (ri1Box[2] - ri1Box[0]))
      expect(tpBox[2]).toBeLessThan(ri1Box[0] + 0.65 * (ri1Box[2] - ri1Box[0]))
      expect(pie1Box[3]).toBeLessThan(ri1Box[3])
      expect(pie1Box[1]).toBeLessThan(ri1Box[1])
      const bundledTop = componentFix('⿱㇒⿻日丿', [stub(undefined)], mockComposer(), face)
      expect(bundledTop).toHaveLength(3)

      // 2. ⿱⿻日丿十 (full-width & narrow column, plus 1-part instance cut override)
      for (const [region, shiMap] of [[face, expectedShiWide], [narrow, expectedShiNarrow]]) {
        const [ri2, pie2, shi2] = componentFix('⿱⿻日丿十', [stub(0), stub(1), stub(2)], mockComposer(), region)
        expect([ri2.origin, pie2.origin, shi2.origin]).toEqual(['日 from 昌', 'glyph 丿', `十 from ${shiMap[fontStyle]}`])
        expect([ri2.leaf, pie2.leaf, shi2.leaf]).toEqual([0, 1, 2])
        const ri2Box = union(groupRings([ri2], 24).map(pointsBox))
        const pie2Box = union(groupRings([pie2], 24).map(pointsBox))
        const shi2Box = union(groupRings([shi2], 24).map(pointsBox))
        expect(shi2Box[3]).toBeLessThanOrEqual(ri2Box[1] + 2)
        expect(pie2Box[1]).toBeGreaterThan(shi2Box[1]) // 丿 ends cleanly on 十's bar, not below 十's foot
        expect(pie2Box[1]).toBeLessThan(shi2Box[3])
      }
      expect(componentFix('⿱⿻日丿十', [stub(0), stub(2)], mockComposer(), face)).toHaveLength(3)
      expect(componentFix('⿱⿻日丿十', [stub(undefined)], mockComposer(), face)).toHaveLength(3)

      // 3. ⿱⿱㇒⿻日丿十 (4-leaf separate, 2-part bundled+十, and 1-part instance override)
      const [tp3, ri3, pie3, shi3] = componentFix('⿱⿱㇒⿻日丿十', [stub(0), stub(1), stub(2), stub(3)], mockComposer(), narrow)
      expect([tp3.origin, ri3.origin, pie3.origin, shi3.origin]).toEqual([
        `㇒ from ${expectedTop[fontStyle]}`, '日 from 昌', 'glyph 丿', `十 from ${expectedShiNarrow[fontStyle]}`,
      ])
      expect([tp3.leaf, ri3.leaf, pie3.leaf, shi3.leaf]).toEqual([0, 1, 2, 3])
      expect(componentFix('⿱⿱㇒⿻日丿十', [stub(undefined), stub(3)], mockComposer(), face)).toHaveLength(4)
      expect(componentFix('⿱⿱㇒⿻日丿十', [stub(undefined)], mockComposer(), face)).toHaveLength(4)

      // Weighted composition keeps top ㇒ inside 日’s top bar and 丿 inside 十’s bar in normal and tall slots.
      const yRangeAtX = (rings, x) => {
        const hits = []
        for (const ring of rings) {
          for (let i = 0; i < ring.length; i += 2) {
            const j = (i + 2) % ring.length
            const x1 = ring[i], y1 = ring[i + 1], x2 = ring[j], y2 = ring[j + 1]
            if ((x1 <= x && x < x2) || (x2 <= x && x < x1)) hits.push(y1 + (x - x1) / (x2 - x1) * (y2 - y1))
          }
        }
        return hits.sort((a, b) => a - b)
      }
      for (const slotFace of [face, [50, -100, 950, 1500]]) {
        const store = {
          manifest: { format: 7, ...(staticFace ? { weighted: false } : {}), constants: { ...smallConstants, face: slotFace }, spelled: [] },
          layout: null,
          rec: ch => {
            const g = faceRecs[ch] ?? (ch === '㇒' ? faceRecs.丿 : null)
            return g ? { G: g, ink: 1000, nl: g.p.length, o: g.p.length } : null
          },
          hosts: () => [],
          places: () => [],
        }
        const [wTp, wRi, wPie, wShi] = new Composer(store, { fontStyle, separate: true }).compose('⿱⿱㇒⿻日丿十')
        const wTpBox = union(groupRings([wTp], 24).map(pointsBox))
        const riHits = yRangeAtX(groupRings([wRi], 24), (wTpBox[0] + wTpBox[2]) / 2)
        expect(wTpBox[1]).toBeGreaterThanOrEqual(riHits[riHits.length - 2] - 1)
        expect(wTpBox[1]).toBeLessThanOrEqual(riHits[riHits.length - 1] + 1)
        const wPieRings = groupRings([wPie], 24)
        const wPieBox = union(wPieRings.map(pointsBox))
        let minY = Infinity, minX = 0
        for (const ring of wPieRings) {
          for (let i = 0; i < ring.length; i += 2) if (ring[i + 1] < minY) { minY = ring[i + 1]; minX = ring[i] }
        }
        const shiHits = yRangeAtX(groupRings([wShi], 24), minX)
        expect(wPieBox[1]).toBeGreaterThanOrEqual(shiHits[0] - 1)
        expect(wPieBox[1]).toBeLessThanOrEqual(shiHits[shiHits.length - 1] + 1)
      }

      // Donor exclusion and digest guards decline cleanly.
      const topIn = [stub(0), stub(1), stub(2)]
      expect(componentFix('⿱㇒⿻日丿', topIn, mockComposer({ excluded: ch => ch === expectedTop[fontStyle] }), face)).toBe(topIn)
      expect(componentFix('⿱㇒⿻日丿', topIn, mockComposer({ glyphRecord: ch => ch === expectedTop[fontStyle] ? { ...faceRecs[ch], p: [] } : faceRecs[ch] }), face)).toBe(topIn)
      const shiIn = [stub(0), stub(1), stub(2)]
      expect(componentFix('⿱⿻日丿十', shiIn, mockComposer({ excluded: ch => ch === expectedShiWide[fontStyle] }), face)).toBe(shiIn)
      expect(componentFix('⿱⿻日丿十', shiIn, mockComposer({ glyphRecord: ch => ch === expectedShiWide[fontStyle] ? { ...faceRecs[ch], p: [] } : faceRecs[ch] }), face)).toBe(shiIn)
    }
  })
})





describe('C078 ⿹⿻乛亅㇒', () => {
  it('fills its local face with the projecting head and joined diagonal of 㐧', () => {
    const bar = part('glyph 乛', [94, 483, 930, 775], [143, 359, 800, 527], [[94, 697, 869, 771], [737, 483, 930, 775]])
    const hook = part('glyph 亅', [252, -63, 548, 808], [267, 45, 500, 546], [[252, -63, 548, 808]])
    const slash = part('glyph ㇒', [87, 255, 595, 774], [300, -83, 779, 279], [[87, 255, 595, 774]])
    for (const face of [[0, 0, 1000, 1000], [100, 200, 500, 700]]) {
      const [a, b, c] = COMPONENT_FIXES['⿹⿻乛亅㇒'].apply([bar, hook, slash], { face })
      const height = face[3] - face[1]
      expect(b.target[3] - a.target[3]).toBeCloseTo(0.3 * height)
      expect(b.target[1]).toBe(face[1])
      expect(a.target[0]).toBe(face[0])
      expect(a.target[2]).toBe(face[2])
      expect(c.target[2]).toBeGreaterThan(b.target[2])
      expect(c.target[3]).toBeLessThan(a.target[3])
      expect(c.target[3]).toBeGreaterThan(a.target[1])
    }
  })
})



describe('C015 ⿰𠄠𠄠', () => {
  it('keeps 臼’s distance between the two 𠄠', () => {
    const left = part('glyph 𠄠', [56, 109, 469, 631], [56, 109, 469, 631],
      [[56, 109, 469, 171], [56, 569, 469, 631]])
    const right = part('glyph 𠄠', [537, 109, 950, 631], [537, 109, 950, 631],
      [[537, 109, 950, 171], [537, 569, 950, 631]])
    const out = COMPONENT_FIXES['⿰𠄠𠄠'].apply([left, right])
    const a = targetBox(out[0], out[0].part.contours[0]), b = targetBox(out[1], out[1].part.contours[0])
    expect(b[0] - a[2]).toBeCloseTo(0.12 * (b[2] - a[0]), 6)
    expect(b[0] - a[2]).toBeGreaterThan(100)
    expect(a[0]).toBeCloseTo(56, 6)
    expect(b[2]).toBeCloseTo(950, 6)
  })
})



// Nom Na Tong 5.20 native records; outline digests are checked by the construction.
const woodblockGeRecords = {
  "冂": {"G":{"v":1,"b":[164.0,-115.0,892.0,853.0],"p":[["MQ3LLLLLLLQ2LQ2LLQ4Q3LQ4Q3","xAzY/uQMCP8wDbT/MA3s/zANeAvwDUAMvAxUDfQLcAykA3AMkAI0DZACNP4QA1T+gAOU/oADUAuwA/gLsAMEDDwMBAw8DFwAPAwoANgL9P9cC+T/OAvk/9QK5P8ECvz/nAkMAIwJ5P8ECsj//Apw/6ALzP6gCzT+9AtI/pAMlP7EDNj+","QQDR/0YA2f9QAO//UAAAAFAA4P9zAAQA+f9yANz/UAAaAFAAsP+bALD/mv8eALX/UADS/1AA9f9QAPX/UACw/7D/sP+w/wAAsP8xAOj/TgD7/1AAAABQAAUAUAALAE8Azf9ZAJP/x//p/7P/1P+7/7D/3/+w/5v/GwC0/zQAwP9BANH/"]],"w":[60.23,24.65]},"ink":5334.303852984725,"nl":1,"o":1},
  "儿": {"G":{"v":1,"b":[51.0,-121.0,955.0,883.0],"p":[["MQ2Q3Q3LLQ2Q5LQ4","7AWMBvwF1AcEBhgJBAbYCQgGrAoMBhQLDAZ8CxAGDAwUBhQMaAY8DRQFzA0gBRwMIAVsCiAFlAjwBEQFJARMAmACnP/MAGT+3AAc/oQCIP+sBJAB0AWcBOwFjAY=","UAD8/1AA/f9QAP//UAD//1AA/v9QAP7/UAD//08A7P9LAOP/YAAuAK3/egCw////sP8AALD/AgCx/w0Atv8hAMT/NwCn/yAAyv+B/zQAwv9GANb/TwDv/1AA/P8="],["MLQ2Q4LLQ2Q3Q3Q2LQ3Q2LQ3LLQ4LQ5","7A7g/+wO4P/sDgAA0A4cAFQOQADsDfwA1A3sAdANVALIDdADkA3MA4gNZAOIDfwCiA3kAowNSAKMDcgBjA2EAYQNuABgDWwAOA0cANAMHAD8ChwApAocAEQKtAAwChgBHAp8ARwKvAEcCtQLRApcDHgKHA2ACjANPAnIDTwJ8AA8CaQAiAnc/xQKSP9wCkj/9AxI/xQNSP+4DVD/bA5w/+wOrP/sDuD/","UAAAAFAAAABQACEAKgBHADYARABOABgAUAAGAFAAAgBOAFYAtv9LALD/AwCw/wAAsP///7D///+w/wAAsP8CALH/EwC4/yMAz/9QAAAAUAAAAFAALABQAEwAHgBOABAAUAAIAFAAAABQAPT/TQDq/0wA5/9mACgAsP9+ALD/AACw//H/u//V/97/sP8AALD/AACw/wIAsP8JALD/GACz/1AAzf9QAAAA"]],"w":[56.35,50.62]},"ink":5198.878803069655,"nl":2,"o":2},
  "丅": {"G":{"v":1,"b":[78.0,-121.0,926.0,838.0],"p":[["MLQ3LLLLLLQ4LLLQ3","PAgkCjwIJApcCJwKjAhQC5QIWAuYB9wLeA7cC1ANGA1gDEwMOAFMDJgBmAucAZgL+AGsC2wCyAuUAtQLvALcC2QH3AtoBxz+tAcc/iAIfP48CLz+","UAD2/1AA9v9NAOv/SADX/4YAFADeAMn/uQCw/wYAbgDj/1AAe/9QAND/sP8JALD/EgCy/xUAs/8TALL/CACw/7D/sP+w/7D/HgCw/0IA0P9QAO//"]],"w":[50.3,25.53]},"ink":3599.158457933679,"nl":1,"o":1},
  "十": {"G":{"v":1,"b":[123.0,-117.0,873.0,885.0],"p":[["MLLLLLQ3LLLLQ2LQ2Q3LLQ2","/Ad0B6QNdAeMDJgIwAvQB/wH0Af8B0AMIAioDFwIQA1cCEwNHAfUDRwH0AfsAdAHSAI4B1ACPAeMAkwHAANoBzQDdAc0A3QHNAN0BzQDdAc0A3QHIAd0ByAHLP7QB1j+/Aec/g==","UACw/7wAsP8CAHIA3/9QAFAAUABQAPP/SwDk/1AA8f9QADUAsP95ALD/UABy/1AA4v+X/xwAtf8UALL/EgCy/wkAsP8JALD/CQCw/wkAsP8JALD/sP+w/7D/mv8yALr/UADo/w=="]],"w":[55.14,25.5]},"ink":3516.8079466413496,"nl":1,"o":1},
  "鬲": {"G":{"v":1,"b":[58.0,-122.0,953.0,862.0],"p":[["MLLLL","zARMCpQKTAqUCoQIpASECKQEFAo=","KQCw/7D/sP+w/1AAUABQAFAA5v8="],["MQ5LQ3Q3Q2Q3","GAesAxgH7AOoBoQEAAYMBVQFZAUYBWQFAAVkBUQFPAW0BdQE3AWQBPgFZAQ0BqwDXAZgA4AGFAOwBhQD6AYUAxgHgAMYB6wD","UAAAAFAAGgA6ADgALABDABMAUAAAAFAAI/88AND/v//B/83/vP/W/7f/3v+2/+H/uP/c/83/sP8AALD/NACw/1AA7/9QAAAA"],["MLLLLLLQ3LLLQ5LLQ3LLQ2LQ3LLLLLQ5Q2LLLLQ3Q3LQ3Q3Q2","2AxkBVAN6AVcDJgGuAvoBVwD6AVEApwGRAJk/oACZP4MA5D+MAPE/jADZAVcA6gFNAmoBSwJcAXkCLwEhAj0AygIRAMMCAwDsAMMA/wDiAIsBJACrAS0AtwEtAIUB7QCFAeI/hwHhP4oB4T+PAeE/mgHhP68B6D+5Ae0/uQHtAKMC7QChAqkA+gJDAMsCAwDPAgcA8QIpANgCUgE1AnABNAJwATQCcAE0AnABDwK9ARUCagF6AuoBegLrP/oC1z/iAso/0ALKP/0Cij/WApE/wwKVP8ECij/bAoY/1gLyP6YC2T+pAtU/rwLLP7MCxj+2AyE/tgMrP8=","UADh/3cADAD2/2oA3f9QABcAUACw/5MAsP+w/wwAsP8yALz/UADn/1AA6P8sALD/pP+w/7L/FQC3/yAAuP8kALn/JADP/1AAdv9QANb/qP8RALL/CwCw/wAAsP+w/7D/sP/P/+3/sP8AALD/AACw/w0AsP8fALb/UADP/1AAsP/PALD//v9uAN//UADBAFAAOQDH/zkAyP86AMn/vQBQAN8AMwDfADMA3wAzAJcA8P/YALb/sP+w/7D/AACw/zAA7P9QAAAAUAAHAFAADwBPAMD/XwCj/73/7f+y/8z/vf++/9L/vv/T/77/0v/n/6D/UADK/1AAAAA="],["MLLLLLLLLLLQ3","pAQsCGQLLAhkCwwK1At0ChALIAuUCqgKwASoCugDEAvoA8AH8APABwgEuAc0BLgHfATQB6QE4Ac=","UACw/1AAsP9QAN3/dwACAP3/bQDg/1AAEgBQALD/fwCw/7D/8/+w//P/sP8NALD/HAC1/1AAyv8="],["MLLLLQ3","5A5cDLANeA3gDLQM6AC0DDABKAx8ATQMMAJcDHwCXAw=","zQCw////bQDg/1AAff9QANP/qP8PALH/CQCw/wAAsP8="]],"w":[57.45,21.46]},"ink":10275.788701168693,"nl":5,"o":5},
  "羔": {"G":{"v":1,"b":[81.0,-117.0,938.0,883.0],"p":[["MLQ3LLLLQ3LLLLLLLQ3LQ3LQ2Q4LQ4Q2LQ2Q3LLQ4LLLLLQ3Q2Q3LLLLQ4L","qA7oA6gO6ANcDjQEvA3ABGwNCAWEDEAENAhABDQIFAd0DRgHMA1cB5wM1AdUDBQIhAtkBzQIZAc0CDQK3A00CswMTAvkC4gKJAmICqAJOAuwCkgMaAu0DFgKvA0QCuQMMAlMC7wIiAp4BogK+AaoCvgGNAv4BtQLRAbMDDwFiA3ABMwNtATEDfwEhA2IBbwM6AXcC+gFeAvoBWwL5AVoC9wFRAvYBUAL2AUwC9gF7Ar8BcAKGAaICvQBiAo8AvAJQALwCZQCBAoAAxwKJAMoCkgDMApEBzAKRAdkB6QCZAfgAtgG5ALcBlQD+AaMAwgHvAMYB7wDGAe8AxgHvAMYB7wDGAdEBxgHRAdABEgBQASkAagDqAGoAwACvANsAtQDlALcA7wC5AM=","wQCw/8EAsP83ADoANQA8AAEAawDi/1AAUABQAFAAsP/BALH/NgA8ADQAPQABAGoA4/9QAFAAUABQALD/vQCw/wUAbQDj/1AAmgBQAD0AzP8xAMD/gwDw/9z/kgC2/yAAuv8oANL/UADjABwAUADC/1AAAABQABoAOQA6ACsARAD8/10Aff8JAMT/yv+6/9n/sP/w/7D/AACw/yEAt/8oALf/KACw/yEAsP8AALD/4/+8/9T/f/9QAIL/UADN/7D/CQCw/xIAsv8VALP/FQCz/wkAsP+w/7D/sP9QAIf/UADl/3T/KQC4/xUAs/8YALT/DQCw/w0AsP8NALD/DQCw/w0AsP+w/7D/sP9QAHL/UADT/7D/CQCw/xIAsv8RALL/EACy/wgAsP8="],["MQ2LQ3Q3Q3Q2Q3Q5","UAM4AVADoAFEAwwCOAMMAigDqAH8AtgAzAJ8AJACDADgAWj/kAEI/4AB+P5sAdT+WAHI/kQBvP5EAaj+RAFc/sQBMP4AAjD+dAIw/vwC4P48A+T/UAPoAFADOAE=","UAAAAFAABABIAFAAvP9QALH/DwC0/xsAuf8lAMD/MQDG/zcAxf82AMD/MQDE/zoA1/9FALD/LQCw/wAAsP/H//P/sP8AALD/JwCw/0oA3P9PAPP/UAD9/1AAAAA="],["MLQ4LQ3Q3Q2Q4","AAdc/wAHXP8AB+j/aAbkAJAFwAEwBRgCKAUYAqwFVAHkBQAA5AUg/+QF5P7wBYT+AAZc/hgGLP5QBiz+kAYs/twGnP4AByz/AAdc/w==","UAAAAFAAAABQABYAQAAxADgAOgAfAFAAav9QALT/4v+w//n/sP8AALD/+/+y/+z/t//f/8//sP8AALD/KgCw/0oA3/9QAPb/UAAAAA=="],["MQ4LQ3Q3Q3Q4","pApI/6QK4P/oCfgA3AjYAWQIIAJcCCAC1AiIAWgJFABoCUz/aAks/2AJ1P5gCcD+YAmU/ngJOP60CTj+9Ak4/mAKkP6kChD/pApI/w==","UAAAAFAAGAA8ADYALwBBABYAUABb/1AAuv/Y/7D/8f+w/wAAsP8EALD/BACw/wAAsP/2/8L/sP8AALD/HACw/z8AzP9QAOz/UAAAAA=="],["MQ4Q4Q3Q3Q3Q4","qA6c/6gOCAAUDrAASA0sAfQMVAHgDGQBSAywAbgL9AGoC/QBbAxsAWQNCACUDSD/mA0E/5wN0P6gDbj+qA2c/tANYP7wDWD+KA5g/ngO2P6oDnD/qA6c/w==","UAAAAFAAHgA0AD4AJgBGACsARAArAEQAIwBIABIAUAAm/0QAx//G/7X/4P+x//L/sP/3/7H/9v+y/+7/t//e/9X/sP8AALD/KwCw/0kA3f9QAPT/UAAAAA=="]],"w":[61.08,21.03]},"ink":8826.418870842748,"nl":5,"o":5},
  "口": {"G":{"v":1,"b":[226.0,-8.0,836.0,840.0],"p":[["MLLLLLLLLQ3","dAQAAmQMAAJkDFALEA38C/ALIA04C1AMsARQDIgDDA2IA+D/0APo/0gEOAB0BHAA","UACw/1AAsP9QAN//cQAAAP3/dQDc/1AAFwBQALD/kgCw/6f/HACz/zcAxf9QAOT/"],["MQ3LLL","dASMC3QEoAuABNQLhAToC2gL6AtoC2ACdARgAg==","UAAAAFAA9/9OAO//QgCw/7D/sP+w/1AAUABQAA=="]],"w":[62.16,24.83]},"ink":4963.845916754356,"nl":2,"o":2},
}
describe('Woodblock 𦉪 frames', () => {
  const sequences = ['𦉪', '⿵𦉪丅', '⿵𦉪十', '⿱羔⿱口⿵𦉪十']
  const face = [50, -120, 950, 880]
  const data = records => ({
    manifest: { constants: { ...smallConstants, STATIC: true }, spelled: [] }, layout: null,
    rec: ch => records[ch] ?? null, hosts: () => [], places: () => [],
  })
  const makeComposer = (options = {}, records = woodblockGeRecords) =>
    new Composer(data(records), { fontStyle: 'woodblock', face, ...options })
  const draw = (key, region = face) => woodblockGeParts(makeComposer(), key, region)
  const width = b => b[2] - b[0], height = b => b[3] - b[1]
  const x = (p, value) => p.target[0] + (value - p.source[0]) / width(p.source) * width(p.target)
  const y = (p, value) => p.target[1] + (value - p.source[1]) / height(p.source) * height(p.target)

  it('uses one nearly square outer frame with centered inner stems for all three forms', () => {
    const drawings = sequences.slice(0, 3).map(key => draw(key))
    for (const [frame, legs, cross] of drawings) {
      expect(frame.target).toEqual(drawings[0][0].target)
      expect(width(frame.target) / height(frame.target)).toBeGreaterThan(0.98)
      expect(width(frame.target) / height(frame.target)).toBeLessThan(1.02)
      const axis = (x(frame, 224) + x(frame, 783)) / 2
      expect(axis).toBeCloseTo(500, 6)
      expect((x(legs, 325) + x(legs, 591)) / 2).toBeCloseTo(axis, 6)
      expect(legs.target[3]).toBeGreaterThan(y(frame, 769))
      expect(legs.target[3]).toBeLessThanOrEqual(y(frame, 796))
      if (cross) expect(x(cross, cross.origin === 'glyph 十' ? 483 : 500)).toBeCloseTo(axis, 6)
    }
    expect(drawings[0][1].target[1]).toBeLessThan(drawings[1][1].target[1])
  })

  it('aligns 丅 and 十 bars and feet, leaves clearance under 儿 and contains the upper stem', () => {
    const ding = draw('⿵𦉪丅'), ten = draw('⿵𦉪十')
    const flatY = (p, sourceY) => {
      const original = partOf(woodblockGeRecords[p.origin.slice(6)].G).contours[0].light
      const i = original.findIndex((v, i) => i % 2 && v === sourceY)
      return y(p, p.part.contours[0].light[i])
    }
    expect(flatY(ding[2], 759)).toBeCloseTo(flatY(ten[2], 477), 6)
    expect(flatY(ding[2], 787)).toBeCloseTo(flatY(ten[2], 500), 6)
    expect(ding[2].target[1]).toBeCloseTo(ten[2].target[1], 6)
    for (const [frame, legs, cross] of [ding, ten]) {
      expect(flatY(cross, cross.origin === 'glyph 十' ? 500 : 787)).toBeLessThan(legs.target[1])
      expect(cross.target[1]).toBeGreaterThan(frame.target[1])
      expect(cross.target[3]).toBeLessThan(y(frame, 769))
      const stemTop = cross.origin === 'glyph 十' ? cross.target[3] : flatY(cross, 787)
      expect(stemTop).toBeGreaterThan(flatY(cross, cross.origin === 'glyph 十' ? 477 : 759))
    }
    expect(ten[2].target[3]).toBeGreaterThan(ding[2].target[3])
    // The synthetic heavy master remains finite and cannot overshoot the mapped top catastrophically.
    expect(pointsBox(ten[2].part.contours[0].heavy)[3]).toBeLessThan(1000)
  })

  it('centers the nested mouth and frame openings with clear bands and a narrower mouth', () => {
    const [top, mouth, frame, legs, ten] = draw(sequences[3])
    expect(width(mouth.target)).toBeLessThan(width(frame.target))
    expect(width(top.target)).toBeCloseTo(width(frame.target), 6)
    expect((x(mouth, 285) + x(mouth, 730)) / 2).toBeCloseTo(500, 6)
    expect((x(frame, 224) + x(frame, 783)) / 2).toBeCloseTo(500, 6)
    expect(top.target[1]).toBeGreaterThan(mouth.target[3])
    expect(mouth.target[1]).toBeGreaterThan(frame.target[3])
    expect(height(frame.target)).toBeGreaterThan(height(mouth.target))
    expect(ten.target[3]).toBeLessThan(legs.target[3])
    const ternary = draw('⿳羔口⿵𦉪十')
    expect(svgPath(ternary)).toBe(svgPath([top, mouth, frame, legs, ten]))
    expect(ternary.map(p => p.branch)).toEqual([[0], [1], [2, 0], [2, 0], [2, 1]])
    expect([top, mouth, frame, legs, ten].map(p => p.branch)).toEqual([[0], [1, 0], [1, 1, 0], [1, 1, 0], [1, 1, 1]])
  })

  it('preserves the same geometry and weights in narrow and shallow regions', () => {
    for (const key of sequences) for (const region of [[450, -80, 650, 700], [100, -80, 900, 180]]) {
      const root = draw(key), nested = draw(key, region)
      nested.forEach((p, i) => {
        mapped(root[i].target, face, region).forEach((v, axis) => expect(p.target[axis]).toBeCloseTo(v, 6))
        expect(p.weight).toEqual(root[i].weight)
        expect(p.fixed).toBe(true)
      })
      const c = makeComposer(), before = svgPath(nested)
      c.balance(nested); c.staticBalance(nested)
      expect(svgPath(nested)).toBe(before)
    }
  })

  it('guards every actual donor against exclusion, missing records and changed outlines', () => {
    for (const key of sequences) {
      for (const donor of woodblockGeSources(key, 'woodblock')) {
        expect(woodblockGeParts(makeComposer({ exclude: [donor] }), key, face)).toBeNull()
        const missing = { ...woodblockGeRecords, [donor]: undefined }
        expect(woodblockGeParts(makeComposer({}, missing), key, face)).toBeNull()
        const changed = { ...woodblockGeRecords, [donor]: { G: { ...woodblockGeRecords[donor].G, p: [] } } }
        expect(woodblockGeParts(makeComposer({}, changed), key, face)).toBeNull()
      }
      for (const excluded of [key, '𦉪'])
        expect(woodblockGeParts(makeComposer({ exclude: [excluded] }), key, face)).toBeNull()
      // 鬲 is not a donor for these Woodblock forms.
      const withoutGe = { ...woodblockGeRecords, 鬲: undefined }
      expect(svgPath(woodblockGeParts(makeComposer({ exclude: ['鬲'] }, withoutGe), key, face))).toBe(svgPath(draw(key)))
    }
    const nativeFrame = { ...woodblockGeRecords, '𦉪': woodblockGeRecords['冂'] }
    expect(woodblockGeParts(makeComposer({}, nativeFrame), '𦉪', face)).toBeNull()
  })

  it('leaves all five comparison faces and unrelated sequences untouched', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      for (const key of sequences) {
        expect(woodblockGeParts(makeComposer({ fontStyle }), key, face)).toBeNull()
        expect(woodblockGeSources(key, fontStyle)).toEqual([])
      }
    }
    expect(woodblockGeParts(makeComposer(), '⿵冂十', face)).toBeNull()
  })

  it('preloads the actual donors, including when the frame is deeply nested', () => {
    for (const key of sequences) {
      const c = makeComposer(), tree = c.parse(`⿰木${key}`)
      expect(designedSources(tree, 'woodblock')).toEqual(expect.arrayContaining(woodblockGeSources(key, 'woodblock')))
    }
  })

  it('renders identical normal and separate paths with correct editable leaf ownership', async () => {
    const entries = [...Object.entries(woodblockGeRecords), ['木', character('木', [[100, 0, 900, 800]])]]
    const source = sourceOver({
      'manifest.json': JSON.stringify({
        format: 7, files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
        constants: { ...smallConstants, STATIC: true }, spelled: [],
      }),
      'layout.json': JSON.stringify(smallLayout), ...shards('g', entries),
    })
    for (const key of sequences) for (const prefix of ['', '⿰木', '⿱木']) {
      const options = { fontStyle: 'woodblock' }
      const normal = await compose(source, prefix + key, options)
      const separate = await compose(source, prefix + key, { ...options, separate: true })
      expect(separate.d).toBe(normal.d)
      expect(separate.cut).toBe(normal.cut)
      expect(separate.missing).toEqual([])
      const frame = separate.parts.find(p => p.origin === 'glyph 冂')
      const legs = separate.parts.find(p => p.origin === 'glyph 儿')
      expect(legs.leaf).toBe(frame.leaf)
      expect(frame.leaf).toBeDefined()
      const cross = separate.parts.find(p => p.origin === 'glyph 十' || p.origin === 'glyph 丅')
      if (cross) expect(cross.leaf).toBe(frame.leaf + 1)
    }
  })
})

describe('C072 ⿵𦉪丅', () => {
  it('fits the complete native frame and hooks into the enclosing component', () => {
    const frame = part('glyph 𦉪', [0, 0, 800, 800], [100, 0, 900, 800], [[0, 0, 800, 800]])
    const glyph = part('glyph 鬲', [0, 0, 800, 1000], [0, 0, 800, 1000],
      Array.from({ length: 9 }, () => [0, 0, 800, 450])).part
    const [out] = COMPONENT_FIXES['⿵𦉪丅'].apply([frame], { glyph: () => glyph, ink: () => 1000 })
    expect(out.part.contours).toEqual([1, 2, 3, 4, 5, 8].map(i => glyph.contours[i]))
    expect((out.target[2] - out.target[0]) / (out.target[3] - out.target[1])).toBeCloseTo(1)
    expect(out.target).toEqual(frame.target)
  })
})

describe('⿵𦉪十', () => {
  const contourBox = c => {
    const xs = [], ys = []
    for (let i = 0; i < c.light.length; i += 2) { xs.push(c.light[i]); ys.push(c.light[i + 1]) }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const drawnBoxOf = (p, k = 0) => {
    const pts = drawnContours(p)[k], xs = [], ys = []
    for (let i = 0; i < pts.length; i += 2) { xs.push(pts[i]); ys.push(pts[i + 1]) }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const polygon = (points, heavy = points) => ({
    ops: points.map((_, i) => ({ code: i ? 'L' : 'M' })),
    light: Float64Array.from(points.flat()),
    heavy: Float64Array.from(heavy.flat()),
    width: null,
  })
  const withHeavy = (p, box) => {
    p.part.contours.forEach((c, i) => {
      const heavy = box(i, c)
      if (heavy) c.heavy = Float64Array.from(heavy.length === 4 ? [heavy[0], heavy[1], heavy[2], heavy[1], heavy[2], heavy[3], heavy[0], heavy[3]] : heavy.flat())
    })
    return p
  }
  // 9-contour Sans-like 鬲 ([3,4,5,8] form 𦉪) and 2-contour 十 ([bar, stem]), with heavy masters.
  // Contour 8 shapes 丿’s curved tail on the left ([183,146]) so clearance over 十’s bar is tested accurately.
  const sansGe = () => {
    const base = part('glyph 鬲', [75, -82, 927, 787], [75, -82, 927, 787], [
      [75, 720, 927, 787], [293, 84, 719, 139], [466, -71, 535, 116],
      [109, -81, 864, 386], [677, -82, 900, 386], [545, 178, 817, 346],
      [282, 505, 728, 602], [211, 450, 803, 658], [183, 146, 438, 352],
    ])
    base.part.contours[8] = polygon(
      [[371, 352], [438, 352], [433, 220], [235, 146], [183, 146], [337, 240]],
      [[350, 342], [472, 342], [450, 210], [250, 116], [210, 116], [320, 230]])
    return withHeavy(base, (i, c) => i === 5 ? [514, 150, 810, 329] : i === 8 ? null : contourBox(c))
  }
  const sansTen = () => withHeavy(part('glyph 十', [55, -80, 952, 839], [55, -80, 952, 839],
    [[55, 389, 952, 466], [461, -80, 542, 839]]),
    i => i === 0 ? [45, 350, 964, 502] : [422, -95, 582, 855])
  // 10-contour Serif-like 鬲 ([3,4,8,9] form 𦉪) and 2-contour 十 ([stem, bar]).
  const serifGe = () => part('glyph 鬲', [79, -81, 936, 829], [79, -81, 936, 829], [
    [285, 138, 738, 213], [466, -65, 530, 168], [79, 740, 936, 829],
    [672, -82, 918, 432], [125, -79, 846, 424], [242, 429, 718, 692],
    [677, 438, 797, 701], [279, 484, 717, 512], [539, 228, 783, 391], [205, 176, 446, 388],
  ]).part
  const serifTen = () => part('glyph 十', [44, -76, 958, 834], [44, -76, 958, 834],
    [[464, -76, 571, 834], [44, 443, 959, 541]]).part

  const fix = COMPONENT_FIXES['⿵𦉪十']
  const composerOf = (ge, ten, ink = ch => ch === '鬲' ? 7000 : 3700) => ({
    glyph: ch => ch === '鬲' ? ge : ch === '十' ? ten : null,
    ink,
  })

  it('sets 十’s bar clear below the inner strokes of 鬲’s 𦉪 frame', () => {
    const ge = sansGe().part, ten = sansTen().part
    const frame = part('glyph 𦉪', [95, 157, 906, 611], [72, -20, 931, 746], [[95, 157, 906, 611]])
    const out = fix.apply([frame], composerOf(ge, ten))
    expect(out).toHaveLength(3)
    const [shell, bar, stem] = out
    expect(shell.origin).toBe('body 鬲')
    shell.target.forEach((v, i) => expect(v).toBeCloseTo(frame.target[i], 6))
    expect(shell.part.contours).toEqual([3, 4, 5, 8].map(i => ge.contours[i]))
    expect([bar.origin, stem.origin]).toEqual(['glyph 十', 'glyph 十'])
    expect(bar.part.contours).toEqual([ten.contours[0]])
    expect(stem.part.contours).toEqual([ten.contours[1]])
    expect([bar.fixed, stem.fixed]).toEqual([true, true])
    // The bar stands where 鬲 draws its 丅 bar; the stem starts in the same place and runs up
    // between 丿 and 乚.
    const frameBox = [109, -82, 900, 386]
    const barBox = drawnBoxOf(bar), stemBox = drawnBoxOf(stem)
    const wantBar = mapped([286, 34, 720, 90], frameBox, frame.target)
    wantBar.forEach((v, i) => expect(barBox[i]).toBeCloseTo(v, 6))
    const slash = drawnBoxOf(shell, 3), hook = drawnBoxOf(shell, 2)
    // The bar stands below both inner strokes, clear of their feet.
    expect(barBox[3]).toBeLessThan(slash[1])
    expect(barBox[3]).toBeLessThan(hook[1])
    expect(stemBox[0]).toBeGreaterThan(slash[2])
    expect(stemBox[2]).toBeLessThan(hook[0])
    expect(stemBox[1]).toBeCloseTo(mapped([466, -71, 535, 116], frameBox, frame.target)[1], 6)
    expect(stemBox[3]).toBeGreaterThan(barBox[3])
    expect(stemBox[3]).toBeLessThan(Math.max(...[3, 4, 5, 8].map(i => mapped(box(ge.contours[i]), frameBox, frame.target)[3])))
  })

  it('supports Serif’s 10-contour 鬲 and swapped 十 stroke order', () => {
    const ge = serifGe(), ten = serifTen()
    const frame = part('glyph 𦉪', [106, 168, 936, 603], [76, 15, 926, 729], [[106, 168, 936, 603]])
    const [shell, bar, stem] = fix.apply([frame], composerOf(ge, ten))
    shell.target.forEach((v, i) => expect(v).toBeCloseTo(frame.target[i], 6))
    expect(shell.part.contours).toEqual([3, 4, 8, 9].map(i => ge.contours[i]))
    expect(bar.part.contours).toEqual([ten.contours[1]])
    expect(stem.part.contours).toEqual([ten.contours[0]])
    const slash = drawnBoxOf(shell, 3), hook = drawnBoxOf(shell, 2)
    const stemBox = drawnBoxOf(stem)
    expect(stemBox[0]).toBeGreaterThan(slash[2])
    expect(stemBox[2]).toBeLessThan(hook[0])
    expect(stemBox[3]).toBeLessThan(Math.max(...[3, 4, 8, 9].map(i => mapped(box(ge.contours[i]), [125, -82, 918, 432], frame.target)[3])))
  })

  it('keeps the frame’s scale in a narrow cell and never rebalances the strokes', () => {
    const ge = sansGe().part, ten = sansTen().part
    const root = part('glyph 𦉪', [95, 157, 906, 611], [72, -20, 931, 746], [[95, 157, 906, 611]])
    const narrow = part('glyph 𦉪', [95, 157, 906, 611], [430, -80, 530, 100], [[95, 157, 906, 611]])
    const [rootShell, rootBar] = fix.apply([root], composerOf(ge, ten))
    const parts = fix.apply([narrow], composerOf(ge, ten))
    const [shell, bar] = parts
    const ratio = (barBox, shellBox) => (barBox[3] - barBox[1]) / (shellBox[3] - shellBox[1])
    expect(ratio(drawnBoxOf(bar), shell.target)).toBeCloseTo(ratio(drawnBoxOf(rootBar), rootShell.target), 6)
    const before = parts.map(p => p.target.slice())
    Composer.prototype.balanceScaled.call({ C: { STEM_CURVE: [[85.34, -1.324], [86.93, -1.914]] }, stem0: [[80.702, 160], [82.142, 159]] }, parts)
    parts.forEach((p, i) => expect(p.target).toEqual(before[i]))
  })

  it('lists the three 鬲-based faces’ 鬲 and 十 digests and leaves missing, unsupported, or unmatched glyphs alone', () => {
    expect(fix.glyphs['鬲']).toHaveLength(3)
    expect(fix.glyphs['十']).toHaveLength(3)
    const frame = part('glyph 𦉪', [0, 0, 800, 800], [100, 0, 900, 800], [[0, 0, 800, 800]])
    expect(fix.apply([frame], composerOf(null, sansTen().part))).toEqual([frame])
    expect(fix.apply([frame], composerOf(sansGe().part, null))).toEqual([frame])
    const kaishoGe = part('glyph 鬲', [0, 0, 800, 800], [0, 0, 800, 800], Array.from({ length: 5 }, () => [0, 0, 800, 450])).part
    expect(fix.apply([frame], composerOf(kaishoGe, sansTen().part))).toEqual([frame])
    const oneStrokeTen = part('glyph 十', [0, 0, 800, 800], [0, 0, 800, 800], [[0, 0, 800, 800]]).part
    expect(fix.apply([frame], composerOf(sansGe().part, oneStrokeTen))).toEqual([frame])
    // A 9-contour 鬲 paired with Serif-ordered 十 strokes passes both digests, but its first
    // contour is the tall stem, so the pairing guard leaves the drawing alone.
    const swapped = withHeavy(part('glyph 十', [55, -80, 952, 839], [55, -80, 952, 839],
      [[461, -80, 542, 839], [55, 389, 952, 466]]), () => null)
    expect(fix.apply([frame], composerOf(sansGe().part, swapped.part))).toEqual([frame])
    const other = [[0, 0]]
    expect(fix.glyphs['十']).not.toContain(outlineDigest(other))
    const parts = [frame]
    expect(componentFix('⿵𦉪十', parts, { glyphRecord: ch => ch === '十' ? { p: other } : null })).toBe(parts)
  })
})
describe('C049 ⿱𰀁口', () => {
  it('gives the 口 the width and height 亮 sets, with 𰀁’s stem meeting its top', () => {
    const top = part('learned 𤆖', [72, 198, 940, 834], [66, 284, 935, 842], [[72, 198, 940, 834]])
    const mouth = part('learned 吂', [175, -79, 829, 309], [173, -80, 833, 266], [[175, -79, 829, 309]])
    const out = COMPONENT_FIXES['⿱𰀁口'].apply([top, mouth], { face: [38, -81, 967, 840] })
    const t = out[1].target
    expect(t[1]).toBeCloseTo(-81, 6)
    expect(t[2] - t[0]).toBeCloseTo(0.71 * 929, 6)
    expect(t[3] - t[1]).toBeCloseTo(0.38 * 921, 6)
    // 𰀁's stem overlaps the 口's top edge, so the pair joins.
    expect(out[0].target[1]).toBeLessThan(t[3])
  })
})

describe('⿻屮一', () => {
  // 屮's arms stand on feet 60 units below the base, whose underside is at 300, and the stem's foot is at 0.
  const source = [0, 0, 1000, 1000], target = [100, 200, 600, 700]
  const ARMS = { left: [0, 240, 80, 900], right: [920, 240, 1000, 900], base: [0, 300, 1000, 380], stem: [460, 0, 540, 1000] }
  const sprout = () => {
    const drawn = part('glyph 屮', source, target, Object.values(ARMS))
    for (const contour of drawn.part.contours) contour.ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
    return drawn
  }
  const line = () => part('glyph 一', [50, 400, 950, 470], [130, 330, 570, 365], [[50, 400, 950, 470]])
  for (const [fontStyle, feet] of [['sans', 0], ['regular', 0.35]]) {
    it(`crosses the stem below the base, clear of the arms (${fontStyle})`, () => {
      const [body, bar] = COMPONENT_FIXES['⿻屮一'].apply([sprout(), line()], { fontStyle })
      const [left, right, base, stem] = body.part.contours.map(contour => targetBox(body, contour))
      const middle = (bar.target[1] + bar.target[3]) / 2
      expect((base[1] - middle) / (base[1] - stem[1])).toBeCloseTo(0.38, 2)
      expect(bar.target[3] - bar.target[1]).toBeCloseTo(35, 6)
      expect(bar.target[3]).toBeLessThan(Math.min(left[1], right[1]))
      expect(base[1] - left[1]).toBeCloseTo(30 * feet, 0)
      expect(bar.target[0]).toBeLessThan(left[0])
      expect(bar.target[2]).toBeGreaterThan(right[2])
    })
  }
  it('leaves the parts alone where 屮 is not drawn from its own glyph', () => {
    const parts = [part('learned 𦫹', source, target, Object.values(ARMS)), line()]
    expect(COMPONENT_FIXES['⿻屮一'].apply(parts, { fontStyle: 'sans' })).toBe(parts)
  })
})

describe('C080 ⿻一止', () => {
  // 止's strokes in font units, in the order each face numbers them; the 一 from 吏. The right bar
  // starts inside the stem, as Serif's does.
  const STROKES = { right: [520, 407, 921, 487], base: [38, -82, 967, -3], stem: [502, -43, 583, 840], left: [182, -40, 261, 609] }
  const ORDERS = { serif: ['right', 'base', 'stem', 'left'], sans: ['stem', 'left', 'right', 'base'] }
  // Drawn at half size and offset, so a mix-up of source and target units shows.
  const target = [100, 200, 564.5, 661]
  const stop = order => part('glyph 止', [38, -82, 967, 840], target, order.map(name => STROKES[name]))
  const line = () => part('overlay 吏', [65, 674, 931, 743], [130, 500, 563, 534.5], [[65, 674, 931, 743]])
  const fix = COMPONENT_FIXES['⿻一止']
  const fromTop = y => (target[3] - y) / (target[3] - target[1])
  for (const [face, order] of Object.entries(ORDERS)) {
    it(`crosses a third of the way down, with 止’s right bar and left stroke set as 正 sets them (${face} order)`, () => {
      const [bar, body] = fix.apply([line(), stop(order)])
      const at = Object.fromEntries(order.map((name, index) => [name, targetBox(body, body.part.contours[index])]))
      expect(fromTop((bar.target[1] + bar.target[3]) / 2)).toBeCloseTo(0.33, 2)
      const intoGap = y => (bar.target[1] - y) / (bar.target[1] - at.base[3])
      expect(intoGap((at.right[1] + at.right[3]) / 2)).toBeCloseTo(0.46, 2)
      expect(intoGap(at.left[3])).toBeCloseTo(0.285, 2)
      expect(bar.target[3] - bar.target[1]).toBeCloseTo(34.5, 6)
      expect(at.stem[3]).toBeCloseTo(target[3], 6)
      expect(at.base[1]).toBeCloseTo(target[1], 6)
    })
  }
  it('moves the same strokes where the face joins 止 into one outline, keeping the left stroke’s head', () => {
    // Noto Sans CJK's 止 as one outline, with a head on the left stroke from 640 down to 600.
    const outline = [188, 600, 188, 44, 49, 44, 49, -30, 949, -30, 949, 44, 577, 44, 577, 430, 905, 430, 905, 505,
      577, 505, 577, 837, 499, 837, 499, 44, 265, 44, 265, 619, 210, 640]
    const light = Float64Array.from(outline), heavy = light.map((v, i) => i % 2 ? v - 6 : v + 4)
    const contour = { ops: outline.filter((_, i) => i % 2 === 0).map((_, i) => ({ code: i ? 'L' : 'M' })), light, heavy, width: null }
    const source = [49, -30, 949, 837], joined = placed(makePart([contour], source), source, target, 0, 'glyph 止')
    const [bar, body] = fix.apply([line(), joined])
    const sy = (target[3] - target[1]) / (source[3] - source[1])
    const at = index => target[1] + (body.part.contours[0].light[index * 2 + 1] - source[1]) * sy
    const intoGap = y => (bar.target[1] - y) / (bar.target[1] - at(5))
    expect(fromTop((bar.target[1] + bar.target[3]) / 2)).toBeCloseTo(0.33, 2)
    expect(intoGap((at(8) + at(9)) / 2)).toBeCloseTo(0.46, 2)
    expect(intoGap(at(16))).toBeCloseTo(0.285, 2)
    expect(at(16) - at(0)).toBeCloseTo(40 * sy, 6)
    expect(at(12)).toBeCloseTo(target[3], 6)
    expect(at(1)).toBeCloseTo(target[1] + 74 * sy, 6)
    // The bar's joins slide down the stem's edge with it.
    expect(at(7)).toBeCloseTo(at(8), 6)
    expect(at(10)).toBeCloseTo(at(9), 6)
    // The heavy master moves with the light one.
    const moved = body.part.contours[0]
    for (const index of [8, 16, 1]) expect(moved.heavy[index * 2 + 1] - moved.light[index * 2 + 1]).toBeCloseTo(-6, 6)
  })
  it('leaves an outline it cannot read alone', () => {
    const three = part('glyph 止', [38, -82, 967, 840], target, [STROKES.stem, STROKES.left, STROKES.base])
    const parts = [line(), three]
    expect(fix.apply(parts)).toBe(parts)
  })
  it('widens a narrow 一 bar across the available region when composed under a wide top', () => {
    const region = [100, 100, 900, 420]
    const narrowBar = part('glyph 一', [65, 674, 931, 743], [320, 260, 680, 300], [[65, 674, 931, 743]])
    const centeredStop = part('glyph 止', [38, -82, 967, 840], [310, 100, 690, 420], ORDERS.serif.map(name => STROKES[name]))
    const [bar] = fix.apply([narrowBar, centeredStop], null, region)
    expect(bar.target[0]).toBeCloseTo(116, 6)
    expect(bar.target[2]).toBeCloseTo(884, 6)
    // Stroke alias ⿻㇐止 routes to the same crossing layout.
    const aliasFix = componentFix('⿻㇐止', [narrowBar, centeredStop], {
      glyphRecord: ch => ch === '止' ? { p: [['M', []]] } : null,
      face: region,
    }, region)
    expect(aliasFix).toEqual([narrowBar, centeredStop])
  })
  it('gives ⿻一止 78% height and seats a steep ㇒ in ⿱㇒⿻一止 without bypassing 丿 exclusion', () => {
    const region = [100, 100, 900, 500]
    const slash = part('host 采', [0, 0, 400, 100], [200, 420, 800, 480], [[0, 0, 400, 100]])
    const bar = part('glyph 一', [65, 674, 931, 743], [116, 300, 884, 340], [[65, 674, 931, 743]])
    const body = part('glyph 止', [38, -82, 967, 840], [160, 100, 840, 380], ORDERS.serif.map(name => STROKES[name]))
    const pieFix = COMPONENT_FIXES['⿱㇒⿻一止']
    const [nextSlash, nextBar, nextStop] = pieFix.apply([slash, bar, body], {
      excluded: ch => ch === '丿',
      glyph: ch => ch === '丿' ? slash.part : null,
      ink: () => 1,
    }, region)
    expect(nextSlash.origin).toBe('host 采')
    expect(nextStop.target[3]).toBeCloseTo(100 + 0.78 * 400, 6)
    expect((nextSlash.target[2] - nextSlash.target[0]) / (nextSlash.target[3] - nextSlash.target[1])).toBeLessThanOrEqual(1.5)
    expect(nextBar.target[1]).toBeLessThan(nextStop.target[3])
  })
  it('lists all six faces’ 止 and leaves any other outline alone', () => {
    expect(fix.glyphs['止']).toHaveLength(6)
    const other = [[0, 0]]
    expect(fix.glyphs['止']).not.toContain(outlineDigest(other))
    const parts = [line(), stop(ORDERS.serif)]
    expect(componentFix('⿻一止', parts, { glyphRecord: ch => ch === '止' ? { p: other } : null, face: [38, -81, 967, 840] })).toBe(parts)
  })
})

describe('C073 ⿸⿹丅丿丨', () => {
  const polygon = points => {
    const light = Float64Array.from(points.flat())
    return { ops: points.map((_, i) => ({ code: i ? 'L' : 'M' })), light, heavy: light.slice(), width: null }
  }
  // 丅 with an 80-wide stem under its bar's middle, 160 wide in the heavy master.
  const tee = () => {
    const p = part('glyph 丅', [52, -80, 949, 748], [100, -80, 500, 840], [[52, 672, 949, 748], [456, -80, 536, 706]])
    p.part.contours[1].heavy = Float64Array.from([416, -80, 576, -80, 576, 706, 416, 706])
    return p
  }
  // 丿 as the faces draw it: an upright 80-wide head on the right, a tail sweeping to the lower left.
  const slashBox = [220, -71, 588, 815]
  const slash = () => placed(makePart([polygon([[508, 815], [588, 815], [588, 300], [260, -71], [220, -40], [508, 330]])], slashBox), slashBox, [600, 0, 900, 700], 0, 'glyph 丿')
  const stroke = () => part('learned 介', [500, 0, 560, 300], [550, 300, 600, 500], [[500, 0, 560, 300]])
  const line = part('glyph 丨', [459, -80, 539, 839], [459, -80, 539, 839], [[459, -80, 539, 839]]).part
  const composer = { face: [38, -81, 967, 840], glyph: ch => ch === '丨' ? line : null, ink: () => 1000, weighted: false }
  const fix = COMPONENT_FIXES['⿸⿹丅丿丨']
  /** The 丿's head as drawn: the ink above its turn, [left, right] in target units. */
  const headOf = p => {
    const xs = [], light = p.part.contours[0].light, scale = (p.target[2] - p.target[0]) / (p.source[2] - p.source[0])
    for (let i = 0; i < light.length; i += 2) if (light[i + 1] > 400) xs.push(p.target[0] + (light[i] - p.source[0]) * scale)
    return [Math.min(...xs), Math.max(...xs)]
  }
  /** The stem's middle and the strokes' width in a cell `width` wide starting at `x`. */
  const stemIn = (x, width, weighted) => {
    const sx = (0.94 * width) / (949 - 52)
    return { sx, middle: x + 0.06 * width + (496 - 52) * sx, thick: weighted ? Math.min(80, 160 * sx) : 80 * sx }
  }

  it('hangs the 丿 and the 丨 either side of the stem at its width, in a static face', () => {
    // A cell offset from the origin and narrower than the face, as the left of 𡉹 is drawn.
    const region = [100, -80, 500, 840], height = 920, { middle, thick } = stemIn(100, 400, false)
    const [bar, left, right] = fix.apply([tee(), slash(), stroke()], composer, region)
    expect(bar.target).toEqual([124, -80, 500, 840])
    expect(right.origin).toBe('glyph 丨')
    // The three strokes are one width.
    const head = headOf(left)
    expect(head[1] - head[0]).toBeCloseTo(thick, 6)
    expect(right.target[2] - right.target[0]).toBeCloseTo(thick, 6)
    // The white either side of the stem is shared out in the rule's proportions.
    expect(middle - thick / 2 - head[1]).toBeCloseTo(0.38 * (middle - 100 - 1.5 * thick), 6)
    expect(right.target[0] - (middle + thick / 2)).toBeCloseTo(0.53 * (500 - middle - 1.5 * thick), 6)
    // The tail is drawn in to the cell's left edge; the head keeps its shape.
    expect(left.target[0]).toBeCloseTo(100, 6)
    expect(left.source[2] - left.source[0]).toBeLessThan(588 - 220)
    expect(Array.from(left.part.contours[0].light.slice(0, 6))).toEqual([508, 815, 588, 815, 588, 300])
    expect(left.target[1]).toBeCloseTo(-80 + 0.07 * height, 6)
    expect(right.target[1]).toBeCloseTo(-80 + 0.11 * height, 6)
    for (const p of [left, right]) expect(p.target[3]).toBeCloseTo(840 - 0.24 * height, 6)
  })
  /** The parts as the sans face's balance leaves them, weighted for a drawing of `density`. */
  const balanced = parts => {
    Composer.prototype.balanceScaled.call({ C: { STEM_CURVE: [[85.34, -1.324], [86.93, -1.914]] }, stem0: [[80.702, 160], [82.142, 159]] }, parts)
    return parts
  }
  /** A part's ink at half its height as drawn: [left, right]. */
  const inkOf = (p, k = 0) => {
    const points = drawnContours(p)[k], y = (p.target[1] + p.target[3]) / 2, xs = []
    for (let i = 0; i < points.length; i += 2) {
      const j = (i + 2) % points.length, y1 = points[i + 1], y2 = points[j + 1]
      if (y1 !== y2 && (y1 - y) * (y2 - y) <= 0) xs.push(points[i] + (points[j] - points[i]) * (y - y1) / (y2 - y1))
    }
    return [Math.min(...xs), Math.max(...xs)]
  }
  /** 丅, 丿 and 丨 as a weighted face holds them: ink for the balance to read, and heavy masters. */
  const weightedParts = () => {
    const bar = { ...tee(), native: 3678 }, left = { ...slash(), native: 2123 }
    left.part.contours[0].heavy = Float64Array.from([468, 815, 628, 815, 628, 300, 280, -71, 200, -40, 468, 330])
    const heavyLine = part('glyph 丨', [459, -80, 539, 839], [459, -80, 539, 839], [[459, -80, 539, 839]]).part
    heavyLine.contours[0].heavy = Float64Array.from([419, -80, 579, -80, 579, 839, 419, 839])
    return { parts: [bar, left, stroke()], composer: { ...composer, weighted: true, glyph: ch => ch === '丨' ? heavyLine : null } }
  }

  it('places the strokes for the stem’s own width in a weighted face, a stroke’s 0.8 clear of the stem', () => {
    const { sx, middle, thick } = stemIn(100, 500, true), { parts, composer: weighted } = weightedParts()
    const [, left, right] = fix.apply(parts, weighted, [100, -80, 600, 840])
    expect(thick).toBe(80)
    // 53% of the white would leave less than 0.8 of a stroke.
    expect(0.53 * (600 - middle - 1.5 * thick)).toBeLessThan(0.8 * thick)
    expect((right.target[0] + right.target[2]) / 2 - thick / 2 - (middle + thick / 2)).toBeCloseTo(0.8 * thick, 6)
    // Both are drawn at 丅's scale for the balance to weight, the 丿's head a stroke and the gap left of the stem's middle.
    const head = headOf(left)
    expect(head[1] - head[0]).toBeCloseTo(80 * sx, 6)
    expect(right.target[2] - right.target[0]).toBeCloseTo(80 * sx, 6)
    expect(middle - thick - (head[0] + head[1]) / 2).toBeCloseTo(0.38 * (middle - 100 - 1.5 * thick), 6)
  })
  it('ends the three strokes at one width once the balance has weighted them', () => {
    // A cell wide enough for the stem's own width, and two where the heavy master stops it short.
    for (const width of [500, 300, 220]) {
      const { thick } = stemIn(100, width, true), { parts, composer: weighted } = weightedParts()
      const [bar, left, right] = balanced(fix.apply(parts, weighted, [100, -80, 100 + width, 840]))
      const stem = inkOf(bar, 1), line = inkOf(right), stemWidth = stem[1] - stem[0]
      if (width < 400) expect(stemWidth).toBeCloseTo(thick, 6)
      expect(line[1] - line[0]).toBeCloseTo(stemWidth, 6)
      const head = headOf({ ...left, part: { contours: [{ light: drawnContours(left)[0] }] }, source: left.target })
      expect(head[1] - head[0]).toBeCloseTo(stemWidth, 0)
      // The 丨 stands clear of the stem and inside the cell.
      expect(line[0]).toBeGreaterThan(stem[1])
      expect(line[1]).toBeLessThan(100 + width)
    }
  })
  it('keeps the 丿 inside a cell too narrow for its tail', () => {
    const { parts, composer: weighted } = weightedParts()
    const [, left] = fix.apply(parts, weighted, [100, -80, 200, 840])
    expect(left.target[0]).toBeGreaterThanOrEqual(100)
    expect(left.target[2]).toBeGreaterThan(left.target[0])
  })
  it('leaves a drawing without the three parts, or without one stroke to read, alone', () => {
    const region = [100, -80, 500, 840]
    for (const parts of [[tee(), stroke()], [tee(), slash(), stroke(), stroke()]]) expect(fix.apply(parts, composer, region)).toBe(parts)
    const parts = [tee(), slash(), stroke()]
    expect(fix.apply(parts, { ...composer, glyph: () => null }, region)).toBe(parts)
    // A 丅 with two stems has no one stem to measure.
    const forked = [part('glyph 丅', [52, -80, 949, 748], region, [[52, 672, 949, 748], [300, -80, 380, 706], [600, -80, 680, 706]]), slash(), stroke()]
    expect(fix.apply(forked, composer, region)).toBe(forked)
  })
  it('lists the four faces’ glyphs', () => {
    for (const ch of ['丅', '丿', '丨']) expect(fix.glyphs[ch]).toHaveLength(4)
  })
})

describe('C070 ⿵冂丨', () => {
  it('runs the 丨 up to the frame’s top bar', () => {
    const frame = part('learned 円', [90, -81, 916, 772], [94, -60, 926, 768], [[90, -81, 916, 772]])
    const bar = part('glyph 丨', [458, -80, 539, 839], [456, -27, 531, 509], [[458, -80, 539, 839]])
    const out = COMPONENT_FIXES['⿵冂丨'].apply([frame, bar])
    expect(out[1].target[3]).toBeCloseTo(768, 6)
    expect(out[1].target[1]).toBeCloseTo(-27, 6)
    expect(out[1].target[0]).toBeCloseTo(456, 6)
  })
})










it('C085 keeps the mouth bottom clear of the earth foot', () => {
  const mouth = part('glyph 口', [0, 0, 750, 790], [100, 0, 850, 790], [[0, 0, 750, 790]])
  const earth = part('glyph 土', [0, 0, 900, 870], [50, 0, 950, 870], [[0, 0, 900, 70], [400, 0, 480, 870]])
  const [a, b] = COMPONENT_FIXES['⿻口土'].apply([mouth, earth], { face: [0, 0, 1000, 900] })
  expect(a.target[1] - b.target[1]).toBeGreaterThan(200)
  expect(b.target[3] - a.target[3]).toBeGreaterThan(100)
  expect(a.target[0]).toBeGreaterThan(b.target[0])
  expect(a.target[2]).toBeLessThan(b.target[2])
})





it('C049 sets two equal bars and a stem that reaches the mouth', () => {
  const contour = (x0, y0, x1, y1) => {
    const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
    return { ops: [], light, heavy: light.slice(), width: null }
  }
  const cap = placed(makePart([contour(60, 600, 940, 680), contour(60, 380, 940, 460), contour(450, 200, 550, 620)]),
    [60, 200, 940, 680], [60, 200, 940, 680], 0, 'learned 𤆖')
  const mouth = part('learned 吂', [0, 0, 800, 300], [100, -80, 900, 220], [[0, 0, 800, 300]])
  const [top, lower] = COMPONENT_FIXES['⿱𰀁口'].apply([cap, mouth], { face: [38, -81, 967, 840] })
  const boxes = top.part.contours.map(contour => targetBox(top, contour)).sort((l, r) => l[1] - r[1])
  // Two bars of one span, and a stem that stands on the mouth's top edge.
  const faceWidth = 967 - 38, faceHeight = 840 + 81
  expect(boxes.filter(box => box[2] - box[0] > 0.5 * faceWidth && box[3] - box[1] < 0.2 * faceHeight)).toHaveLength(2)
  // The stem's foot reaches into the mouth's top bar.
  expect(boxes[0][1]).toBeLessThanOrEqual(lower.target[3] + 1)
})




describe('C219 ⿲木十木', () => {
  it('gives the middle 十 the gap the two 木 leave', () => {
    const left = part('host 椵', [0, 0, 1000, 1000], [38, 40, 352, 962], [[38, 40, 352, 962]])
    const middle = part('glyph 十', [0, 0, 1000, 1000], [397, 40, 606, 962], [[397, 40, 606, 962]])
    const right = part('host 楙', [0, 0, 1000, 1000], [653, 40, 967, 962], [[653, 40, 967, 962]])
    const [, fixed] = componentFix('⿲木十木', [left, middle, right], { glyphRecord: () => null })
    expect(fixed.target[2] - fixed.target[0]).toBeCloseTo((653 - 352) * 0.9, 6)
    expect((fixed.target[0] + fixed.target[2]) / 2).toBeCloseTo((352 + 653) / 2, 6)
  })
})

describe('爨 in a sparse Pen export', () => {
  const node = ['⿱', ['⿱', ['⿴', '𦥑', '同'], '冖'], '𤍾']
  const region = [0, 0, 1000, 1000]
  const manifest = { composer: { font_sha256: { 'KureedoFull-Regular.ttf': '737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6' } } }
  const composer = { fontStyle: 'pen-writing', data: { manifest }, C: { face: region }, excluded: () => false, glyphRecord: () => null }
  it('draws the four stored groups at the root and inside another glyph', () => {
    for (const root of [true, false]) {
      const parts = Composer.prototype.cuanParts.call(composer, node, region, root)
      expect(parts.map(p => p.origin)).toEqual(['爨 𦥑', '爨 同', '爨 冖', '爨 𤍾'])
      expect(parts.every(p => p.target.every(Number.isFinite))).toBe(true)
    }
  })
  it('requires matching outlines or the verified sparse Pen source', () => {
    for (const change of [
      { excluded: ch => ch === '爨' }, { glyphRecord: () => ({ p: [] }) }, { data: {} },
      { fontStyle: 'regular' }, { data: { manifest: { composer: { font_sha256: { 'KureedoFull-Regular.ttf': 'other' } } } } },
    ]) {
      expect(Composer.prototype.cuanParts.call({ ...composer, ...change }, node, region, true)).toBeNull()
    }
  })
  it('stores four valid Woodblock 爨 groups', () => {
    expect(cuanForms.woodblock.digest).toBe('ed4f095bc7002021b2c9984b21299e9ebfbba0161d235b3abf0a6e2d2a5bd5c7')
    expect(cuanForms.woodblock.groups).toHaveLength(4)
    for (const group of cuanForms.woodblock.groups) {
      expect(group.b.every(Number.isFinite)).toBe(true)
      expect(group.p.length).toBeGreaterThan(0)
      const decoded = union(partOf(group).contours.map(c => pointsBox(c.light)))
      expect(decoded[2] - decoded[0]).toBeCloseTo(group.b[2] - group.b[0], 0)
      expect(decoded[3] - decoded[1]).toBeCloseTo(group.b[3] - group.b[1], 0)
    }
  })
})

it('opens both gaps around 从 while preserving the bars of ⿱一丛', () => {
  const frame = [0, 0, 1000, 1000]
  const top = part('glyph 一', frame, frame, [[40, 920, 960, 980]])
  const lower = part('glyph 丛', frame, frame, [[20, 0, 980, 50], [120, 70, 450, 910], [520, 70, 930, 910]])
  for (const fontStyle of ['sans', 'serif']) {
    const [bar, inset] = COMPONENT_FIXES['⿱一丛'].apply([top, lower], { fontStyle })
    expect(bar).toBe(top)
    expect(inset.part.contours[0]).toEqual(lower.part.contours[0])
    expect(inset.target[3]).toBeCloseTo(box(inset.part.contours[1])[3])
    for (const contour of inset.part.contours.slice(1)) {
      expect(box(contour)[1]).toBeGreaterThan(110)
      expect(box(contour)[3]).toBeLessThan(884)
    }
  }
})

describe('⿰舟邊', () => {
  const em = [0, 0, 1000, 1000]
  const boat = part('learned 艭', em, [59, -37, 346, 770], [em])
  const border = part('glyph 邊', em, [402, -4, 944, 772], [[0, 0, 1000, 300], [350, 400, 900, 1000]])

  it('closes the excess gap in FangSong and Pen while leaving Sans and Serif alone', () => {
    const gapOf = ([l, r]) => r.target[0] - l.target[2]
    for (const fontStyle of ['fangsong', 'pen-writing']) {
      const fixed = componentFix('⿰舟邊', [boat, border], { fontStyle })
      expect(gapOf(fixed)).toBeLessThan(gapOf([boat, border]))
      expect(gapOf(fixed)).toBeCloseTo(0.018 * (944 - 59), 5)
    }
    for (const fontStyle of ['sans', 'serif']) {
      expect(componentFix('⿰舟邊', [boat, border], { fontStyle })).toEqual([boat, border])
    }
  })

  it('expands Regular ⿰舟邊 to a full two-column frame at root without squashing 邊 contours', () => {
    const face = [89, -56, 915, 800]
    const [left, right] = componentFix('⿰舟邊', [boat, border], { fontStyle: 'regular', face }, face)
    // Contours stay intact (no vertical 辶 squash).
    expect(right.part).toBe(border.part)
    expect(right.target[3] - right.target[1]).toBeGreaterThan(880)
    expect(right.target[2] - right.target[0]).toBeGreaterThan(580)
    expect(left.target[2]).toBeLessThan(right.target[0])
    // Nested placements stay within their allocated region.
    const nested = [327, -21, 914, 784]
    const [nLeft, nRight] = componentFix('⿰舟邊', [
      part('host 艭', em, [327, -21, 573, 784], [em]),
      part('glyph 邊', em, [596, -21, 914, 784], [em]),
    ], { fontStyle: 'regular', face }, nested)
    expect(nLeft.target[0]).toBeCloseTo(nested[0], 6)
    expect(nRight.target[2]).toBeCloseTo(nested[2], 6)
    expect(nRight.target[1]).toBeCloseTo(nested[1], 6)
    expect(nRight.target[3]).toBeCloseTo(nested[3], 6)
  })
})

describe('日進斗金 ⿱⿰日斗⿺辶⿰隹金', () => {
  const frame = [0, 0, 1000, 1000]
  const sample = origin => part(origin, frame, frame, [[100, 100, 900, 900]])
  const five = () => ['host 旰', 'host 枓', 'glyph 辶', 'learned 䳡', 'learned 唫'].map(sample)

  it('places all five leaves in reading order across all five faces and nested regions', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      for (const region of [[38, -81, 967, 840], [450, 0, 950, 800]]) {
        const boxes = incomeBoxes(INCOME_IDS, fontStyle, region)
        expect(boxes).toHaveLength(5)
        const out = COMPONENT_FIXES[INCOME_IDS].apply(five(), { fontStyle }, region)
        expect(out.map(p => p.target)).toEqual(boxes)
        const [day, dou, walk, bird, gold] = out.map(p => p.target)
        // 日 beside 斗 on the top row, clear of 辶, 隹 and 金 below.
        expect(day[2]).toBeLessThan(dou[0])
        expect(day[1]).toBeGreaterThan(walk[3])
        expect(dou[1]).toBeGreaterThan(bird[3])
        expect(dou[1]).toBeGreaterThan(gold[3])
        // 辶 spans beneath both 隹 and 金, with 隹 clear of 金 horizontally.
        expect(walk[0]).toBeLessThan(bird[0])
        expect(walk[2]).toBeGreaterThan(gold[2])
        expect(walk[1]).toBeLessThan(bird[1])
        expect(walk[1]).toBeLessThan(gold[1])
        expect(bird[2]).toBeLessThan(gold[0])
      }
    }
  })

  it('insets left and top edges when nested inside a larger face', () => {
    const face = [38, -81, 967, 840]
    const rightRegion = [450, -81, 967, 840]
    const lowerRegion = [38, -81, 967, 580]
    const rightBoxes = incomeBoxes(INCOME_IDS, 'sans', rightRegion, face)
    const rootRight = incomeBoxes(INCOME_IDS, 'sans', rightRegion)
    expect(rightBoxes[2][0]).toBeGreaterThan(rootRight[2][0])
    expect(rightBoxes[1][3]).toBeCloseTo(rootRight[1][3], 6)
    const lowerBoxes = incomeBoxes(INCOME_IDS, 'sans', lowerRegion, face)
    const rootLower = incomeBoxes(INCOME_IDS, 'sans', lowerRegion)
    expect(lowerBoxes[1][3]).toBeLessThan(rootLower[1][3])
    expect(lowerBoxes[2][0]).toBeCloseTo(rootLower[2][0], 6)
  })

  it('handles encoded 𪰍 top pair and ignores unrecognized layouts or the swapped IDS', () => {
    const region = [89, -56, 915, 800]
    const four = ['glyph 𪰍', 'glyph 辶', 'learned 䳡', 'learned 唫'].map(sample)
    const out = COMPONENT_FIXES[INCOME_IDS].apply(four, { fontStyle: 'regular' }, region)
    const boxes = incomeBoxes(INCOME_IDS, 'regular', region)
    expect(out[0].target).toEqual(union([boxes[0], boxes[1]]))
    expect(out.slice(1).map(p => p.target)).toEqual(boxes.slice(2))

    const splitComposer = {
      fontStyle: 'regular',
      face: region,
      drawNode: () => [sample('learned 㫑'), sample('learned 斘')],
    }
    const splitOut = COMPONENT_FIXES[INCOME_IDS].apply(four, splitComposer, region)
    expect(splitOut).toHaveLength(5)
    expect(splitOut.map(p => p.target)).toEqual(boxes)

    const misshapedFive = ['glyph 𪰍', 'glyph 辶', 'learned 䳡', 'learned 唫', 'glyph 一'].map(sample)
    expect(COMPONENT_FIXES[INCOME_IDS].apply(misshapedFive, { fontStyle: 'regular' }, region)).toBe(misshapedFive)

    const unrelated = ['glyph 日', 'glyph 辶', 'learned 䳡', 'learned 唫'].map(sample)
    expect(COMPONENT_FIXES[INCOME_IDS].apply(unrelated, { fontStyle: 'regular' }, region)).toBe(unrelated)
    expect(incomeBoxes('⿰⿱日斗⿱進金', 'regular', region)).toBeNull()
  })
})

describe('ムーブメント ⿻Mo', () => {
  const frame = [0, 0, 1000, 1000]
  const sample = origin => part(origin, frame, frame, [[100, 100, 900, 900]])

  it('centers o inside a full-width M across all five faces and insets nested edges', () => {
    const face = [50, -80, 950, 840]
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      const parts = [sample('glyph M'), sample('glyph o')]
      const out = COMPONENT_FIXES['⿻Mo'].apply(parts, { fontStyle, face }, face)
      const [m, o] = out.map(p => p.target)
      expect((m[0] + m[2]) / 2).toBeCloseTo((o[0] + o[2]) / 2, 4)
      expect(o[0]).toBeGreaterThan(m[0])
      expect(o[2]).toBeLessThan(m[2])
      expect(o[1]).toBeGreaterThan(m[1])
      expect(o[3]).toBeLessThan(m[3])
    }
    const nested = moOverlayBoxes('⿻Mo', [450, -80, 950, 560], face)
    const root = moOverlayBoxes('⿻Mo', [450, -80, 950, 560])
    expect(nested[0][0]).toBeGreaterThan(root[0][0])
    expect(nested[0][3]).toBeLessThan(root[0][3])
    expect(moOverlayBoxes('⿻Mo2', face, face)).toBeNull()
  })
})

describe('吉祥如意 ⿳士⿲女口意祥', () => {
  const frame = [0, 0, 1000, 1000]
  const sample = origin => part(origin, frame, frame, [[100, 100, 900, 900]])
  const tree = ['⿳', '士', ['⿲', '女', '口', '意'], '祥']
  const styles = ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']
  const makeComposer = fontStyle => {
    const face = [50, -80, 950, 840]
    const composer = Object.create(Composer.prototype)
    composer.fontStyle = fontStyle
    composer.face = face
    composer.excluded = () => false
    composer.glyph = ch => sample(`glyph ${ch}`).part
    composer.glyphRecord = () => null
    return { composer, face }
  }

  it('forms a centered crown, lower wings and a tall taper in all five faces and nested regions', () => {
    for (const fontStyle of styles) {
      const { composer, face } = makeComposer(fontStyle)
      const out = composer.auspiciousInscription(tree, face)
      expect(out).toHaveLength(5)
      expect(out.map(p => p.origin)).toEqual(['glyph 士', 'glyph 女', 'glyph 口', 'glyph 意', 'glyph 祥'])
      expect(out.every(p => p.fixed && p.weight.length === 2 && p.weight.every(Number.isFinite))).toBe(true)
      const [scholar, woman, mouth, mind, auspice] = out.map(p => p.target)
      const cx = (face[0] + face[2]) / 2, w = face[2] - face[0], h = face[3] - face[1]
      expect((scholar[0] + scholar[2]) / 2).toBeCloseTo(cx, 6)
      expect((mouth[0] + mouth[2]) / 2).toBeCloseTo(cx, 6)
      expect(scholar[1]).toBeGreaterThan(Math.max(mouth[3], woman[3], mind[3]))
      expect(woman[2]).toBeLessThan(mouth[0])
      expect(mouth[2]).toBeLessThan(mind[0])
      expect((woman[0] + woman[2] + mind[0] + mind[2]) / 4).toBeCloseTo(cx - 0.0025 * w, 6)
      expect(auspice[3]).toBeLessThan(mouth[1])
      expect((auspice[3] - auspice[1]) / h).toBeCloseTo(0.44, 6)
      expect((auspice[2] - auspice[0]) / w).toBeCloseTo(0.53, 6)
      expect(auspice[0]).toBeGreaterThan(woman[0])
      expect(auspice[2]).toBeLessThan(mind[2])

      for (const region of [[450, -80, 950, 840], [50, -80, 950, 560]]) {
        const nested = composer.auspiciousInscription(tree, region)
        const inset = region.slice()
        if (region[0] > face[0]) inset[0] += 0.05 * (region[2] - region[0])
        if (region[3] < face[3]) inset[3] -= 0.05 * (region[3] - region[1])
        nested.forEach((p, i) => {
          mapped(out[i].target, face, inset).forEach((v, j) => expect(p.target[j]).toBeCloseTo(v, 6))
          expect(p.weight).toEqual(out[i].weight)
          expect(p.fixed).toBe(true)
        })
      }
    }
  })

  it('uses contextual cuts when available, falls back for excluded donors, and rejects excluded leaves', () => {
    const { composer, face } = makeComposer('sans')
    composer._customHost = true
    composer.host = (op, idx, ch) => {
      if (op === '⿱' && idx === 0 && ch === '士') return { piece: sample('host 吉').part, record: { h: '吉' } }
      if (op === '⿰' && idx === 0 && ch === '女') return { piece: sample('host 如').part, record: { h: '如' } }
      return null
    }
    expect(composer.auspiciousInscription(tree, face).map(p => p.origin))
      .toEqual(['host 吉', 'host 如', 'glyph 口', 'glyph 意', 'glyph 祥'])
    for (const [donor, i, leaf] of [['吉', 0, '士'], ['如', 1, '女']]) {
      composer.excluded = ch => ch === donor
      expect(composer.auspiciousInscription(tree, face)[i].origin).toBe(`glyph ${leaf}`)
    }
    for (const leaf of '士女口意祥') {
      composer.excluded = ch => ch === leaf
      expect(composer.auspiciousInscription(tree, face)).toBeNull()
    }
    composer.excluded = () => false
    composer.glyph = ch => ch === '意' ? null : sample(`glyph ${ch}`).part
    expect(composer.auspiciousInscription(tree, face)).toBeNull()
    expect(composer.auspiciousInscription(['⿳', '土', tree[2], '祥'], face)).toBeNull()
  })

  it('adapts weight tuning to inward and outward heavy masters without changing fixed placement', () => {
    for (const fontStyle of styles) {
      const { composer, face } = makeComposer(fontStyle)
      const draw = inward => {
        const contour = {
          ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
          light: Float64Array.from([200, 200, 800, 200, 800, 800, 200, 800]),
          heavy: Float64Array.from(inward
            ? [260, 260, 740, 260, 740, 740, 260, 740]
            : [140, 140, 860, 140, 860, 860, 140, 860]),
        }
        composer.glyph = () => makePart([contour], frame)
        return composer.auspiciousInscription(tree, face)
      }
      const outward = draw(false), inward = draw(true)
      inward.forEach((p, i) => {
        expect(p.weight).toEqual(outward[i].weight.map(v => -v))
        expect(p.target).toEqual(outward[i].target)
        expect(p.fixed).toBe(true)
      })
    }
  })

  it('leaves unfamiliar 祥 outlines intact and preloads contextual donors when nested', () => {
    const { composer, face } = makeComposer('sans')
    const glyph = sample('glyph 祥').part
    composer.glyph = () => glyph
    composer.glyphRecord = () => ({ p: [] })
    expect(composer.auspiciousInscription(tree, face)[4].part).toBe(glyph)
    for (const style of styles) {
      expect(designedSources(['⿰', '木', tree], style)).toEqual(expect.arrayContaining([...'士女口意祥吉如']))
    }
  })

  it('renders identical normal and separated paths in reading order, standalone and nested', async () => {
    const entries = [...'士女口意祥木艹'].map(ch => [ch, character(ch, [[100, 0, 900, 800]])])
    const source = sourceOver({
      'manifest.json': JSON.stringify({
        format: 7, files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
        constants: { ...smallConstants, STATIC: true }, spelled: [],
      }),
      'layout.json': JSON.stringify(smallLayout),
      ...shards('g', entries),
    })
    for (const fontStyle of styles) {
      for (const prefix of ['', '⿰木', '⿱艹']) {
        const sequence = `${prefix}⿳士⿲女口意祥`
        const normal = await compose(source, sequence, { fontStyle })
        const separate = await compose(source, sequence, { fontStyle, separate: true })
        expect(separate.d).toBe(normal.d)
        expect(separate.cut).toBe(normal.cut)
        expect(separate.origins.slice(-5)).toEqual(['glyph 士', 'glyph 女', 'glyph 口', 'glyph 意', 'glyph 祥'])
        expect(separate.parts).toHaveLength(prefix ? 6 : 5)
      }
    }
  })
})

describe('Korean final 乙 placement', () => {
  const sequences = ['⿱可乙', '⿱豆乙', '⿱召乙', '⿱覀乙']
  const encoded = ['㐓', '㐙', '㐒', '𰀽']
  const corrected = [
    ['fangsong', '⿱可乙', '可', '艺', 0, [0, 0.32]],
    ['fangsong', '⿱豆乙', '豆', '艺', 0, [0, 0.28]],
    ['fangsong', '⿱召乙', '召', '艺', 0, [0, 0.30]],
    ['fangsong', '⿱覀乙', '票', '艺', 0, [0, 0]],
    ['regular', '⿱覀乙', '票', '㐓', 3, [0, 0]],
    ['pen-writing', '⿱覀乙', '票', '㐓', 0, [0, 0]],
  ]
  const makeComposer = (fontStyle, options = {}, records = eulFixture.faces[fontStyle].records) => {
    const manifest = eulFixture.faces[fontStyle].manifest
    return new Composer({ manifest, rec: ch => records[ch] ?? null, hosts: () => [], places: () => [], layout: null }, { fontStyle, ...options })
  }
  const input = () => [part('upper', [0, 0, 1000, 1000], [80, 350, 920, 800], [[80, 350, 920, 800]]),
    part('lower', [0, 0, 1000, 1000], [120, -80, 900, 330], [[120, -80, 900, 330]])]
  const corrupt = (style, char) => {
    const records = structuredClone(eulFixture.faces[style].records)
    // Change a real donor outline while retaining a valid record and identical bounding box.
    records[char].G.p[0][1] = records[char].G.p[0][1].replace(/^./, c => c === 'A' ? 'B' : 'A')
    return records
  }

  for (const [style, sequence, upperDonor, lowerDonor, contour, topWeight] of corrected) {
    it(`${style} ${sequence} uses intact native contours with a wide, clear final`, () => {
      const c = makeComposer(style), parts = input()
      const [upper, lower] = componentFix(sequence, parts, c)
      expect(upper.fixed && lower.fixed).toBe(true)
      expect(lower.origin).toBe(`乙 from ${lowerDonor}`)
      expect(lower.part.contours).toEqual([c.glyph(lowerDonor).contours[contour]])
      expect(lower.part.contours[0]).toBe(c.glyph(lowerDonor).contours[contour])
      for (const contour of upper.part.contours) expect(c.glyph(upperDonor).contours).toContain(contour)
      expect(upper.part.reverse).toBe(c.glyph(upperDonor).reverse)
      expect(lower.part.reverse).toBe(c.glyph(lowerDonor).reverse)
      expect(upper.weight).toEqual(topWeight)
      expect(lower.weight).toEqual([0, 0])
      const a = union(groupRings([upper], 48).map(pointsBox)), b = union(groupRings([lower], 48).map(pointsBox))
      expect(a[1] - b[3]).toBeGreaterThan(10)
      expect((b[2] - b[0]) / (a[2] - a[0])).toBeGreaterThan(0.85)
      expect(Math.abs((a[0] + a[2] - b[0] - b[2]) / 2)).toBeLessThan(60)
      expect(designedSources(['⿱', Array.from(sequence)[1], '乙'], style)).toEqual(expect.arrayContaining([upperDonor, lowerDonor]))
    })

    it(`${style} ${sequence} guards every donor digest, absence and exclusion`, () => {
      const parts = input(), c = makeComposer(style)
      expect(componentFix(sequence, parts, c)).not.toBe(parts)
      for (const char of new Set([upperDonor, lowerDonor])) {
        const changed = makeComposer(style, {}, corrupt(style, char))
        expect(componentFix(sequence, parts, changed)).toBe(parts)
        const records = { ...eulFixture.faces[style].records }
        delete records[char]
        expect(componentFix(sequence, parts, makeComposer(style, {}, records))).toBe(parts)
      }
      for (const char of new Set([Array.from(sequence)[1], '乙', upperDonor, lowerDonor]))
        expect(componentFix(sequence, parts, makeComposer(style, { exclude: [char] }))).toBe(parts)
      expect(componentFix(sequence, parts.slice(0, 1), c)).toHaveLength(1)
    })

    it(`${style} ${sequence} carries the same design into a nested region`, () => {
      const c = makeComposer(style), region = [120, 180, 610, 700]
      const full = componentFix(sequence, input(), c)
      const nested = componentFix(sequence, input(), c, region)
      full.forEach((p, i) => {
        const expected = mapped(p.target, c.face, region)
        nested[i].target.forEach((edge, axis) => expect(edge).toBeCloseTo(expected[axis], 7))
      })
    })
  }

  it('FangSong positive weights add ink and the final keeps its native weight', () => {
    const c = makeComposer('fangsong'), g = c.glyph('艺')
    const glyph = placed(g, g.box, g.box, c.ink('艺'), 'glyph 艺')
    const ink = w => fill(groupRings([{ ...glyph, weight: w }], 24), 256, c.face).reduce((sum, n) => sum + n, 0)
    expect(ink([0.3, 0])).toBeGreaterThan(ink([0, 0]))
    expect(ink([0, 0.3])).toBeGreaterThan(ink([0, 0]))
    expect(ink([-0.3, 0])).toBeLessThan(ink([0, 0]))
  })

  for (const style of ['sans', 'serif', 'regular', 'pen-writing']) {
    for (const [i, sequence] of sequences.entries()) {
      if (i === 3 && !['sans', 'serif'].includes(style)) continue
      it(`${style} ${sequence} separates the native glyph after weighting with identical ink`, () => {
        const c = makeComposer(style), editable = makeComposer(style, { separate: true })
        const normal = c.compose(sequence), separate = editable.compose(sequence)
        expect(normal).toHaveLength(1)
        expect(separate).toHaveLength(2)
        expect(separate.map(p => p.leaf)).toEqual([0, 1])
        expect(separate.map(p => p.origin)).toEqual([`${Array.from(sequence)[1]} from ${encoded[i]}`, `乙 from ${encoded[i]}`])
        // Contour order may change when counters join their operand; every weighted point stays exact.
        const outlines = parts => parts.flatMap(p => groupRings([p], 24).map(ring => JSON.stringify(ring))).sort()
        expect(outlines(separate)).toEqual(outlines(normal))
        expect(designedSources(['⿱', Array.from(sequence)[1], '乙'], style)).toContain(encoded[i])
      })
      it(`${style} ${sequence} guards its native donor and both operands`, () => {
        const c = makeComposer(style)
        expect(nativeEulParts(c, sequence, c.face)).not.toBeNull()
        expect(nativeEulParts(makeComposer(style, {}, corrupt(style, encoded[i])), sequence, c.face)).toBeNull()
        const records = { ...eulFixture.faces[style].records }
        delete records[encoded[i]]
        expect(nativeEulParts(makeComposer(style, {}, records), sequence, c.face)).toBeNull()
        for (const char of [encoded[i], Array.from(sequence)[1], '乙'])
          expect(nativeEulParts(makeComposer(style, { exclude: [char] }), sequence, c.face)).toBeNull()
      })
    }
  }

  it('leaves Woodblock and unrelated sequences to their existing composition', () => {
    const c = makeComposer('woodblock'), parts = input()
    for (const sequence of sequences) {
      expect(componentFix(sequence, parts, c)).toBe(parts)
      expect(nativeEulParts(c, sequence, c.face)).toBeNull()
      expect(eulSources(sequence, 'woodblock')).toEqual([])
    }
    expect(eulSources('⿱木乙', 'fangsong')).toEqual([])
    expect(nativeEulParts(makeComposer('regular'), '⿱木乙', c.face)).toBeNull()
  })
})

describe('⿱⿰虎⿿虎貝', () => {
  const em = [0, 0, 1000, 1000]
  it('separates both FangSong tigers from each other and from 貝 with a centered flip pivot', () => {
    const left = part('glyph 虎', em, [66, 348, 479, 811], [em])
    const turned = { ...part('glyph 虎', em, [527, 333, 950, 813], [em]), flips: [{ x: true, y: true, about: [713, 573] }] }
    const shell = part('learned 贄', em, [138, -124, 795, 385], [em])
    const [l, r, s] = componentFix('⿱⿰虎⿿虎貝', [left, turned, shell], { fontStyle: 'fangsong' })
    expect(r.target[0]).toBeGreaterThan(l.target[2])
    expect(l.target[1]).toBeGreaterThan(s.target[3])
    expect(r.target[1]).toBeGreaterThan(s.target[3])
    expect(r.flips[0].about[0]).toBeCloseTo((r.target[0] + r.target[2]) / 2, 6)
    expect(r.flips[0].about[1]).toBeCloseTo((r.target[1] + r.target[3]) / 2, 6)
    expect((s.target[0] + s.target[2]) / 2).toBeCloseTo((66 + 950) / 2, 6)
  })

  it('aligns and separates both Woodblock tigers above a centered wider 貝', () => {
    const left = part('glyph 虎', em, [73, 390, 525, 869], [em])
    const turned = { ...part('glyph 虎', em, [514, 340, 929, 798], [em]), flips: [{ x: true, y: true, about: [721, 569] }] }
    const shell = part('learned 贅', em, [92, -130, 874, 361], [em])
    const [l, r, s] = componentFix('⿱⿰虎⿿虎貝', [left, turned, shell], { fontStyle: 'woodblock' })
    expect(r.target[0]).toBeGreaterThan(l.target[2])
    expect(l.target[1]).toBeCloseTo(r.target[1], 6)
    expect(l.target[3]).toBeCloseTo(r.target[3], 6)
    expect(l.target[1]).toBeGreaterThan(s.target[3])
    expect(r.flips[0].about[0]).toBeCloseTo((r.target[0] + r.target[2]) / 2, 6)
    expect(r.flips[0].about[1]).toBeCloseTo((r.target[1] + r.target[3]) / 2, 6)
    expect((s.target[0] + s.target[2]) / 2).toBeCloseTo((73 + 929) / 2, 6)
    expect(s.target[2] - s.target[0]).toBeCloseTo(0.88 * (929 - 73), 5)
  })

  it('reduces Pen 貝 while emboldening it with negative weight to match the paired tigers', () => {
    const left = part('host 虤', em, [93, 385, 489, 815], [em])
    const turned = { ...part('glyph 虎', em, [522, 385, 919, 815], [em]), flips: [{ x: true, y: true, about: [720, 600] }] }
    const shell = part('learned 贅', em, [138, -87, 836, 423], [em])
    const [l, r, s] = componentFix('⿱⿰虎⿿虎貝', [left, turned, shell], {
      fontStyle: 'pen-writing', staticFace: true, staticBalance: () => {},
    })
    expect(r.part).toBe(left.part)
    expect(l.fixed).toBe(true)
    expect(r.fixed).toBe(true)
    expect(s.target[3]).toBeLessThan(shell.target[3])
    expect(s.weight[0]).toBeLessThan(0)
    expect(s.weight[1]).toBeLessThan(0)
    expect(s.fixed).toBe(true)
    // Unmatched faces stay unchanged.
    expect(componentFix('⿱⿰虎⿿虎貝', [left, turned, shell], { fontStyle: 'serif' })).toEqual([left, turned, shell])
  })

  it('separates and emboldens Pen (Kureedo) glyph 虎 pairs standalone and when nested beside 亻', () => {
    const left = part('glyph 虎', em, [98, 424, 463, 801], [em])
    const turned = { ...part('glyph 虎', em, [452, 411, 907, 798], [em]), flips: [{ x: true, y: true, about: [680, 604] }] }
    const shell = part('learned 贅', em, [138, -88, 836, 389], [em])
    const [l, r, s] = componentFix('⿱⿰虎⿿虎貝', [left, turned, shell], { fontStyle: 'pen-writing' })
    expect(r.target[0]).toBeGreaterThan(l.target[2])
    expect(l.target[1]).toBeCloseTo(r.target[1], 6)
    expect(l.target[1]).toBeGreaterThan(s.target[3])
    expect(r.flips[0].about[0]).toBeCloseTo((r.target[0] + r.target[2]) / 2, 6)
    expect(Math.abs(l.weight[0])).toBeCloseTo(0.70, 5)
    expect(l.weight).toEqual(r.weight)
    expect(l.fixed && r.fixed && s.fixed).toBe(true)

    const nestedLeft = part('learned 䖘', em, [269, 403, 560, 776], [em])
    const nestedTurned = { ...part('glyph 虎', em, [568, 391, 953, 772], [em]), flips: [{ x: true, y: true, about: [760, 581] }] }
    const nestedShell = part('learned 贒', em, [291, -83, 937, 375], [em])
    const [nl, nr, ns] = componentFix('⿱⿰虎⿿虎貝', [nestedLeft, nestedTurned, nestedShell], {
      fontStyle: 'pen-writing',
      face: [50, -90, 950, 840],
      excluded: () => false,
      glyph: ch => ch === '虎' ? left.part : null,
      ink: () => 1000,
    })
    expect(nl.origin).toBe('glyph 虎')
    expect(nr.part).toBe(left.part)
    expect(nr.target[0]).toBeGreaterThan(nl.target[2])
    expect(Math.abs(nl.weight[0])).toBeCloseTo(0.95, 5)
    expect(nl.weight).toEqual(nr.weight)
    expect(ns.fixed).toBe(true)
  })
})

describe('唯吾知足 ⿱五⿻足⿰矢隹 / ⿳五⿲矢口隹龰', () => {
  const frame = [0, 0, 1000, 1000]
  const sample = origin => part(origin, frame, frame, [[100, 100, 900, 900]])
  const connectedTree = ['⿱', '五', ['⿻', '足', ['⿰', '矢', '隹']]]
  const lowerTree = ['⿻', '足', ['⿰', '矢', '隹']]
  const splitTree = ['⿳', '五', ['⿲', '矢', '口', '隹'], '龰']
  const makeComposer = (fontStyle, hasFoot = true) => {
    const face = [50, -80, 950, 840]
    const composer = Object.create(Composer.prototype)
    composer.fontStyle = fontStyle
    composer.face = face
    composer.excluded = () => false
    composer.own = ch => ch !== '龰' || hasFoot
    composer.glyph = ch => (ch === '龰' && !hasFoot ? null : sample(`glyph ${ch}`).part)
    composer.glyphRecord = () => null
    return { composer, face }
  }

  it('keeps 足 connected in ⿱五⿻足⿰矢隹 and ⿻足⿰矢隹 across all five faces and nested regions', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      const { composer, face } = makeComposer(fontStyle)
      const out = composer.sharedMouthInscription(connectedTree, face)
      expect(out).toHaveLength(4)
      expect(out.every(p => p.fixed && Array.isArray(p.weight) && p.weight.length === 2)).toBe(true)
      const [five, foot, arrow, bird] = out.map(p => p.target)
      // 五 sits above 足; 矢 and 隹 flank the upper 口 pocket of 足 while 足 sweeps beneath both.
      expect(five[1]).toBeGreaterThan(foot[3])
      expect(arrow[2]).toBeLessThan(bird[0])
      expect(foot[0]).toBeLessThan(arrow[2])
      expect(foot[2]).toBeGreaterThan(bird[0])
      expect(foot[1]).toBeLessThan(arrow[1])
      expect(out[1].origin).toBe('glyph 足')

      const lower = composer.sharedMouthInscription(lowerTree, face)
      expect(lower).toHaveLength(3)
      expect(lower[1].target[2]).toBeLessThan(lower[2].target[0])
      expect(lower[0].target[1]).toBeLessThan(lower[1].target[1])

      const nested = composer.sharedMouthInscription(connectedTree, [450, -80, 950, 560])
      expect(nested[2].target[0]).toBeGreaterThan(450 + 0.04 * 500)
      expect(nested[0].target[3]).toBeLessThanOrEqual(560 - 0.05 * 640 + 1e-6)
    }
  })

  it('connects 龰 onto 口 in ⿳五⿲矢口隹龰 across all five faces and nested regions', () => {
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      const { composer, face } = makeComposer(fontStyle, fontStyle !== 'fangsong')
      const out = composer.sharedMouthInscription(splitTree, face)
      expect(out).toHaveLength(5)
      expect(out.every(p => p.fixed && Array.isArray(p.weight) && p.weight.length === 2)).toBe(true)
      const [five, arrow, mouth, bird, foot] = out.map(p => p.target)
      expect(five[1]).toBeGreaterThan(mouth[3])
      expect(five[0]).toBeLessThan(mouth[0])
      expect(five[2]).toBeGreaterThan(mouth[2])
      expect(arrow[2]).toBeLessThan(mouth[0])
      expect(mouth[2]).toBeLessThan(bird[0])
      expect(bird[3] - bird[1]).toBeGreaterThan(mouth[3] - mouth[1])
      // 龰 rises into 口's bottom bar so 口 and 龰 touch seamlessly.
      expect(foot[3]).toBeGreaterThan(mouth[1])
      expect(foot[3]).toBeLessThan(mouth[3])
      const mouthMid = (mouth[0] + mouth[2]) / 2
      const footMid = (foot[0] + foot[2]) / 2
      expect(Math.abs(footMid - mouthMid)).toBeLessThan(0.03 * (face[2] - face[0]))
      expect(out[4].origin).toBe(fontStyle === 'fangsong' ? 'host 足' : 'glyph 龰')

      const nested = composer.sharedMouthInscription(splitTree, [450, -80, 950, 560])
      expect(nested[1].target[0]).toBeGreaterThan(450 + 0.04 * 500)
      expect(nested[0].target[3]).toBeLessThanOrEqual(560 - 0.05 * 640 + 1e-6)
    }
  })

  it('prefers the left-radical host cut of 矢 when host data is available and respects exclusions', () => {
    const { composer, face } = makeComposer('sans')
    composer._customHost = true
    composer.host = (op, idx, ch) => op === '⿰' && idx === 0 && ch === '矢'
      ? { record: { h: '知' }, piece: sample('host 知').part } : null
    const out = composer.sharedMouthInscription(connectedTree, face)
    expect(out[2].origin).toBe('host 知')

    composer.excluded = ch => ch === '足'
    expect(composer.sharedMouthInscription(connectedTree, face)).toBeNull()
  })
})

describe('招財進寶 ⿺辶⿱宀⿱⿰王尔⿲隹貝招', () => {
  const frame = [0, 0, 1000, 1000]
  const sample = origin => part(origin, frame, frame, [[100, 100, 900, 900]])
  const seven = () => ['glyph 辶', 'glyph 宀', 'glyph 王', 'glyph 尔', 'glyph 隹', 'glyph 貝', 'glyph 招'].map(sample)

  it('places all seven leaves at full height with 王尔 tucked under 宀 and balanced weights across all five faces', () => {
    const face = [53, -110, 950, 800]
    const faceH = face[3] - face[1]
    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      const boxes = wealthBoxes(WEALTH_IDS, fontStyle, face, face)
      expect(boxes).toHaveLength(7)
      const out = COMPONENT_FIXES[WEALTH_IDS].apply(seven(), { fontStyle, face }, face)
      expect(out.map(p => p.target)).toEqual(boxes)
      expect(out.every(p => p.fixed && Array.isArray(p.weight) && p.weight.length === 2)).toBe(true)
      const [walk, roof, king, er, bird, shell, beckon] = out.map(p => p.target)
      expect(roof[3] - walk[1]).toBeGreaterThan(0.95 * faceH)
      // 王 and 尔 sit horizontally inside 宀's eaves and tuck upward into its roof cavity.
      expect(roof[0]).toBeLessThan(king[0])
      expect(er[2]).toBeLessThan(roof[2])
      expect(king[3]).toBeGreaterThan(roof[1])
      expect(er[3]).toBeGreaterThan(roof[1])
      expect(king[3]).toBeLessThan(roof[3])
      expect(king[2]).toBeLessThan(er[0])
      // 隹貝招 stands below 王尔 and taller than the upper pair.
      expect(king[1]).toBeGreaterThan(bird[3])
      expect(bird[3] - bird[1]).toBeGreaterThan(king[3] - king[1])
      expect(bird[2]).toBeLessThan(shell[0])
      expect(shell[2]).toBeLessThan(beckon[0])
      expect(walk[0]).toBeLessThan(bird[0])
      expect(walk[1]).toBeLessThan(bird[1])

      const nested = wealthBoxes(WEALTH_IDS, fontStyle, [450, -110, 950, 560], face)
      const unnested = wealthBoxes(WEALTH_IDS, fontStyle, [450, -110, 950, 560])
      expect(nested[0][0]).toBeGreaterThan(unnested[0][0])
      expect(nested[1][3]).toBeLessThan(unnested[1][3])
    }
    expect(wealthBoxes(WEALTH_IDS, 'unknown', face, face)).toBeNull()
    expect(wealthBoxes(WEALTH_IDS, 'woodblock', face, face)).toHaveLength(7)
  })

  it('uses standalone 貝 in Sans unless 貝 is excluded', () => {
    const face = [38, -81, 967, 840]
    const bei = makePart(part('glyph 貝', frame, frame, [[120, 80, 880, 920]]).part.contours, frame)
    const parts = seven()
    parts[5] = part('host 贏', frame, frame, [[200, 100, 800, 600]])
    const out = COMPONENT_FIXES[WEALTH_IDS].apply(parts, {
      fontStyle: 'sans', face, excluded: () => false, glyph: ch => ch === '貝' ? bei : null, ink: () => 50,
    }, face)
    expect(out[5].origin).toBe('glyph 貝')

    const kept = COMPONENT_FIXES[WEALTH_IDS].apply(parts, {
      fontStyle: 'sans', face, excluded: ch => ch === '貝', glyph: ch => ch === '貝' ? bei : null, ink: () => 50,
    }, face)
    expect(kept[5].origin).toBe('host 贏')
  })

  it('flips weight sign for inward-winding contours so inner parts always embolden', () => {
    const face = [64.5, -88, 949, 799]
    const makeWound = (origin, heavyBox) => ({
      origin,
      source: frame,
      target: frame,
      native: 100,
      weight: [0, 0],
      part: {
        box: frame,
        contours: [{
          ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
          light: Float64Array.from([200, 200, 800, 200, 800, 800, 200, 800]),
          heavy: Float64Array.from([heavyBox[0], heavyBox[1], heavyBox[2], heavyBox[1], heavyBox[2], heavyBox[3], heavyBox[0], heavyBox[3]]),
        }],
      },
    })
    // Inward heavy contour shrinks at +w (like Pen/WenKai); outward expands at +w (like host 鉨).
    const parts = [
      makeWound('learned 邃', [260, 260, 740, 740]),
      makeWound('learned 寡', [260, 260, 740, 740]),
      makeWound('host 珍', [260, 260, 740, 740]),
      makeWound('host 鉨', [140, 140, 860, 860]),
      makeWound('host 讎', [260, 260, 740, 740]),
      makeWound('glyph 貝', [260, 260, 740, 740]),
      makeWound('glyph 招', [260, 260, 740, 740]),
    ]
    const out = COMPONENT_FIXES[WEALTH_IDS].apply(parts, { fontStyle: 'pen-writing', face }, face)
    // Inward-winding 辶 thins with positive weight; inward inner parts embolden with negative weight.
    expect(out[0].weight[0]).toBeGreaterThan(0)
    expect(out[2].weight[0]).toBeLessThan(0)
    // Outward-winding host 鉨 emboldens with positive weight.
    expect(out[3].weight[0]).toBeGreaterThan(0)
  })

  it('drops the stray 鳥 dot contour from Regular’s 䳡 cut of 隹 only when the 䳡 digest matches', () => {
    const face = [89, -56, 915, 800]
    const bird = part('host 䳡', [58, 45, 547, 776], face, [
      [58, 45, 493, 777], [220, 163, 332, 274], [222, 299, 331, 391], [226, 418, 330, 515], [476, 52, 547, 210],
    ])
    const parts = ['glyph 辶', 'glyph 宀', 'glyph 王', 'glyph 尔', 'host 䳡', 'glyph 貝', 'glyph 招']
      .map((origin, i) => i === 4 ? bird : sample(origin))
    const cleaned = COMPONENT_FIXES[WEALTH_IDS].apply(parts, {
      fontStyle: 'regular', face, glyphRecord: ch => ch === '䳡' ? regularBirdHost : null,
    }, face)
    expect(cleaned[4].part.contours).toHaveLength(4)
    expect(cleaned[4].source[2]).toBe(493)
    expect(cleaned[4].fixed).toBe(true)
    expect(cleaned[4].weight).toEqual([0.64, 0.52])

    const untouched = COMPONENT_FIXES[WEALTH_IDS].apply(parts, {
      fontStyle: 'regular', face, glyphRecord: () => ({ p: [] }),
    }, face)
    expect(untouched[4].part.contours).toHaveLength(5)
    expect(untouched[4].source[2]).toBe(547)

    const otherStyle = COMPONENT_FIXES[WEALTH_IDS].apply(parts, {
      fontStyle: 'fangsong', face, glyphRecord: ch => ch === '䳡' ? regularBirdHost : null,
    }, face)
    expect(otherStyle[4].part.contours).toHaveLength(5)
  })
})

describe('FangSong ⿰𭃂尤', () => {
  const region = [53, -110, 949.5, 800]
  const boxGlyph = (box, extra = []) => {
    const contour = ([x0, y0, x1, y1]) => ({
      ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
      light: Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1]),
      heavy: Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1]),
    })
    return { contours: [box, ...extra].map(contour), box }
  }
  const donor = boxGlyph([58, -59, 556, 729], [[559, -124, 918, 732]])
  const you = boxGlyph([45, -83, 928, 798])
  const makeComposer = (fontStyle = 'fangsong', excluded = new Set()) => ({
    fontStyle,
    excluded: ch => excluded.has(ch),
    glyph: ch => (ch === '那' ? donor : ch === '尤' ? you : null),
    ink: () => 500,
  })

  it('pairs the knife contour from 那 tightly beside learned 就 and falls back cleanly to glyph 尤', () => {
    const learnedYou = part('learned 就', [349, -83, 914, 780], [385, -83, 960, 780], [[349, -83, 914, 780]])
    const out = COMPONENT_FIXES['⿰𭃂尤'].apply([part('glyph 刀', [0, 0, 400, 700], [50, 0, 440, 700], [[0, 0, 400, 700]]), learnedYou], makeComposer(), region)
    expect(out).toHaveLength(2)
    expect(out[0].origin).toBe('𭃂 from 那')
    expect(out[0].part.contours).toHaveLength(1)
    expect(out[1].origin).toBe('learned 就')
    // Right-hand learned 就 tucks its sweeping leg leftward into 𭃂's lower pocket.
    expect(out[1].target[0]).toBeLessThan(out[0].target[2])
    expect(out[1].target[2]).toBeLessThan(region[2])

    const fallback = COMPONENT_FIXES['⿰𭃂尤'].apply([part('glyph 刀', [0, 0, 400, 700], [50, 0, 440, 700], [[0, 0, 400, 700]]),
      part('glyph 尤', you.box, [500, -83, 950, 780], [you.box])], makeComposer(), region)
    expect(fallback).toHaveLength(2)
    expect(fallback[1].origin).toBe('glyph 尤')
    expect(fallback[1].target[0]).toBeLessThan(fallback[0].target[2])

    // Other faces and excluded donors are left untouched.
    const untouched = [learnedYou]
    expect(COMPONENT_FIXES['⿰𭃂尤'].apply(untouched, makeComposer('sans'), region)).toBe(untouched)
    expect(COMPONENT_FIXES['⿰𭃂尤'].apply(untouched, makeComposer('fangsong', new Set(['那'])), region)).toBe(untouched)
  })
})

describe('Regular ⿰虍刂', () => {
  const face = [89.36, -56.05, 914.55, 799.9]
  const fallback = [
    part('glyph 虍', [132, -53, 876, 808], [115, -43, 617, 790], [[132, -53, 876, 808]]),
    part('learned 刹', [635, -43, 889, 782], [642, -43, 889, 782], [[635, -43, 889, 782]]),
  ]
  const records = Object.fromEntries(Object.entries(huKnife).map(([ch, rec]) => [ch, partOf(rec)]))
  const mockComposer = (overrides = {}) => ({
    fontStyle: 'regular',
    face,
    excluded: () => false,
    glyphRecord: ch => huKnife[ch] ?? null,
    glyph: ch => records[ch] ?? null,
    ink: () => 1000,
    ...overrides,
  })

  it('builds a full-body TW-Kai 虍 with 七 beside full-height 劇 刂 at root and nested regions', () => {
    const [left, right] = componentFix('⿰虍刂', fallback, mockComposer(), face)
    expect(left.origin).toBe('虍 with 七')
    expect(right.origin).toBe('劇 刂')
    expect(left.part.contours).toHaveLength(2)
    expect(right.part.contours).toHaveLength(2)
    expect(left.fixed).toBe(true)
    expect(right.fixed).toBe(true)

    const [hoodRings, qiRings] = left.part.contours.map(c => groupRings([{ ...left, part: { ...left.part, contours: [c] } }], 24))
    const hoodBox = union(hoodRings.map(pointsBox))
    const qiBox = union(qiRings.map(pointsBox))
    const knifeBox = union(groupRings([right], 24).map(pointsBox))
    const fullBox = union([hoodBox, qiBox, knifeBox])

    // Full-body 七 fills the lower half of 虍 while staying clear of 刂.
    expect(qiBox[1]).toBeLessThan(0)
    expect(qiBox[3]).toBeLessThan(520)
    expect(hoodBox[2]).toBeLessThan(knifeBox[0])
    expect(qiBox[2]).toBeLessThan(knifeBox[0])
    expect(fullBox[0]).toBeLessThan(95)
    expect(fullBox[1]).toBeLessThan(-60)
    expect(fullBox[2]).toBeGreaterThan(895)
    expect(fullBox[3]).toBeGreaterThan(795)

    // Nested placement maps into the allocated region without fixing weights.
    const nested = [320, 20, 900, 740]
    const [nLeft, nRight] = componentFix('⿰虍刂', fallback, mockComposer(), nested)
    expect(nLeft.fixed).toBeUndefined()
    expect(nRight.fixed).toBeUndefined()
    expect(nLeft.target[0]).toBeCloseTo(nested[0], 6)
    expect(nLeft.target[2]).toBeLessThan(nRight.target[0])
    expect(nRight.target[2]).toBeLessThanOrEqual(nested[2])
  })

  it('matches normal and separated compose() output and honors style, exclusion, and digest guards', async () => {
    const manifest = {
      format: 7,
      files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
      constants: { ...smallConstants, face, STATIC: true },
      spelled: [],
    }
    const knife = { v: 1, b: [360, -53, 653, 810], p: huKnife.劇.p.slice(2, 4) }
    const entries = [
      ...Object.entries(huKnife).map(([ch, G]) => [ch, { G, ink: 1000, nl: G.p.length, o: G.p.length }]),
      ['刂', { G: knife, ink: 1000, nl: 2, o: 2 }],
    ]
    const source = sourceOver({
      'manifest.json': JSON.stringify(manifest),
      'layout.json': JSON.stringify(smallLayout),
      ...shards('g', entries),
    })
    const normal = await compose(source, '⿰虍刂', { fontStyle: 'regular' })
    const separated = await compose(source, '⿰虍刂', { fontStyle: 'regular', separate: true })
    expect(normal.origins).toEqual(['虍 with 七', '劇 刂'])
    expect(separated.origins).toEqual(['虍 with 七', '劇 刂'])
    expect(normal.d).toBe(separated.d)

    for (const fontStyle of ['sans', 'serif', 'fangsong', 'pen-writing']) {
      expect(componentFix('⿰虍刂', fallback, mockComposer({ fontStyle }), face)).toBe(fallback)
    }
    for (const ch of ['劇', '虍', '七', '刂']) {
      expect(componentFix('⿰虍刂', fallback, mockComposer({ excluded: x => x === ch }), face)).toBe(fallback)
    }
    for (const bad of [
      { glyphRecord: () => null },
      { glyphRecord: ch => ch === '七' ? { ...huKnife.七, p: [] } : huKnife[ch] },
      { glyphRecord: ch => ch === '劇' ? { ...huKnife.劇, p: [] } : huKnife[ch] },
      { glyphRecord: ch => ch === '虍' ? { ...huKnife.虍, p: [] } : huKnife[ch] },
    ]) {
      expect(componentFix('⿰虍刂', fallback, mockComposer(bad), face)).toBe(fallback)
    }
  })
})

describe('native FangSong and Pen 𦉪 frames', () => {
  const face = [50, -80, 950, 840]
  const sequences = ['𦉪', '⿵𦉪丅', '⿵𦉪十']
  const composerFor = fontStyle => ({
    fontStyle, face, excluded: () => false, ink: () => 1000,
    glyphRecord: ch => geRecords[fontStyle][ch] ?? null,
    glyph: ch => geRecords[fontStyle][ch] ? partOf(geRecords[fontStyle][ch]) : null,
  })
  const raster = parts => fill(groupRings(parts, 24), 1000, face)
  const overlap = (a, b) => {
    const ma = raster(a), mb = raster(b)
    return ma.reduce((n, ink, i) => n + Boolean(ink && mb[i]), 0)
  }
  const sourceFor = fontStyle => sourceOver({
    'manifest.json': JSON.stringify({ format: 7, style: fontStyle, files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } }, constants: smallConstants, spelled: [] }),
    'layout.json': JSON.stringify(smallLayout),
    ...shards('g', Object.entries({ 木: character('木', [[100, 0, 900, 800]]), ...Object.fromEntries(Object.entries(geRecords[fontStyle]).map(([ch, G]) => [ch, { G, ink: 1000 }])) })),
  })

  it('uses native unhooked 丨/一/丨 for standalone 𦉪, native 冂 for ⿵𦉪丅/⿵𦉪十, and joined 儿 strokes', () => {
    const composer = composerFor('fangsong')
    for (const sequence of sequences) {
      const parts = geFrameParts(composer, sequence, face)
      if (sequence === '𦉪') {
        expect(parts.map(p => p.origin)).toEqual(['glyph 丨', 'glyph 一', 'glyph 丨', 'glyph 儿', 'glyph 儿'])
        for (const leg of parts.slice(3, 5)) expect(overlap([parts[1]], [leg])).toBeGreaterThan(0)
      } else {
        expect(parts.slice(0, 3).map(p => p.origin)).toEqual(['glyph 冂', 'glyph 儿', 'glyph 儿'])
        expect(parts[0].part.contours).toEqual(composer.glyph('冂').contours)
        for (const leg of parts.slice(1, 3)) expect(overlap([parts[0]], [leg])).toBeGreaterThan(0)
        expect(overlap(parts.slice(1, 3), [parts[3]])).toBe(0)
        for (const [i, edge] of union(groupRings(parts, 24).map(pointsBox)).entries()) expect(edge).toBeCloseTo(face[i], 1)
      }
      expect(parts.every(p => p.fixed)).toBe(true)
    }
  })

  it('aligns 丅 and 十 bars below 儿 and gives them comparable stroke weights', () => {
    const composer = composerFor('fangsong')
    // Read each bar away from the stem and brush terminals, in normalized raster coordinates.
    const bar = sequence => {
      const mask = raster([geFrameParts(composer, sequence, face).at(-1)])
      const ys = Array.from({ length: 1000 }, (_, y) => y).filter(y => mask[y * 1000 + 350])
      return { middle: (ys[0] + ys.at(-1)) / 2, width: ys.length }
    }
    const ding = bar(sequences[1]), cross = bar(sequences[2])
    expect(Math.abs(ding.middle - cross.middle)).toBeLessThan(30)
    expect(cross.width / ding.width).toBeGreaterThan(0.7)
    expect(cross.width / ding.width).toBeLessThan(1.5)
  })

  it('fills Pen’s full-height face and compensates 十’s inward-winding strokes', () => {
    const composer = composerFor('pen-writing')
    const [frame, cross] = geFrameParts(composer, sequences[2], face)
    const ink = pointsBox(drawnContours(frame)[0])
    ink.forEach((edge, axis) => expect(edge).toBeCloseTo(face[axis], 2))
    expect(frame.weight.every(w => w > 0)).toBe(true)
    expect(cross.weight.every(w => w < 0)).toBe(true)
    const mask = raster([cross]), native = raster([{ ...cross, weight: [0, 0] }])
    expect(mask.reduce((a, b) => a + b, 0)).toBeGreaterThan(1.5 * native.reduce((a, b) => a + b, 0))
    expect(overlap([frame], [cross])).toBe(0)
    expect(cross.fixed).toBe(true)
  })

  it('keeps the same proportions and weight in a nested region', () => {
    const nested = [200, 300, 600, 650]
    for (const fontStyle of ['fangsong', 'pen-writing']) {
      const composer = composerFor(fontStyle)
      const full = geFrameParts(composer, sequences[2], face), small = geFrameParts(composer, sequences[2], nested)
      for (const [i, p] of small.entries()) {
        if (fontStyle === 'pen-writing' && i === 0) {
          expect(p.weight.every(w => w === 0)).toBe(true)
          drawnBox(p).forEach((edge, axis) => expect(edge).toBeCloseTo(nested[axis], 2))
        } else {
          expect(p.weight).toEqual(full[i].weight)
          const want = mapped(full[i].target, face, nested)
          p.target.forEach((edge, axis) => expect(edge).toBeCloseTo(want[axis], 6))
        }
      }
    }
  })

  it('preloads every actual donor for standalone and nested forms, with no 穴 dependency', () => {
    for (const fontStyle of ['fangsong', 'pen-writing']) for (const sequence of sequences) {
      const tree = sequence === '𦉪' ? sequence : ['⿵', '𦉪', sequence.endsWith('十') ? '十' : '丅']
      for (const root of [tree, ['⿰', '木', tree]]) {
        const sources = designedSources(root, fontStyle)
        for (const ch of geFrameDonors(sequence, fontStyle)) expect(sources).toContain(ch)
        expect(sources).not.toContain('穴')
      }
    }
  })

  it('guards every donor digest, missing glyph, exclusion, face, and disabled rule', () => {
    for (const fontStyle of ['fangsong', 'pen-writing']) for (const sequence of sequences) {
      const composer = composerFor(fontStyle), donors = geFrameDonors(sequence, fontStyle)
      if (!donors.length) { expect(geFrameParts(composer, sequence, face)).toBeNull(); continue }
      for (const ch of donors) {
        expect(geFrameParts({ ...composer, glyphRecord: c => c === ch ? null : composer.glyphRecord(c) }, sequence, face)).toBeNull()
        expect(geFrameParts({ ...composer, glyphRecord: c => c === ch ? { p: [] } : composer.glyphRecord(c) }, sequence, face)).toBeNull()
        expect(geFrameParts({ ...composer, glyph: c => c === ch ? null : composer.glyph(c) }, sequence, face)).toBeNull()
      }
      for (const ch of ['𦉪', ...donors]) expect(geFrameParts({ ...composer, excluded: c => c === ch }, sequence, face)).toBeNull()
      expect(geFrameParts({ ...composer, ruleOn: () => false }, sequence, face)).toBeNull()
      expect(geFrameParts({ ...composer, fontStyle: 'sans' }, sequence, face)).toBeNull()
    }
  })

  it('preserves separate-mode ownership and identical outlines, including nested leaves', async () => {
    for (const fontStyle of ['fangsong', 'pen-writing']) {
      const source = sourceFor(fontStyle)
      for (const sequence of fontStyle === 'fangsong' ? sequences : [sequences[2]]) {
        const normal = await compose(source, sequence, { fontStyle })
        const separate = await compose(source, sequence, { fontStyle, separate: true })
        expect(separate.d).toBe(normal.d)
        expect(separate.parts.map(p => p.leaf)).toEqual(fontStyle === 'pen-writing' ? [0, 1] : sequence === '𦉪' ? [0, 0, 0, 0, 0] : [0, 0, 0, 1])
      }
      const nested = await compose(source, '⿰木⿵𦉪十', { fontStyle, separate: true })
      expect(nested.parts.map(p => p.leaf)).toEqual(fontStyle === 'pen-writing' ? [0, 1, 2] : [0, 1, 1, 1, 2])
    }
  })
})

describe('⿲子子子', () => {
  const left = part('host 孺', [0, 0, 300, 900], [50, 0, 330, 900], [[0, 0, 300, 900]])
  const middle = part('glyph 子', [0, 0, 400, 800], [365, 80, 631, 880], [[0, 0, 400, 800]])
  const right = part('host 𫲤', [0, 0, 300, 900], [668, 0, 948, 900], [[0, 0, 300, 900]])

  it('gives the middle 子 the left side-cut and vertical bounds in FangSong and Pen', () => {
    for (const fontStyle of ['fangsong', 'pen-writing']) {
      const [l, m, r] = componentFix('⿲子子子', [left, middle, right], { fontStyle })
      expect(l).toBe(left)
      expect(r).toBe(right)
      expect(m.part).toBe(left.part)
      expect(m.origin).toBe(left.origin)
      expect(m.target).toEqual([middle.target[0], left.target[1], middle.target[2], left.target[3]])
    }
    for (const fontStyle of ['sans', 'serif', 'regular']) {
      const input = [left, middle, right]
      expect(componentFix('⿲子子子', input, { fontStyle })).toBe(input)
    }
  })

  it('uses native rising-提 子 from 𪦸 on left and middle columns in Woodblock with guards and parity', async () => {
    const donorPart = partOf(woodblockTripleZi['𪦸'])
    const composer = (overrides = {}) => ({
      fontStyle: 'woodblock',
      excluded: () => false,
      glyphRecord: ch => woodblockTripleZi[ch] ?? null,
      glyph: ch => ch === '𪦸' ? donorPart : null,
      ink: () => 1000,
      ...overrides,
    })
    const input = [left, middle, right]
    const [l, m, r] = componentFix('⿲子子子', input, composer())
    expect(l.origin).toBe('子 from 𪦸')
    expect(m.origin).toBe('子 from 𪦸')
    expect(l.part.contours).toEqual([donorPart.contours[0]])
    expect(m.part.contours).toEqual([donorPart.contours[0]])
    expect(m.target).toEqual([middle.target[0], left.target[1], middle.target[2], left.target[3]])
    expect(r).toBe(right)

    expect(designedSources(['⿲', '子', '子', '子'], 'woodblock')).toEqual(expect.arrayContaining(['𪦸']))
    for (const ch of ['子', '𪦸']) {
      expect(componentFix('⿲子子子', input, composer({ excluded: c => c === ch }))).toBe(input)
    }
    expect(componentFix('⿲子子子', input, composer({ glyphRecord: () => ({ p: [] }) }))).toBe(input)

    // End-to-end offline normal === separate parity.
    const face = [50, -100, 950, 860]
    const manifest = {
      format: 7,
      weighted: false,
      files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
      constants: { ...smallConstants, face },
      spelled: [],
    }
    const entries = Object.entries(woodblockTripleZi).map(([ch, G]) => [ch, { G, ink: 1000, nl: G.p.length, o: G.p.length }])
    const source = sourceOver({
      'manifest.json': JSON.stringify(manifest),
      'layout.json': JSON.stringify(smallLayout),
      ...shards('g', entries),
    })
    const normal = await compose(source, '⿲子子子', { fontStyle: 'woodblock' })
    const separated = await compose(source, '⿲子子子', { fontStyle: 'woodblock', separate: true })
    expect(normal.d).toBe(separated.d)
    expect(separated.parts).toHaveLength(3)
  })
})

describe('Six-face ⿳丷冖兀', () => {
  const face = [50, -100, 950, 860]
  const expectedDonors = {
    sans: '兀',
    serif: '兀',
    fangsong: '完',
    regular: '完',
    'pen-writing': '浣',
    woodblock: '尧',
  }

  it('uses native 丷, 冖, and tucked-bar 兀 cuts with 2/3-part parity and guards across all six faces', async () => {
    for (const [fontStyle, donor] of Object.entries(expectedDonors)) {
      const records = baMiWuSixFaces[fontStyle]
      const glyphs = Object.fromEntries(Object.entries(records).map(([ch, rec]) => [ch, partOf(rec)]))
      const mockComposer = (overrides = {}) => ({
        fontStyle,
        staticFace: !['sans', 'serif'].includes(fontStyle),
        face,
        excluded: () => false,
        glyphRecord: ch => records[ch] ?? null,
        glyph: ch => glyphs[ch] ?? null,
        ink: () => 1000,
        ...overrides,
      })
      const input3 = [
        placed(glyphs['丷'], glyphs['丷'].box, face, 1000, 'glyph 丷'),
        placed(glyphs['冖'], glyphs['冖'].box, face, 1000, 'host 受'),
        placed(glyphs[donor], glyphs[donor].box, face, 1000, 'glyph 兀'),
      ]
      const input2 = [input3[0], input3[1]]

      const out3 = componentFix('⿳丷冖兀', input3, mockComposer(), face)
      const out2 = componentFix('⿳丷冖兀', input2, mockComposer(), face)
      expect(out3).toHaveLength(3)
      expect(out2).toHaveLength(3)
      expect(out3.map(p => p.origin)).toEqual(['glyph 丷', 'glyph 冖', donor === '兀' ? 'glyph 兀' : `兀 from ${donor}`])
      expect(out2.map(p => p.origin)).toEqual(out3.map(p => p.origin))
      expect(out2.map(p => p.target)).toEqual(out3.map(p => p.target))

      const [dotsBox, miBox, wuBox] = out3.map(p => union(groupRings([p], 24).map(pointsBox)))
      expect(dotsBox[1]).toBeGreaterThan(miBox[3] - 40)
      expect(wuBox[3]).toBeLessThan(miBox[3])
      expect(wuBox[1]).toBeLessThan(miBox[1])

      expect(baMiWuSources('⿳丷冖兀', fontStyle)).toEqual(expect.arrayContaining(['丷', '冖', '兀', donor]))
      expect(designedSources(['⿳', '丷', '冖', '兀'], fontStyle)).toEqual(expect.arrayContaining(['丷', '冖', '兀', donor]))

      // Guard exclusions and digest mismatches cleanly.
      for (const ch of new Set(['丷', '冖', '兀', donor])) {
        expect(componentFix('⿳丷冖兀', input3, mockComposer({ excluded: c => c === ch }), face)).toBe(input3)
      }
      for (const ch of new Set(['丷', '冖', donor])) {
        expect(componentFix('⿳丷冖兀', input3, mockComposer({ glyphRecord: c => c === ch ? { p: [] } : records[c] }), face)).toBe(input3)
      }

      // End-to-end normal === separate parity in offline export (with 兀 glyph for sans/serif or fallback via donor).
      const manifest = {
        format: 7,
        weighted: ['sans', 'serif'].includes(fontStyle),
        files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
        constants: { ...smallConstants, face },
        spelled: [],
      }
      const entries = Object.entries(records).map(([ch, G]) => [ch, { G, ink: 1000, nl: G.p.length, o: G.p.length }])
      if (!records['兀']) entries.push(['兀', { G: records[donor], ink: 1000, nl: records[donor].p.length, o: records[donor].p.length }])
      const source = sourceOver({
        'manifest.json': JSON.stringify(manifest),
        'layout.json': JSON.stringify(smallLayout),
        ...shards('g', entries),
      })
      const normal = await compose(source, '⿳丷冖兀', { fontStyle })
      const separated = await compose(source, '⿳丷冖兀', { fontStyle, separate: true })
      expect(normal.d).toBe(separated.d)
      expect(separated.parts).toHaveLength(3)
    }
  })
})

describe('Woodblock ⿱呼乙', () => {
  const face = [50, -100, 950, 860]
  const huPart = partOf(woodblockHuYi['呼'])
  const yiPart = partOf(woodblockHuYi['乙'])

  it('lowers 口 beside 乎, lifts 呼 clear of 乙, insets 乙, and guards digest mismatches', async () => {
    const hu = placed(huPart, huPart.box, [120, 320, 880, 850], 1000, 'glyph 呼')
    const yi = placed(yiPart, yiPart.box, [100, -80, 900, 350], 1000, 'learned 乴')
    const composer = {
      fontStyle: 'woodblock',
      glyphRecord: ch => woodblockHuYi[ch] ?? null,
    }
    const [fixedHu, fixedYi] = componentFix('⿱呼乙', [hu, yi], composer)
    expect(fixedHu.fixed).toBe(true)
    expect(fixedYi.fixed).toBe(true)
    // 呼 clears 乙 vertically.
    expect(fixedHu.target[1]).toBeGreaterThan(fixedYi.target[3])
    // 口 contours (0, 1) drop while 乎 contours (2, 3, 4) stay put in source space.
    expect(box(fixedHu.part.contours[0])[1]).toBeLessThan(box(huPart.contours[0])[1])
    expect(box(fixedHu.part.contours[1])[1]).toBeLessThan(box(huPart.contours[1])[1])
    expect(box(fixedHu.part.contours[2])).toEqual(box(huPart.contours[2]))
    // 乙 is inset horizontally by 6% on each side.
    expect(fixedYi.target[0]).toBeCloseTo(100 + 0.06 * 800, 5)
    expect(fixedYi.target[2]).toBeCloseTo(900 - 0.06 * 800, 5)

    // Digest mismatch still lifts 呼 clear of 乙 while leaving 呼 contours and 乙 untouched.
    const [fallbackHu, fallbackYi] = componentFix('⿱呼乙', [hu, yi], {
      fontStyle: 'woodblock',
      glyphRecord: () => ({ p: [] }),
    })
    expect(fallbackHu.target[1]).toBeGreaterThan(yi.target[3])
    expect(fallbackHu.part).toBe(hu.part)
    expect(fallbackYi).toBe(yi)

    // Exclusions leave the layout untouched.
    const pair = [hu, yi]
    for (const ch of ['呼', '口', '乙']) {
      expect(componentFix('⿱呼乙', pair, { ...composer, excluded: c => c === ch })).toBe(pair)
    }

    // End-to-end normal === separate parity in an offline Woodblock export.
    const manifest = {
      format: 7,
      weighted: false,
      files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } },
      constants: { ...smallConstants, face },
      spelled: [],
    }
    const entries = Object.entries(woodblockHuYi).map(([ch, G]) => [ch, { G, ink: 1000, nl: G.p.length, o: G.p.length }])
    const source = sourceOver({
      'manifest.json': JSON.stringify(manifest),
      'layout.json': JSON.stringify(smallLayout),
      ...shards('g', entries),
    })
    const normal = await compose(source, '⿱呼乙', { fontStyle: 'woodblock' })
    const separated = await compose(source, '⿱呼乙', { fontStyle: 'woodblock', separate: true })
    expect(normal.d).toBe(separated.d)
    expect(separated.parts).toHaveLength(2)
  })
})
