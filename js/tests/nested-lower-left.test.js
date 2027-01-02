import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer, designedSources, near, sweptPart } from '../src/compose.js'
import { derived, grown, raster, partOf, pathMask, placed, pathRings, pointsBox, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { constants, files, layout, records, shards } from './fixtures/small-export.js'

// Noto Sans CJK JP 2.004, SIL OFL 1.1. The enclosing 克 and its 口 counter come from 尅.
import keDonor from './fixtures/sans-ke.json' with { type: 'json' }
// Nôm Na Tống (Woodblock), SIL OFL 1.1. Enclosing 克 contours [0, 1] from 尅, plus 兆.
import woodblockKe from './fixtures/woodblock-ke.json' with { type: 'json' }
// Nôm Na Tống 5.20 (SIL OFL 1.1). Native 連, 牟, 和 and 副 for 𰺿.
import cartDonors from './fixtures/woodblock-cart.json' with { type: 'json' }
// Nôm Na Tống (Woodblock), SIL OFL 1.1. Enclosing 尺 contours [0, 2] from 咫, plus 日.
import woodblockChi from './fixtures/woodblock-chi.json' with { type: 'json' }
// Nôm Na Tống (Woodblock), SIL OFL 1.1. Upper 米 strokes from 丷 [1, 0], plus 罒.
import woodblockMi from './fixtures/woodblock-mi.json' with { type: 'json' }
// Nôm Na Tống (Woodblock), SIL OFL 1.1. Enclosing 爪 contour [2] from 爬, plus 口 and 日.
import woodblockClaw from './fixtures/woodblock-claw.json' with { type: 'json' }
// Nôm Na Tống (Woodblock), SIL OFL 1.1. Wide enclosing 几 contour [1] from 风, plus 口 and 日.
import woodblockJi from './fixtures/woodblock-ji.json' with { type: 'json' }
// Noto Serif CJK, SIL OFL 1.1. Enclosing 米 from native 米 [0, 1, 2, 4, 5] + unscaled 咫 [4] sweep, plus 罒.
import serifMiZhi from './fixtures/serif-mi-zhi.json' with { type: 'json' }
// Noto Serif CJK JP 2.003, SIL OFL 1.1. The lower body of 百 supplies the seat.
import baiDonor from './fixtures/serif-ke-bai.json' with { type: 'json' }
// Noto Sans CJK JP and Zhuque Fangsong (SIL OFL 1.1).
import frameDonors from './fixtures/rice-walk-frames.json' with { type: 'json' }
// 爮 from TW-Kai (數位發展部, CNS11643全字庫, Open Government Data License 1.0).
// 爬 from Zhuque Fangsong and Kureedo (SIL OFL 1.1). See docs/licensing.md.
import clawFrames from './fixtures/claw-frames.json' with { type: 'json' }
// 咫 (Zhuque Fangsong, SIL OFL 1.1) and 𣥉 (TW-Kai, CNS11643, OGDL 1.0).
import rulerFrames from './fixtures/ruler-frames.json' with { type: 'json' }
// 毡 from Noto Sans CJK JP, SIL OFL 1.1.
import maoDonor from './fixtures/sans-fur-frame.json' with { type: 'json' }
// 尪 from Noto Sans CJK JP, SIL OFL 1.1.
import wangDonor from './fixtures/sans-limp-frame.json' with { type: 'json' }
// 夌/圥/贊, 麵/處, 玉, 艹 across Noto Sans/Serif CJK JP, Nôm Na Tống, Zhuque Fangsong, Kureedo (SIL OFL 1.1),
// and TW-Kai (CNS11643, Open Government Data License 1.0).
import shrineDonors from './fixtures/shrine-jade-donors.json' with { type: 'json' }
import parts from './fixtures/sans-lower-left.json' with { type: 'json' }

// 几 and 力 as the Sans export draws them (Noto Sans CJK, SIL OFL 1.1); 口 is the small export's
// box. The layout's weights are zero and its bias gives the second operand the right of the cell,
// as the font sets 日 in 旭.
const bias = Buffer.from(new Float32Array([0, 0, 1, 1, 0.45, 0, 1, 1]).buffer).toString('base64')
const source = (extra = {}, modelBias = bias) => {
  const input = {
    ...files,
    'layout.json': JSON.stringify({ ...layout, seeds: [[layout.seeds[0][0], modelBias]] }),
    ...shards('g', Object.entries({ ...parts, ...extra })),
  }
  return createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
}
const right = (/** @type {{ box: number[] }} */ part) => part.box[0] + part.box[2]
const drawn = async (/** @type {string} */ sequence) => (await compose(source(), sequence, { layout: 'composed' })).parts

describe('⿺ inside a larger description', () => {
  for (const sequence of ['⿱口⿺几力', '⿰口⿺几力']) {
    it(`sweeps 几 under 力 in ${sequence}`, async () => {
      const all = await drawn(sequence)
      const swept = all.filter(part => part.origin === 'swept glyph 几')
      const held = all.find(part => part.origin.endsWith('力'))
      // The strokes are pressed to the left and the foot is drawn out, as at the root.
      expect(swept).toHaveLength(2)
      expect(held).toBeDefined()
      if (!held) return
      const [strokes, foot] = swept
      // 力 stands right of the pressed strokes and over the foot, inside the cell 几 was given.
      expect(held.box[0]).toBeGreaterThan(right(strokes) - 40)
      expect(right(foot)).toBeGreaterThan(right(held) - 20)
      expect(held.box[1] + held.box[3]).toBeLessThan(foot.box[1] + foot.box[3])
      expect(foot.box[0]).toBeLessThan(held.box[0])
    })
  }
})

describe('a part held over a swept foot, once the drawing is weighted', () => {
  // The last is mirrored as a whole: the pair is fitted as it stands without the mirror.
  for (const sequence of ['⿱口⿺几力', '⿰口⿺几力', '⿰口⿾⿺几力']) {
    it(`stands clear of the foot in ${sequence}`, async () => {
      const from = source()
      await compose(from, sequence, { layout: 'composed' })
      const composer = new Composer(from.store())
      const all = composer.compose(sequence)
      const swept = all.filter(part => part.origin === 'swept glyph 几'), held = all.filter(part => part.origin.endsWith('力'))
      expect(swept).toHaveLength(2)
      expect(held).toHaveLength(1)
      // No ink of 力 stands within 12 font units of 几's: half of what the refit keeps clear,
      // `ROOM_MARGIN` of a stroke of about 60 units.
      expect(near(swept, held, composer.face, 12, 500)).toBe(false)
    })
  }
})

const edge0 = (/** @type {{ target: number[] }} */ p) => p.target[0] + 0.5 * (p.target[2] - p.target[0])

describe('a glyph swept in a cell smaller than the face', () => {
  // 几 drawn at half size in the lower right quarter: the pieces `sweptPart` answers hold contours
  // already scaled to the cell, so the stroke widths they state are half the glyph's own.
  const glyph = partOf({ ...parts.几.G, w: [80, 76] })
  const [x0, y0, x1, y1] = glyph.box, w = x1 - x0, h = y1 - y0
  const half = placed(glyph, glyph.box, [x0 + w / 2, y0, x1, y0 + h / 2], parts.几.ink, 'glyph 几')
  const whole = placed(glyph, glyph.box, glyph.box.slice(), parts.几.ink, 'glyph 几')

  it('states the stroke widths its scaled contours have', () => {
    for (const [p, scale] of /** @type {const} */ ([[whole, 1], [half, 0.5]])) {
      const swept = sweptPart(p, edge0(p), constants)
      expect(swept).toHaveLength(2)
      for (const piece of swept ?? []) for (const contour of piece.part.contours) {
        expect(contour.width[0]).toBeCloseTo(80 * scale, 5)
        expect(contour.width[1]).toBeCloseTo(76 * scale, 5)
      }
    }
  })
  it('moves both masters of the foot alike, so the heavy stroke keeps its width', () => {
    // The sweeping stroke is the one that reaches the glyph's lower right corner. Point by point,
    // its heavy master stands as far from its light one after the sweep as before it.
    const sweep = glyph.contours.find(contour => {
      const xs = contour.light.filter((_, i) => i % 2 === 0), ys = contour.light.filter((_, i) => i % 2 === 1)
      return Math.max(...xs) > x1 - 0.15 * w && Math.min(...ys) < y0 + 0.25 * h && Math.max(...ys) - Math.min(...ys) > 0.3 * h
    })
    expect(sweep).toBeDefined()
    if (!sweep) return
    for (const [p, scale] of /** @type {const} */ ([[whole, 1], [half, 0.5]])) {
      const swept = sweptPart(p, edge0(p), constants)
      expect(swept).toHaveLength(2)
      if (!swept) continue
      const [contour] = swept[1].part.contours
      for (let i = 0; i < contour.light.length; i += 2)
        expect(contour.heavy[i] - contour.light[i]).toBeCloseTo((sweep.heavy[i] - sweep.light[i]) * scale, 5)
    }
  })
  it('measures a glyph that states no width by the width its ink calls for', () => {
    const plain = partOf({ ...parts.几.G })
    const swept = sweptPart(placed(plain, plain.box, half.target, parts.几.ink, 'glyph 几'), edge0(half), constants)
    const [sx, sy] = [0.5, 0.5]
    const own = [0, 1].map(axis => constants.STEM_CURVE[axis][0] + constants.STEM_CURVE[axis][1] * parts.几.ink / 1000)
    for (const piece of swept ?? []) for (const contour of piece.part.contours) {
      expect(contour.width[0]).toBeCloseTo(own[0] * sx, 5)
      expect(contour.width[1]).toBeCloseTo(own[1] * sy, 5)
    }
    expect(swept).toHaveLength(2)
  })
})

describe('⿺ round a part with no host cut, as the whole description', () => {
  for (const sequence of ['⿺几⿱口力', '⿺几⿰口力']) {
    it(`sweeps 几 under the part in ${sequence}`, async () => {
      const all = await drawn(sequence)
      const swept = all.filter(part => part.origin === 'swept glyph 几')
      const held = all.filter(part => !part.origin.startsWith('swept'))
      expect(swept).toHaveLength(2)
      expect(held).toHaveLength(2)
      const [strokes, foot] = swept
      // Both operands of the part stand right of the pressed strokes and over the foot.
      for (const part of held) {
        expect(part.box[0]).toBeGreaterThan(right(strokes) - 40)
        expect(right(foot)).toBeGreaterThan(right(part) - 20)
        expect(part.box[1] + part.box[3]).toBeLessThan(foot.box[1] + foot.box[3])
      }
    })
  }
  it('sweeps 几 under an empty slot', async () => {
    const drawing = await compose(source(), '⿺几⬚', { layout: 'composed' })
    const swept = drawing.parts.filter(part => part.origin === 'swept glyph 几')
    expect(swept).toHaveLength(2)
    expect(drawing.slots).toHaveLength(1)
    const [strokes, foot] = swept, [slot] = drawing.slots
    expect(slot.box[0]).toBeGreaterThan(right(strokes) - 40)
    expect(right(foot)).toBeGreaterThan(right(slot) - 20)
  })
})

describe('the enclosing form of 木', () => {
  for (const layout of ['composed', 'cells']) {
    it(`holds another operand over its final stroke in ${layout} layout`, async () => {
      const options = { layout, separate: true }
      const result = await compose(source(), '⿺木口', options)
      expect(result.parts[0].origin).toBe(layout === 'cells' ? 'cells 木' : 'enclosing 木')
      expect(result.parts).toHaveLength(2)
      const [wood, inside] = result.parts.map(part => part.box)
      expect(inside[0]).toBeGreaterThan(wood[0] + wood[2] / 3)
      expect(inside[1] + inside[3]).toBeLessThan(wood[1] + wood[3])
      // The measured ink opening gives tall operands room up toward the top of 木 without overlap.
      expect(inside[3]).toBeGreaterThan(wood[3] * 0.48)
      const frameMask = pathMask(result.parts[0].d, 256)
      expect(pathMask(result.parts[1].d, 256).some((ink, i) => ink && frameMask[i])).toBe(false)
      const empty = await compose(source(), '⿺木⬚', options)
      expect(empty.slots).toHaveLength(1)
    })
  }
})

it('keeps the encoded 术 and the dot spelling on their ordinary rendering paths', async () => {
  const extra = { 术: { ...records.木, s: '⿺木丶' }, 丶: records.永, '⿺木丶': { e: '术' } }
  const src = source(extra)
  const ordinary = await compose(src, '术')
  const spelled = await compose(src, '⿺木丶')
  expect(ordinary.d).toBe(spelled.d)
  expect(spelled.parts[0].origin).toBe('glyph 术')
  const separate = await compose(src, '⿺木丶', { separate: true })
  expect(separate.parts.some(p => p.origin === 'enclosing 木')).toBe(false)
})

describe('克 enclosing another component', () => {
  const extra = { 克: records.木, 尅: { G: keDonor, ink: 5000 } }
  for (const layout of ['composed', 'cells']) {
    it(`uses the 尅 frame and clears its foot in ${layout} layout`, async () => {
      const { parts } = await compose(source(extra), '⿺克口', { layout, separate: true })
      expect(parts).toHaveLength(2)
      const [frame, inner] = parts
      expect(frame.d.match(/M/g)).toHaveLength(6)
      expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] / 2)
      expect(inner.box[1] + inner.box[3]).toBeLessThan(frame.box[1] + frame.box[3])
      // 尅 keeps its shoulder-aligned top cap so 口 stays proportional below 克's vertical tip.
      if (layout === 'composed') expect(inner.box[1]).toBeGreaterThan(frame.box[1] + frame.box[3] * 0.04)
    })
  }
  it('keeps the next column outside a nested 克 enclosure', async () => {
    const { parts } = await compose(source(extra, layout.seeds[0][1]), '⿰⿺克口口', { separate: true })
    const [frame, inside, neighbour] = parts
    expect(neighbour.box[0]).toBeGreaterThan(right(inside))
    expect(neighbour.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] / 2)
  })

  it('carries the reflection pivot when seating a mirrored operand', async () => {
    const options = { separate: true }
    const plain = await compose(source(extra), '⿺克口', options)
    const mirror = await compose(source(extra), '⿺克⿾口', options)
    // 口 in this fixture is symmetric. Reflection keeps its ink in the same box.
    const ink = p => {
      const points = pathRings(p.d).flat()
      return pointsBox(points)
    }
    const expected = ink(plain.parts[1])
    ink(mirror.parts[1]).forEach((edge, i) => expect(Math.abs(edge - expected[i])).toBeLessThan(1))
  })

})

it('preserves the tall Serif mouth above the hook, including its reflection', async () => {
  const src = source({ 克: records.木, 兡: { G: baiDonor, ink: 5000 } })
  const options = { fontStyle: 'serif', separate: true }
  const cold = await sketch(src, '⿺克口', options)
  for (const seq of ['⿺克口', '⿺克⿾口']) {
    const { parts } = await compose(src, seq, options)
    expect(parts[0].origin).toContain('兡')
    const [l, b, r, t] = pointsBox(pathRings(parts[1].d).flat())
    expect(r - l).toBeGreaterThan(390)
    expect(t - b).toBeGreaterThan(535)
    expect(t - b).toBeLessThan(625)
  }
  expect(await sketch(src, '⿺克口', options)).toEqual(cold)
})

it('preloads the tall 口 donor only for a TW-Kai 克 mouth', () => {
  for (const inner of ['口', ['⿾', '口']]) {
    expect(designedSources(['⿺', '克', inner], 'regular')).toContain('加')
    expect(designedSources(['⿺', '克', inner], 'serif')).not.toContain('加')
  }
  expect(designedSources(['⿺', '克', '日'], 'regular')).not.toContain('加')
})

it('gives both stacked mouths more height than a single mouth in Serif', async () => {
  const src = source({ 克: records.木, 兡: { G: baiDonor, ink: 5000 }, 呂: records.口 })
  const options = { fontStyle: 'serif', separate: true }
  const bounds = async inner => {
    const { parts } = await compose(src, '⿺克' + inner, options)
    const [, bottom, , top] = pointsBox(parts.slice(1).flatMap(p => pathRings(p.d).flat()))
    return { bottom, height: top - bottom }
  }
  const mouth = await bounds('口')
  for (const inner of ['呂', '⿱口口']) {
    const stack = await bounds(inner)
    expect(stack.height).toBeGreaterThan(mouth.height + 30)
    expect(stack.bottom).toBeLessThan(mouth.bottom)
  }
})

it('uses the same Sans 克 opening before and after sibling glyphs load', async () => {
  const src = source({ 日: records.口, 克: records.木, 尅: { G: keDonor, ink: 5000 } })
  const sequence = '⿰口⿺克日'
  const cold = await sketch(src, sequence)
  await compose(src, sequence)
  expect(await sketch(src, sequence)).toEqual(cold)
})

describe('米 and 走 lower-left frames', () => {
  const extra = { 米: records.木, 走: records.木, '𮇇': { G: frameDonors.rice, ink: 5000 }, 趄: { G: frameDonors.walk, ink: 5000 } }
  for (const layout of ['composed', 'cells']) {
    for (const [outer, count] of [['米', 3], ['走', 7]]) {
      it(`keeps the complete ${outer} around a nested mouth in ${layout}`, async () => {
        const { parts } = await compose(source(extra), '⿰口⿺' + outer + '口', { layout, separate: true })
        expect(parts).toHaveLength(3)
        const [, frame, inner] = parts
        expect(frame.d.match(/M/g)).toHaveLength(count)
        expect(inner.box[0]).toBeGreaterThan(frame.box[0])
        expect(right(frame)).toBeGreaterThan(right(inner))
      })
    }
  }

  it('keeps the donor 走 contours when fitting Serif 呂', async () => {
    const src = source({ ...extra, 呂: records.口 })
    const opts = { fontStyle: 'serif', separate: true }
    await compose(src, '⿺走呂', opts)
    const composer = new Composer(src.store(), opts)
    const node = ['⿺', '走', '呂']
    const donor = composer.lowerLeftFrame(node, composer.face)
    const fitted = composer.counterInFrame(node, composer.face, false)
    expect(fitted?.[0].part.contours).toEqual(donor.frame.part.contours)
    expect(fitted[1].target[0]).toBeGreaterThan((donor.frame.target[0] + donor.frame.target[2]) / 2)
  })

  it('partitions the native 𮇇 and 趄 when their leaves are drawn separately', async () => {
    for (const [seq, donor] of [['⿺米日', '𮇇'], ['⿺走且', '趄']]) {
      const { parts } = await compose(source({ ...extra, 日: records.口, 且: records.口 }), seq, { separate: true })
      expect(parts.map(p => p.origin)).toEqual([`glyph ${donor}`, `glyph ${donor}`])
      expect(parts.map(p => p.d.match(/M/g).length)).toEqual(donor === '𮇇' ? [3, 3] : [7, 4])
    }
  })

  it('prefers native 走:⿺0 hosts over the designed 趄 cut and keeps borrowed host proportions in designed frames', async () => {
    // When a native 走 ⿺0 host (超) is present, ⿺走充 uses it rather than forcing 趄 and
    // preserves the learned inner box instead of crushing 充 via seatInDesignedFrame.
    const chaoWalk = { ...frameDonors.walk, b: [34, -81, 966, 840] }
    const narrowChong = { ...records.木, G: { ...records.木.G, b: [340, -80, 970, 840] } }
    const baseSrc = source({
      ...extra,
      超: { G: chaoWalk, ink: 5000 },
      統: narrowChong,
      充: { ...records.木, G: { ...records.木.G, b: [40, -80, 960, 840] } },
    })
    await compose(baseSrc, '⿺走充')
    const store = baseSrc.store()
    const walkHost = { h: '超', op: '⿺', r: 1, k: [4, 5, 6, 7, 8, 9, 10], b: chaoWalk.b, v: 1, j: 0, d: 0, wh: 1, si: 3000, ok: ['召'] }
    const chongHost = { h: '統', op: '⿰', r: 1, k: [0], b: [340, -80, 970, 840], v: 1, j: 0, d: 0, wh: 1, si: 2500, ok: ['糸'] }
    const withWalkHosts = {
      ...store,
      hosts: (key, place) => {
        if (key === '走' && place === '⿺0') return [walkHost]
        if (key === '充' && place === 'R') return [chongHost]
        return store.hosts(key, place)
      },
      places: key => key === '走' ? ['⿺0'] : key === '充' ? ['R'] : store.places(key),
    }
    const withNativeWalk = new Composer(withWalkHosts).compose('⿺走充')
    const walkSketch = new Composer(withWalkHosts).sketch('⿺走充')
    expect(withNativeWalk[0].origin).toBe('learned 超')
    // sketch() skips the designed 趄 fallback when a native 走:⿺0 host exists, matching learned().
    expect(walkSketch[1].box[0]).toBeCloseTo(withNativeWalk[1].target[0], 0)
    expect(walkSketch[1].box[2]).toBeCloseTo(withNativeWalk[1].target[2], 0)
    const innerH = withNativeWalk[1].target[3] - withNativeWalk[1].target[1]
    const outerH = withNativeWalk[0].target[3] - withNativeWalk[0].target[1]
    expect(innerH).toBeGreaterThan(outerH * 0.65)

    // Even when falling back to designed 趄 (no 走:⿺0 hosts), a borrowed narrow inner host
    // keeps its tall proportions inside the opening instead of using square standalone 充 + 1.15 cap.
    const withoutWalkHosts = {
      ...store,
      hosts: (key, place) => (key === '充' && place === 'R') ? [chongHost] : store.hosts(key, place),
      places: key => key === '充' ? ['R'] : store.places(key),
    }
    const fallbackParts = new Composer(withoutWalkHosts).compose('⿺走充')
    expect(fallbackParts[0].origin).toBe('learned 趄')
    const fbInnerH = fallbackParts[1].target[3] - fallbackParts[1].target[1]
    const fbInnerW = fallbackParts[1].target[2] - fallbackParts[1].target[0]
    expect(fbInnerH / fbInnerW).toBeGreaterThan(1.25)
    // Open sides (top, right) of clearLowerLeftRoom stay open up to the frame's ink opening
    // rather than shrinking the donor's held box by 0.90.
    const designedWalk = new Composer(withoutWalkHosts).enclosureForm('⿺', '走')
    expect(designedWalk.piece.held[3]).toBeCloseTo(designedWalk.piece.box[3], 0)
    expect(fallbackParts[1].target[3]).toBeGreaterThan(fallbackParts[0].target[3] * 0.85)
  })

  it('draws the Fangsong net from the four contours above 正 in 罡', async () => {
    const src = source({ 米: { G: frameDonors.brushRice, ink: 5000 }, 罡: { G: frameDonors.brushNet, ink: 5000 } })
    for (const layout of ['composed', 'cells']) {
      const { parts } = await compose(src, '⿺米罒', { fontStyle: 'fangsong', layout, separate: true })
      expect(parts).toHaveLength(2)
      expect(parts[1].origin).toBe('host 罡')
      expect(parts[1].d.match(/M/g)).toHaveLength(4)
      const [left, bottom, right, top] = pointsBox(pathRings(parts[1].d).flat())
      const [, frameBottom, , frameTop] = pointsBox(pathRings(parts[0].d).flat())
      const height = frameTop - frameBottom
      expect(top - bottom).toBeGreaterThan(height * 0.32)
      expect((top + bottom) / 2).toBeGreaterThan(frameBottom + height * 0.60)
      expect(right - left).toBeGreaterThan(top - bottom)
      expect(right - left).toBeGreaterThan(parts[0].box[2] * 0.53)
    }
  })

  it('uses the same 米 contours around 罒 as around 口', async () => {
    const src = source({ 米: { G: frameDonors.brushRice, ink: 5000 }, 罡: { G: frameDonors.brushNet, ink: 5000 } })
    const options = { fontStyle: 'fangsong', separate: true }
    await compose(src, '⿺米罒', options)
    await compose(src, '⿺米口', options)
    const composer = new Composer(src.store(), options)
    const [netFrame] = composer.compose('⿺米罒')
    const [mouthFrame] = composer.compose('⿺米口')
    expect(netFrame.part.contours).toEqual(mouthFrame.part.contours)
  })

  it('keeps the two Fangsong 米 dots together with the enclosing 木, respecting donor exclusion', async () => {
    const src = source({ 米: { G: frameDonors.brushRice, ink: 5000 } })
    const options = { fontStyle: 'fangsong', separate: true }
    const { parts } = await compose(src, '⿺米口', options)
    expect(parts[0].d.match(/M/g)).toHaveLength(4)
    const riceCut = new Composer(src.store(), options).enclosureForm('⿺', '米')
    const frameH = riceCut.piece.box[3] - riceCut.piece.box[1]
    const heldH = riceCut.piece.held[3] - riceCut.piece.held[1]
    // Lowering the borrowed 木 sweep opens >65% of the frame height for tall operands.
    expect(heldH).toBeGreaterThan(frameH * 0.65)
    const composer = new Composer(src.store(), { ...options, exclude: ['木'] })
    expect(composer.enclosureForm('⿺', '米')).toBeNull()
  })
})

describe('爪 lower-left frames', () => {
  for (const [fontStyle, donor, inner, glyph, count] of [
    ['regular', '爮', '包', clawFrames.kai, 3],
    ['fangsong', '爬', '巴', clawFrames.fangsong, 2],
    ['pen-writing', '爬', '巴', clawFrames.kureedo, 2],
  ]) {
    it(`keeps the enclosing strokes of ${donor} together in ${fontStyle}`, async () => {
      const src = source({ 爪: records.木, [inner]: records.口, [donor]: { G: glyph, ink: 5000 } })
      for (const layout of ['composed', 'cells']) {
        const { parts } = await compose(src, '⿰口⿺爪口', { fontStyle, layout, separate: true })
        expect(parts).toHaveLength(3)
        expect(parts[1].d.match(/M/g)).toHaveLength(count)
        const [, frame, mouth] = parts
        expect(mouth.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] / 2)
        expect(mouth.box[2] * mouth.box[3]).toBeGreaterThan(0.24 * frame.box[2] * frame.box[3])
        expect(mouth.box[1] + mouth.box[3]).toBeGreaterThan(frame.box[1] + 0.70 * frame.box[3])
      }
      const composer = new Composer(src.store(), { fontStyle })
      expect(composer.enclosureForm('⿺', '爪')?.piece.contours).toHaveLength(count)
      const { parts } = await compose(src, '⿺爪' + inner, { fontStyle, separate: true })
      expect(parts.map(p => p.origin)).toEqual([`glyph ${donor}`, `glyph ${donor}`])
      expect(parts[0].d.match(/M/g)).toHaveLength(count)
      expect(new Composer(src.store(), { fontStyle, exclude: [donor] }).enclosureForm('⿺', '爪')).toBeNull()
    })
  }
})

describe('尺 lower-left frames', () => {
  for (const [fontStyle, donor, glyph] of [
    ['fangsong', '咫', rulerFrames.fangsong],
    ['regular', '𣥉', rulerFrames.kai],
  ]) {
    it(`fits a nested 日 above the 尺 from ${donor}`, async () => {
      const src = source({ 尺: records.木, 日: records.口, [donor]: { G: glyph, ink: 5000 } })
      for (const layout of ['composed', 'cells']) {
        const { parts } = await compose(src, '⿰口⿺尺日', { fontStyle, layout, separate: true })
        const [, frame, day] = parts
        expect(frame.origin).toBe(`host ${donor}`)
        expect(day.box[2]).toBeGreaterThan(frame.box[2] * 0.35)
        expect(day.box[3]).toBeGreaterThan(frame.box[3] * 0.55)
      }
      const excluded = new Composer(src.store(), { fontStyle, exclude: [donor] })
      expect(excluded.enclosureForm('⿺', '尺')).toBeNull()
    })
  }
})

it('keeps 𣬰 as a whole and uses the 毡 enclosure when its operands are separate', async () => {
  const description = '⿺毛日'
  const src = source({
    毛: records.木, 日: records.口, 毡: { G: maoDonor, ink: 5000 },
    𣬰: { ...records.木, s: description }, [description]: { e: '𣬰' },
  })
  const native = await compose(src, description, { layout: 'composed' })
  expect(native.parts.map(p => p.origin)).toEqual(['glyph 𣬰'])
  for (const layout of ['composed', 'cells']) {
    const { parts } = await compose(src, description, { layout, separate: true })
    expect(parts.map(p => p.origin)).toEqual(['host 毡', 'glyph 日'])
    expect(parts[1].box[3]).toBeGreaterThan(parts[0].box[3] * 0.55)
  }
  const excluded = await compose(src, description, { layout: 'composed', separate: true, exclude: ['毡'] })
  expect(excluded.parts.some(p => p.origin === 'host 毡')).toBe(false)
})

it('keeps 𡯙 as a whole and uses the 尪 enclosure when its operands are separate', async () => {
  const description = '⿺尢日'
  const src = source({
    尢: records.木, 日: records.口, 尪: { G: wangDonor, ink: 5000 },
    𡯙: { ...records.木, s: description }, [description]: { e: '𡯙' },
  })
  const native = await compose(src, description, { layout: 'composed' })
  expect(native.parts.map(p => p.origin)).toEqual(['glyph 𡯙'])
  for (const layout of ['composed', 'cells']) {
    const { parts } = await compose(src, description, { layout, separate: true })
    expect(parts.map(p => p.origin)).toEqual(['host 尪', 'glyph 日'])
    expect(parts[1].box[3]).toBeGreaterThan(parts[0].box[3] * 0.55)
  }
  const excluded = await compose(src, description, { layout: 'composed', separate: true, exclude: ['尪'] })
  expect(excluded.parts.some(p => p.origin === 'host 尪')).toBe(false)
})

/** @param {{d: string}[]} parts @param {string} label */
function expectSeparateInk(parts, label) {
  const masks = parts.map(part => pathMask(part.d, 512))
  for (const [i, mask] of masks.entries()) {
    for (const other of masks.slice(i + 1)) expect(mask.some((ink, j) => ink && other[j]), label).toBe(false)
  }
}

it('assembles the Misato shrine character from standard 艹, 夌/圥/贊 土儿 top, and enclosing 夂 donors across all six faces', async () => {
  const sequence = '⿱艹⿺夌玉'
  for (const [fontStyle, faceDonors] of Object.entries(shrineDonors)) {
    const topHost = fontStyle === 'fangsong' ? '贊' : fontStyle === 'woodblock' ? '圥' : '夌'
    const footHost = fontStyle === 'fangsong' || fontStyle === 'woodblock' ? '處' : '麵'
    const expectedCap = fontStyle === 'regular' ? 'TW-Kai: 艹' : 'glyph 艹'
    const expectedBody = `enclosing 夌 from ${topHost}+${footHost}`
    const baseDonors = topHost === '夌' ? faceDonors : { ...faceDonors, 夌: records.木 }
    const src = source(baseDonors)
    for (const layout of ['composed', 'cells']) {
      const { parts } = await compose(src, sequence, { layout, separate: true, fontStyle })
      expect(parts.map(p => p.origin), `${fontStyle}/${layout}`).toEqual([expectedCap, expectedBody, 'glyph 玉'])
      if (layout === 'cells') expect(parts.map(p => p.leaf), `${fontStyle}/cells leaves`).toEqual([0, 1, 2])
      const [, body, jade] = parts
      expect(jade.box[2], `${fontStyle}/${layout}`).toBeGreaterThan(body.box[2] * 0.40)
      expect(right(jade), `${fontStyle}/${layout}`).toBeLessThanOrEqual(right(body))
      expectSeparateInk(parts, `${fontStyle} ${sequence}/${layout}`)
    }
    const composer = new Composer(src.store(), { fontStyle, separate: true })
    const rawParts = composer.compose(sequence)
    expect(Boolean(rawParts[2].fixed), `${fontStyle} jade fixed`).toBe(fontStyle !== 'sans' && fontStyle !== 'serif')
    const topCount = fontStyle === 'sans' || fontStyle === 'serif' ? 5 : 1
    const rawBody = rawParts[1]
    const bodyContours = rawBody.part.contours
    const footContours = bodyContours.slice(topCount)
    if (fontStyle === 'woodblock' || fontStyle === 'fangsong') {
      // A continuous silhouette and its counter. A separate tail cut reintroduces a seam.
      expect(footContours, fontStyle).toHaveLength(2)
    }
    const tiers = [bodyContours.slice(0, topCount), footContours].map(contours => ({
      d: svgPath([{ ...rawBody, part: derived(rawBody.part, contours) }]),
    }))
    expectSeparateInk(tiers, `${fontStyle} top-foot internal overlap`)
    for (const [nestedSeq, sliceStart] of /** @type {const} */ ([[`⿰口${sequence}`, 1], [`⿱${sequence}口`, 0]])) {
      for (const layout of ['composed', 'cells']) {
        const nested = await compose(src, nestedSeq, { layout, separate: true, fontStyle })
        const shrineParts = nested.parts.slice(sliceStart, sliceStart + 3)
        expect(shrineParts.map(p => p.origin), `${fontStyle} ${nestedSeq}/${layout}`).toEqual([expectedCap, expectedBody, 'glyph 玉'])
        expectSeparateInk(shrineParts, `${fontStyle} ${nestedSeq}/${layout}`)
        if (layout === 'cells') expect(shrineParts.map(p => p.leaf)).toEqual([sliceStart, sliceStart + 1, sliceStart + 2])
        if (sliceStart === 1) {
          expect(Math.min(...shrineParts.map(p => p.box[0])), `${fontStyle} ${nestedSeq}/${layout}`).toBeGreaterThan(nested.parts[0].box[0])
        } else {
          expect(Math.max(...shrineParts.map(p => p.box[1] + p.box[3])), `${fontStyle} ${nestedSeq}/${layout}`).toBeLessThan(nested.parts[3].box[1] + nested.parts[3].box[3])
        }
      }
    }
    for (const excluded of new Set([topHost, footHost, '艹', '夌', '玉'])) {
      const fallback = await compose(src, sequence, { exclude: [excluded], fontStyle })
      expect(fallback.origins, `${fontStyle} exclude ${excluded}`).not.toContain(expectedBody)
    }
    const foreignJade = { ...faceDonors.玉, G: { ...faceDonors.玉.G, f: 1 } }
    const foreignRes = await compose(source({ ...baseDonors, 玉: foreignJade }), sequence, { fontStyle })
    expect(foreignRes.origins, `${fontStyle} foreign jade`).not.toContain(expectedBody)
    for (const host of [topHost, footHost]) {
      const donor = faceDonors[host]
      const alteredDonor = { ...donor, G: { ...donor.G, p: [...donor.G.p, donor.G.p[0]] } }
      const altered = await compose(source({ ...baseDonors, [host]: alteredDonor }), sequence, { fontStyle })
      expect(altered.origins, `${fontStyle} altered ${host}`).not.toContain(expectedBody)
    }
  }
})

it('gives both tiers of the source 393 metric unit their full height above 克', async () => {
  const src = source({ 克: records.木, 兡: { G: baiDonor, ink: 5000 }, 从: records.口, 韭: records.木 })
  for (const layout of ['composed', 'cells']) {
    const { parts } = await compose(src, '⿺克⿱从韭', { fontStyle: 'serif', layout, separate: true })
    expect(parts).toHaveLength(3)
    const [ke, top, bottom] = parts.map(p => p.box)
    expect(top[1]).toBeLessThan(bottom[1])
    expect(bottom[1] + bottom[3] - top[1]).toBeGreaterThan(ke[3] * 0.75)
  }
})

it('draws the complete native 意 inside the Fangsong metric 克', async () => {
  const src = source({ 克: records.木, 尅: { G: keDonor, ink: 5000 }, 意: records.口 })
  for (const layout of ['composed', 'cells']) {
    const { parts } = await compose(src, '⿺克意', { fontStyle: 'fangsong', layout, separate: true })
    expect(parts).toHaveLength(2)
    expect(parts[1].origin).toBe('glyph 意')
    expect(parts[1].d.match(/M/g)).toHaveLength(records.口.G.p.length)
  }
})

describe('a turned stroke swept round another part', () => {
  // 乙 as one outline: a bar, a stroke falling from its right end to the lower left, and a foot
  // with a hook rising from its end.
  const outline = [100, 800, 900, 800, 320, 100, 800, 100, 800, 250, 900, 250, 900, 0, 100, 0, 100, 120, 680, 700, 100, 700]
  const int16 = (/** @type {number[]} */ values) => Buffer.from(Int16Array.from(values).buffer).toString('base64')
  const glyph = partOf({ v: 1, b: [100, 0, 900, 800], p: [['M' + 'L'.repeat(outline.length / 2 - 1), int16(outline.map(v => v * 4)), int16(outline.map(() => 0))]] })
  const whole = placed(glyph, glyph.box, glyph.box.slice(), 3200, 'glyph 乙')

  it('presses the head to the edge and leaves the foot and its hook', () => {
    const swept = sweptPart(whole, 500, constants)
    expect(swept).toHaveLength(1)
    if (!swept) return
    expect(swept[0].origin).toBe('swept glyph 乙')
    const [contour] = swept[0].part.contours, [before] = glyph.contours
    const xs = (/** @type {(y: number) => boolean} */ keep) => [...contour.light].filter((_, i) => i % 2 === 0 && keep(contour.light[i + 1]))
    // The head is read on sampled rows, so it lands within a few units of the edge.
    expect(Math.abs(Math.max(...xs(y => y >= 700)) - 500)).toBeLessThan(8)
    // The foot, and the hook at its end, stand where the glyph draws them.
    for (let i = 0; i < before.light.length; i += 2)
      if (before.light[i + 1] <= 100 || before.light[i] >= 800 && before.light[i + 1] <= 250) expect(contour.light[i]).toBeCloseTo(before.light[i], 5)
  })
  it('leaves a head already left of the edge', () => {
    expect(sweptPart(whole, 950, constants)).toBeNull()
  })
})

describe('Woodblock metric-gram ⿺克 enclosure', () => {
  it('cuts the native 尅 frame [0, 1] and seats 兆 inside metricKeSeats without sweeping 克', async () => {
    const from = source(woodblockKe)
    const normal = await compose(from, '⿺克兆', { fontStyle: 'woodblock', layout: 'composed' })
    const separate = await compose(from, '⿺克兆', { fontStyle: 'woodblock', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['learned 尅', 'glyph 兆'])
    const [frame, inner] = separate.parts
    expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] * 0.45)
    expect(inner.box[1] + inner.box[3]).toBeLessThan(frame.box[1] + frame.box[3] * 0.85)
  })
})

describe('Woodblock ⿺尺 enclosure', () => {
  it('cuts the native 咫 frame [0, 2] and seats 日 cleanly above the sweep', async () => {
    const from = source(woodblockChi)
    const normal = await compose(from, '⿺尺日', { fontStyle: 'woodblock', layout: 'composed' })
    const separate = await compose(from, '⿺尺日', { fontStyle: 'woodblock', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['host 咫', 'glyph 日'])
    const [frame, inner] = separate.parts
    expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] * 0.4)
    expect(inner.box[1] + inner.box[3]).toBeLessThan(frame.box[1] + frame.box[3] * 0.85)
  })
})

describe('Woodblock ⿺米 enclosure', () => {
  it('assembles 米 from Woodblock 丷 strokes and enclosing 木, seating 罒 above the sweep', async () => {
    const from = source(woodblockMi)
    const normal = await compose(from, '⿺米罒', { fontStyle: 'woodblock', layout: 'composed' })
    const separate = await compose(from, '⿺米罒', { fontStyle: 'woodblock', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['host 米', 'glyph 罒'])
    const [frame, inner] = separate.parts
    expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] * 0.35)
    expect(inner.box[1] + inner.box[3]).toBeLessThan(frame.box[1] + frame.box[3] * 0.75)
  })
})

describe('Serif ⿺米 enclosure', () => {
  it('assembles 米 from native 米 and unscaled 咫 sweep, seating 罒 cleanly above the sweep', async () => {
    const from = source(serifMiZhi)
    const normal = await compose(from, '⿺米罒', { fontStyle: 'serif', layout: 'composed' })
    const separate = await compose(from, '⿺米罒', { fontStyle: 'serif', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['host 米', 'glyph 罒'])
    const [frame, inner] = separate.parts
    expect(frame.d.match(/M/g).length).toBe(6)
    expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] * 0.42)
    expect(inner.box[1] + inner.box[3]).toBeLessThan(frame.box[1] + frame.box[3] * 0.75)
  })

  it('preloads 咫 and 𮇇 for Serif ⿺米 and falls back when 咫 is excluded', async () => {
    const preloaded = designedSources(['⿺', '米', '罒'], 'serif')
    expect(preloaded).toContain('米')
    expect(preloaded).toContain('咫')
    expect(preloaded).toContain('𮇇')
    const from = source(serifMiZhi)
    await compose(from, '⿺米罒', { fontStyle: 'serif' })
    const composer = new Composer(from.store(), { fontStyle: 'serif', exclude: ['咫'] })
    expect(composer.enclosureForm('⿺', '米')).toBeNull()
  })
})

describe('Woodblock ⿺爪 enclosure', () => {
  it('cuts the native 爬 frame [2] without overriding standalone learned 爬 layout', async () => {
    const from = source(woodblockClaw)
    const normal = await compose(from, '⿺爪日', { fontStyle: 'woodblock', layout: 'composed' })
    const separate = await compose(from, '⿺爪日', { fontStyle: 'woodblock', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['learned 爬', 'glyph 日'])
    const composer = new Composer(from.store(), { fontStyle: 'woodblock' })
    const cut = composer.enclosureForm('⿺', '爪')
    expect(cut?.record.h).toBe('爬')
    expect(cut?.piece.contours).toHaveLength(1)
    expect(cut?.piece.held).toBeDefined()
  })
})

describe('Woodblock ⿵几 enclosure', () => {
  it('cuts the wide 风 [1] frame for ⿵几 and seats 日 cleanly inside without colliding', async () => {
    const preloaded = designedSources(['⿵', '几', '日'], 'woodblock')
    expect(preloaded).toContain('风')
    const from = source(woodblockJi)
    const normal = await compose(from, '⿵几日', { fontStyle: 'woodblock', layout: 'composed' })
    const separate = await compose(from, '⿵几日', { fontStyle: 'woodblock', layout: 'composed', separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.parts).toHaveLength(2)
    expect(separate.parts.map(p => p.origin)).toEqual(['learned 风', 'glyph 日'])
    const [frame, inner] = separate.parts
    expect(inner.box[0]).toBeGreaterThan(frame.box[0] + frame.box[2] * 0.15)
    expect(inner.box[0] + inner.box[2]).toBeLessThan(frame.box[0] + frame.box[2] * 0.78)
  })
})

it('never falls back to foreign v=0 glyphs or hosts in Fangsong and composes 𰺿 / ⿺𰺿口 / ⿺𰺿刂 natively (#1003)', async () => {
  const nativeBox = (x0, y0, x1, y1) => ({
    b: [x0, y0, x1, y1],
    v: 1,
    p: [['MLLL', Buffer.from(new Int16Array([x0 * 4, y0 * 4, x1 * 4, y0 * 4, x1 * 4, y1 * 4, x0 * 4, y1 * 4]).buffer).toString('base64'), '']],
  })
  const foreignJigmo = { ...nativeBox(40, -50, 960, 840), v: 0, f: 1 }
  const jujakHangul = { ...nativeBox(100, 0, 900, 800), v: 0, k: 1 }
  const bundledHangul = { ...nativeBox(100, 0, 900, 800), v: 0, bundled: true }
  const src = source({
    '𰺿': { G: foreignJigmo },
    '仮': { G: foreignJigmo },
    '辶': { G: nativeBox(40, -40, 960, 820) },
    '十': { G: nativeBox(150, 100, 850, 800) },
    '日': { G: nativeBox(200, 100, 800, 750) },
    '厶': { G: nativeBox(200, 100, 800, 700) },
    '口': { G: nativeBox(180, 120, 820, 760) },
    '刂': { G: nativeBox(300, 60, 760, 820) },
    '㐅': { G: foreignJigmo, ink: 4188 },
    '乂': { G: nativeBox(60, -80, 950, 750), ink: 3975 },
    '夊': { G: foreignJigmo, ink: 5818 },
    '夂': { G: nativeBox(80, -90, 920, 780), ink: 5397 },
    '가': { G: jujakHangul },
    '나': { G: bundledHangul },
  })
  // Jujak Batang Hangul companion remains allowed in Fangsong; bundled Sans Hangul is rejected.
  await compose(src, '가', { fontStyle: 'fangsong' })
  await compose(src, '나', { fontStyle: 'fangsong' }).catch(() => {})
  await compose(src, '㐅', { fontStyle: 'fangsong' })
  await compose(src, '夊', { fontStyle: 'fangsong' })
  for (const sequence of ['𰺿', '⿺𰺿口', '⿺𰺿刂']) {
    await compose(src, sequence, { fontStyle: 'fangsong' })
    const c = new Composer(src.store(), { fontStyle: 'fangsong' })
    expect(c.glyphRecord('𰺿')).toBeNull()
    expect(c.glyphRecord('가')).not.toBeNull()
    expect(c.glyphRecord('나')).toBeNull()
    expect(c.ink('㐅')).toBe(3975)
    expect(c.ink('夊')).toBe(5397)
    expect(c.cutOf({ h: '仮', v: 0, k: [0], b: [40, -50, 960, 840] })).toBeNull()
    expect(c.pieceOf({ h: '仮', v: 0, k: [0], b: [40, -50, 960, 840] }).contours).toHaveLength(0)
    const parts = c.compose(sequence)
    expect(parts.length).toBeGreaterThanOrEqual(4)
    expect(parts.every(p => !p.origin.includes('𰺿'))).toBe(true)
    expect(parts.every(p => p.part.contours.every(ct => !ct.foreign))).toBe(true)
  }
})

const f7FangsongDir = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/fangsong-bb67056')
it.if(existsSync(join(f7FangsongDir, 'manifest.json')))('composes 𰺿, ⿺𰺿口, and ⿺𰺿刂 from real Zhuque Fangsong outlines with clear separation (#1003)', async () => {
  const f7Src = createSource(async file => {
    const p = join(f7FangsongDir, file)
    if (!existsSync(p)) return null
    const bytes = readFileSync(p)
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await f7Src.ready()
  for (const seq of ['𰺿', '⿺𰺿口', '⿺𰺿刂']) {
    const out = await compose(f7Src, seq, { fontStyle: 'fangsong', separate: true })
    expect(out.parts.length).toBeGreaterThanOrEqual(3)
    expect(out.parts.every(p => !p.origin.includes('𰺿'))).toBe(true)
    if (seq !== '𰺿') {
      const inner = out.parts.at(-1)
      const frame = out.parts.slice(0, -1)
      const zhuanRight = Math.max(...out.parts.slice(1, -1).map(p => p.box[0] + p.box[2]))
      expect(inner.box[0]).toBeGreaterThanOrEqual(zhuanRight - 40)
      expect(inner.box[2]).toBeGreaterThan(150)
      expect(inner.box[3]).toBeGreaterThan(350)
      const innerMask = pathMask(inner.d, 256)
      const frameMask = pathMask(frame.map(p => p.d).join(''), 256)
      expect(innerMask.some((ink, i) => ink && frameMask[i])).toBe(false)
    }
  }
  const wu = await compose(f7Src, '㐅', { fontStyle: 'fangsong', separate: true })
  expect(wu.parts.map(p => p.origin)).toEqual(['glyph 㐅'])
  expect(wu.parts[0].d).toBe((await compose(f7Src, '乂', { fontStyle: 'fangsong' })).d)
})

describe('Woodblock 𰺿 (#1003)', () => {
  const options = { fontStyle: 'woodblock', separate: true }
  it('fits a smaller face and places the cart inside a nested cell', async () => {
    const src = source(cartDonors)
    await compose(src, '⿺𰺿口', options)
    const c = new Composer(src.store(), { ...options, face: [0, 0, 500, 500] })
    const cart = c.compose('𰺿')
    expect(cart[0].target[2]).toBeLessThan(500)
    expect(cart[0].target[2]).toBeGreaterThan(475)
    const nested = c.node(['⿺', '𰺿', '口'], [100, 120, 375, 450])
    expect(nested[0].target[0]).toBeCloseTo(100)
    expect(nested[0].target[2]).toBeCloseTo(375)
    expect(nested[1].target[3]).toBeCloseTo(450)
  })

  it('rejects excluded, foreign or mismatched cuts', async () => {
    for (const [donor, exclude] of [[cartDonors.連.G, ['牟']], [{ ...cartDonors.連.G, v: 0 }, []], [cartDonors.牟.G, []]]) {
      const src = source({ ...cartDonors, 連: { G: donor }, 𰺿: { G: { ...cartDonors.連.G, v: 0 } } })
      await expect(compose(src, '𰺿', { ...options, exclude })).rejects.toThrow('Missing native Woodblock cuts')
    }
  })

  for (const sequence of ['𰺿', '⿺𰺿口', '⿺𰺿刂']) {
    it(`keeps the four counters together and the foot clear in ${sequence}`, async () => {
      const src = source(cartDonors)
      const preview = await sketch(src, sequence, options)
      const { d, parts } = await compose(src, sequence, options)
      expect((await compose(source(cartDonors), sequence, { fontStyle: 'woodblock' })).d).toBe(d)
      const [walk, top, base, side] = parts
      expect(parts.map(p => p.leaf)).toEqual(sequence === '𰺿' ? [0, 0, 0] : [0, 0, 0, 1])
      expect(preview.length).toBe(side ? 2 : 1)
      const counters = pathRings(top.d)
      expect(counters).toHaveLength(5)
      // Both upper counters have a short bevel and a level roof.
      for (const ring of [counters[1], counters[3]]) {
        const xs = [], ys = []
        for (let i = 0; i < ring.length; i += 2) { xs.push(ring[i]); ys.push(ring[i + 1]) }
        const roof = xs.filter((_, i) => ys[i] === Math.max(...ys))
        const span = (values) => Math.max(...values) - Math.min(...values)
        expect(span(roof) / span(xs)).toBeCloseTo(0.89, 1)
      }
      const overlap = (a, b) => {
        const mask = pathMask(a, 512)
        return pathMask(b, 512).some((ink, i) => ink && mask[i])
      }
      expect(overlap(top.d, base.d)).toBe(true)
      expect(overlap(walk.d, top.d + base.d)).toBe(false)
      if (side) {
        expect(side.box).toEqual(preview[1].box)
        expect(side.box[0] - Math.max(right(top), right(base))).toBeGreaterThan(30)
        expect(overlap(walk.d, side.d)).toBe(false)
      }
    })
  }
})
