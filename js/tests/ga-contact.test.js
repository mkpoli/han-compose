import { beforeAll, expect, describe, it } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import {
  descriptionEnd,
  gaModifierAt,
  isGAModifier,
  parseContactModifier,
  parseDescription,
  writeDescription,
} from '../src/tree.js'
import { Composer, hasGA, keyOf, stripGA } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { partOf, pathRings, pointsBox, union } from '../src/geometry.js'
import gu from './fixtures/gu.json' with { type: 'json' }
import { character, files, shards } from './fixtures/small-export.js'

const box = parts => union(parts.flatMap(p => pathRings(p.d, 8)).map(pointsBox))

// Minimal synthetic glyph fixture for 亠, 丷, 冂, 古, 囗, 十, 丨, 二, 一.
const fixtureData = {
  ...files,
  ...shards('g', Object.entries({
    '亠': character('亠', [[460, 620, 540, 820], [100, 540, 900, 620]]),
    '丷': character('丷', [[260, 300, 340, 700], [660, 300, 740, 700]]),
    '冂': character('冂', [[100, 0, 160, 800], [840, 0, 900, 800], [100, 740, 900, 800]]),
    '古': character('古', [[470, 360, 530, 800], [200, 540, 800, 600], [240, 0, 760, 60], [240, 300, 760, 360], [240, 0, 300, 360], [700, 0, 760, 360]]),
    '囗': character('囗', [[100, 0, 160, 800], [840, 0, 900, 800], [100, 740, 900, 800], [100, 0, 900, 60]]),
    '十': character('十', [[470, 100, 530, 700], [150, 370, 850, 430]]),
    '丨': character('丨', [[470, 0, 530, 800]]),
    '二': character('二', [[150, 600, 850, 660], [150, 140, 850, 200]]),
    '一': character('一', [[150, 370, 850, 430]]),
  })),
}
const source = () => createSource(async name => fixtureData[name] === undefined ? null : Uint8Array.from(Buffer.from(fixtureData[name])).buffer)

describe('GA-IDS [@…] parser and AST', () => {
  it('validates and reads contact flags, vectors, and stroke pairs', () => {
    for (const valid of ['c', 'c0', 'ct', 'cb', 'cl', 'cr', 'c:01', 'c:010', 'c:1111', 'c:?1', 'c:0-1', 'ct,c:0-1', 'c:1/0', 'c:1/?', 'c:01/0']) {
      expect(isGAModifier(valid)).toBe(true)
      expect(gaModifierAt([...`[@${valid}]`], 0)).toBe(valid)
    }
    for (const invalid of ['', 'x', 'c2', 'c:2', 'c:-1', 'GTJKV', 'c:/0', 'c:1/', 'c:1//0']) {
      expect(isGAModifier(invalid)).toBe(false)
    }
  })

  it('round-trips through parseDescription / writeDescription without stripping explicit [@c]', () => {
    const seqs = [
      '⿳亠丷⿵[@ct]冂古',
      '⿳亠丷⿵[@c0]冂古',
      '⿴[@c:1111]囗十',
      '⿴[1][@c0]囗十',
      '⿰[@c:01]丨二',
      '⿰[@c:010]丨三',
      '⿰[@c:?1]丨二',
      '⿰[@c:0-1]丨二',
      '⿱[@c]丨一',
      '⿳[@c:1/0]土儿土',
      '⿳[@c:1/?]土儿土',
      '⿲[@c:01/0]丨二丨',
      '⿳[@c]土儿土',
      '⿳[@c0]土儿土',
    ]
    for (const seq of seqs) {
      const tree = parseDescription(seq)
      expect(writeDescription(tree)).toBe(seq)
      expect(descriptionEnd([...seq])).toBe([...seq].length)
    }
  })

  it('composes BaiModifier before GAModifier and keeps bare IDCs unspecified', () => {
    const both = /** @type {any} */ (parseDescription('⿴[1][@c0]囗十'))
    expect(both.op).toBe('⿴')
    expect(both.note).toBe('1')
    expect(both.ga).toBe('c0')

    const bare = /** @type {any} */ (parseDescription('⿵冂古'))
    expect(bare.ga).toBeUndefined()
    expect(bare.note).toBeUndefined()
  })

  it('parses closed-world and stroke-level contact semantics into ContactSpec', () => {
    expect(parseContactModifier('c')?.sides).toEqual({ top: true, bottom: true, left: true, right: true })
    expect(parseContactModifier('c0')?.sides).toEqual({ top: false, bottom: false, left: false, right: false })
    expect(parseContactModifier('ct')?.sides).toEqual({ top: true, bottom: false, left: false, right: false })
    expect(parseContactModifier('cb')?.sides).toEqual({ top: false, bottom: true, left: false, right: false })
    expect(parseContactModifier('cl')?.sides).toEqual({ top: false, bottom: false, left: true, right: false })
    expect(parseContactModifier('cr')?.sides).toEqual({ top: false, bottom: false, left: false, right: true })
    expect(parseContactModifier('c:1111')?.sides).toEqual({ top: true, bottom: true, left: true, right: true })
    expect(parseContactModifier('c:?1')?.vector).toBe('?1')
    expect(parseContactModifier('c:0-1')?.pairs).toEqual([[0, 1]])
    expect(parseContactModifier('c:1/0')?.boundaries).toEqual(['1', '0'])
    expect(parseContactModifier('c:1/?')?.boundaries).toEqual(['1', '?'])
    expect(parseContactModifier('c:01/0')?.boundaries).toEqual(['01', '0'])
  })

  it('preserves [@…] in Composer.parse and keyOf', async () => {
    const src = source()
    await compose(src, '⿵冂古')
    const c = new Composer(src.store())
    const t1 = c.parse('⿳亠丷⿵[@ct]冂古')
    const t2 = c.parse('⿳亠丷⿵[@c0]冂古')
    expect(keyOf(t1)).toBe('⿳亠丷⿵[@ct]冂古')
    expect(keyOf(t2)).toBe('⿳亠丷⿵[@c0]冂古')
    expect(keyOf(t1)).not.toBe('⿳亠丷⿵冂古')
  })
})

describe('GA-IDS contact geometry', () => {
  it('resolves 啇: ⿵[@ct]冂古 touches ceiling while ⿵[@c0]冂古 detaches cleanly', async () => {
    const touch = await compose(source(), '⿳亠丷⿵[@ct]冂古')
    const detach = await compose(source(), '⿳亠丷⿵[@c0]冂古')
    expect(touch.d).not.toBe(detach.d)
    const frameTouch = box([touch.parts[2]])
    const innerTouch = box([touch.parts[3]])
    const frameDetach = box([detach.parts[2]])
    const innerDetach = box([detach.parts[3]])
    // [@ct] pulls 古's top flush into 冂's ceiling bar (within ~40u of outer top, well above detached).
    expect(innerTouch[3]).toBeGreaterThan(innerDetach[3] + 50)
    expect(frameTouch[3] - innerTouch[3]).toBeLessThan(65)
    // [@c0] keeps a clear gap below 冂's top bar.
    expect(frameDetach[3] - innerDetach[3]).toBeGreaterThan(95)
  })

  it('extends ⿴[@c:1111]囗十 flush to all 4 walls and detaches ⿴[@c0]囗十', async () => {
    const allTouch = await compose(source(), '⿴[@c:1111]囗十')
    const allDetach = await compose(source(), '⿴[@c0]囗十')
    const innerTouch = box([allTouch.parts[1]])
    const innerDetach = box([allDetach.parts[1]])
    expect(innerTouch[2] - innerTouch[0]).toBeGreaterThan((innerDetach[2] - innerDetach[0]) + 80)
    expect(innerTouch[3] - innerTouch[1]).toBeGreaterThan((innerDetach[3] - innerDetach[1]) + 80)
  })

  it('applies stroke-level vector ⿰[@c:01]丨二 so only the 2nd stroke reaches 丨', async () => {
    const vec = await compose(source(), '⿰[@c:01]丨二')
    const leftBox = box([vec.parts[0]])
    const rings = pathRings(vec.parts[1].d, 8).map(pointsBox).sort((a, b) => (b[1] + b[3]) - (a[1] + a[3]))
    expect(rings).toHaveLength(2)
    // Top stroke detached from 丨; bottom stroke reaches into 丨.
    expect(rings[0][0]).toBeGreaterThan(leftBox[2] + 30)
    expect(rings[1][0]).toBeLessThanOrEqual(leftBox[2] + 5)
  })

  it('applies stroke-pair syntax ⿰[@c:0-1]丨二 and compound-stroke rows ⿰[@c]⿰丨丨丨 vs ⿰[@c0]⿰丨丨丨', async () => {
    const pair = await compose(source(), '⿰[@c:0-1]丨二')
    const leftBox = box([pair.parts[0]])
    const rings = pathRings(pair.parts[1].d, 8).map(pointsBox).sort((a, b) => (b[1] + b[3]) - (a[1] + a[3]))
    expect(rings[1][0]).toBeLessThanOrEqual(leftBox[2] + 5)

    const cTouch = await compose(source(), '⿰[@c]⿰丨丨丨')
    const cDetach = await compose(source(), '⿰[@c0]⿰丨丨丨')
    expect(cTouch.d).not.toBe(cDetach.d)
  })

  it('preserves GA modifier through normalizeYan', async () => {
    const src = source()
    await compose(src, '⿵冂古')
    const c = new Composer(src.store())
    const tree = c.normalizeYan(c.parse('⿳亠丷⿸[@c0]厂木'))
    expect(keyOf(tree)).toBe('⿳亠丷⿸[@c0]厂木')
  })

  it('includes versioned data/contact-defaults.yaml', () => {
    const yamlPath = path.resolve(import.meta.dir, '../../data/contact-defaults.yaml')
    const text = fs.readFileSync(yamlPath, 'utf8')
    expect(text).toContain('version:')
    expect(text).toContain('never_strip_explicit: true')
    expect(text).toContain('⿳亠丷⿵[@ct]冂古')
    expect(text).toContain('⿳亠丷⿵[@c0]冂古')
  })

  it('preserves bare native glyph when it already satisfies [@ct] or [@c0] and matches bare proportions otherwise', async () => {
    const c = new Composer((await (async () => { const s = source(); await compose(s, '⿵冂古'); return s.store() })()))
    const treeCt = c.parse('⿳亠丷⿵[@ct]冂古')
    expect(hasGA(treeCt)).toBe(true)
    expect(keyOf(stripGA(treeCt))).toBe('⿳亠丷⿵冂古')

    // Synthetic touching 啇: 亠 + 丷 + 冂(y=0..560) with 古 stem reaching up to 冂 ceiling (y=520..560).
    const touchingDi = character('啇', [
      [470, 820, 530, 920], [180, 760, 820, 820],
      [320, 620, 380, 720], [620, 620, 680, 720],
      [140, 0, 200, 560], [800, 0, 860, 560], [140, 500, 860, 560],
      [470, 240, 530, 540], [300, 340, 700, 400], [320, 60, 680, 240],
    ])
    // Synthetic detached 啇: same 冂(y=0..560), but 古 stem stops at y=420 (80u gap below ceiling at y=500).
    const detachedDi = character('啇', [
      [470, 820, 530, 920], [180, 760, 820, 820],
      [320, 620, 380, 720], [620, 620, 680, 720],
      [140, 0, 200, 560], [800, 0, 860, 560], [140, 500, 860, 560],
      [470, 220, 530, 420], [300, 300, 700, 350], [320, 60, 680, 220],
    ])
    const withDi = di => {
      const data = {
        ...fixtureData,
        'identity.json': JSON.stringify({ characters: '啇', sequences: '⿳亠丷⿵冂古', e: { '⿳亠丷⿵冂古': '啇' } }),
        ...shards('g', [['啇', { ...di, s: '⿳亠丷⿵冂古' }], ['⿳亠丷⿵冂古', { e: '啇' }]]),
      }
      return createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
    }

    // Touching native 啇: [@ct] preserves bare glyph 啇 untouched; [@c0] adjusts only inner 古 in place.
    const bareT = await compose(withDi(touchingDi), '啇')
    const ctOnT = await compose(withDi(touchingDi), '⿳亠丷⿵[@ct]冂古')
    const c0OnT = await compose(withDi(touchingDi), '⿳亠丷⿵[@c0]冂古')
    expect(ctOnT.origins).toEqual(['glyph 啇'])
    expect(ctOnT.d).toBe(bareT.d)
    expect(c0OnT.origins).toEqual(['glyph 啇'])
    expect(c0OnT.d).not.toBe(bareT.d)

    // Detached native 啇: [@c0] preserves bare glyph 啇 untouched; [@ct] adjusts only inner 古 in place.
    const bareD = await compose(withDi(detachedDi), '啇')
    const c0OnD = await compose(withDi(detachedDi), '⿳亠丷⿵[@c0]冂古')
    const ctOnD = await compose(withDi(detachedDi), '⿳亠丷⿵[@ct]冂古')
    expect(c0OnD.origins).toEqual(['glyph 啇'])
    expect(c0OnD.d).toBe(bareD.d)
    expect(ctOnD.origins).toEqual(['glyph 啇'])
    expect(ctOnD.d).not.toBe(bareD.d)
  })
})

describe('stem joins inside 冂', () => {
  const outline = (points, heavy = points) => ({
    ops: points.map((_, i) => [i ? 'L' : 'M', 1, false]),
    light: Float64Array.from(points.flat()), heavy: Float64Array.from(heavy.flat()),
  })
  const entry = outline([[460, 0], [460, 800], [580, 780], [540, 740], [540, 0]])
  let c
  beforeAll(async () => {
    const src = source()
    await compose(src, '⿵冂古')
    c = new Composer(src.store(), { fontStyle: 'regular' })
    c.stem0 = [[60, 60], [60, 60]]
    c.drawnGlyph = () => ({ contours: [entry] })
  })

  it('detaches 古 in 啇 without thinning the Sans bars or lowering Serif into the hook', () => {
    const rect = (l, b, r, t) => outline([[l, b], [r, b], [r, t], [l, t]])
    const frame = [rect(150, 0, 210, 560), rect(790, 0, 850, 560), rect(150, 500, 850, 560)]
    const shaft = rect(470, 230, 530, 520), bar = rect(290, 340, 710, 400), mouth = rect(320, 60, 680, 250)
    const glyph = { contours: [...frame, mouth, shaft, bar], box: [150, 0, 850, 900] }
    const fit = (fontStyle, contact = 'c0') => {
      const face = Object.create(c)
      face.stem0 = [[60, 120], [40, 80]]
      face.fontStyle = fontStyle
      return face.adjustNativeGA(glyph, face.parse(`⿳亠丷⿵[@${contact}]冂古`)).contours
    }
    const sans = fit('sans'), serif = fit('serif')
    for (const master of ['light', 'heavy']) {
      expect(sans[3][master]).toEqual(mouth[master])
      expect(pointsBox(sans[4][master])[3]).toBeGreaterThan(455)
      expect(pointsBox(sans[4][master])[3]).toBeLessThan(475)
      const [, bottom, , top] = pointsBox(sans[5][master])
      expect(top - bottom).toBe(60)
      expect(bottom).toBeGreaterThan(250)
      expect(top).toBeLessThan(400)
      expect(bottom - 250).toBeCloseTo(pointsBox(sans[4][master])[3] - top)
      expect(pointsBox(serif[3][master])[1]).toBeCloseTo(master === 'light' ? 81 : 121)
      expect(pointsBox(serif[4][master])[3]).toBeGreaterThan(455)
      expect(pointsBox(serif[4][master])[3]).toBeLessThan(475)
      expect(pointsBox(shaft[master])[3]).toBe(520)
    }
    expect(fit('sans', 'c:0000')).toEqual(sans)
    expect(pointsBox(fit('regular')[3].light)[1]).toBe(60)
    bar.heavy[1] += 1
    expect(c.detachSansGu([shaft, bar, mouth], 55)).toBe(false)
    expect(pointsBox(shaft.light)[3]).toBe(520)
  })

  it('replaces the entire flare up to the sloping crossbar in both masters', () => {
    const bar = [[300, 340], [300, 380], [470, 385], [478, 386], [443, 460], [559, 438],
      [522, 390], [530, 391], [700, 400], [700, 340]]
    const contours = [outline(bar, bar.map(([x, y]) => [x < 500 ? x - 10 : x + 10, y]))]
    expect(c.replaceStemTop(contours, [0], 525, 60, true)).toBe(true)
    expect([...contours[0].light]).toEqual([530, 391, 700, 400, 700, 340, 300, 340, 300, 380, 470, 385, 470, 525, 530, 525])
    expect([...contours[0].heavy.slice(-4)]).toEqual([460, 525, 540, 525])
    expect(c.replaceStemTop([...contours, ...contours], [0, 1], 550, 60, true)).toBe(false)
  })

  it('splices an asymmetric 丨 into the upright with exactly matching walls', () => {
    const contours = [outline([[470, 520], [530, 520], [530, 200], [470, 200]])]
    expect(c.replaceStemTop(contours, [0], 440, 60, false)).toBe(true)
    expect(contours).toHaveLength(1)
    expect([...contours[0].light]).toEqual([530, 200, 470, 200, 470, 356, 470, 440, 560, 425, 530, 395, 530, 356])
  })

  it('closes a merged ceiling at its original corners with no stem stub', () => {
    const merged = outline([[140, 0], [140, 560], [860, 560], [860, 0], [800, 0], [800, 510],
      [530, 504], [556, 470], [530, 390], [700, 390], [700, 330], [530, 330], [530, 120],
      [470, 120], [470, 330], [300, 330], [300, 390], [470, 390], [470, 500], [200, 496], [200, 0]])
    const part = c.adjustNativeGA({ contours: [merged], box: [140, 0, 860, 560] }, c.parse('⿵[@c0]冂古'))
    expect(part.contours).toHaveLength(2)
    expect([...part.contours[0].light]).toEqual([470, 500, 200, 496, 200, 0, 140, 0, 140, 560, 860, 560, 860, 0, 800, 0, 800, 510, 530, 504])
    expect(pointsBox(part.contours[1].light)[3]).toBeLessThan(460)
  })

  it('retains the first quadratic when an arc wraps around', () => {
    const q = outline([[80, 30], [100, 50], [50, 100], [0, 50]])
    q.ops.splice(0, 2, ['Q', 2, false])
    const arc = c.contourArc(q, 2, 1)
    expect(arc.ops[1]).toEqual(['Q', 2, false])
    expect([...arc.light]).toEqual([0, 50, 80, 30, 100, 50, 50, 100])
  })

  it('rejects a folded heavy master or an excluded entry donor', () => {
    const bar = [[300, 340], [300, 380], [470, 380], [470, 460], [530, 460], [530, 380], [700, 380], [700, 340]]
    const contours = [outline(bar, bar.map(([x, y]) => [x, y + 120]))]
    expect(c.replaceStemTop(contours, [0], 490, 60, true)).toBe(false)
    c.exclude.add('丨')
    try {
      expect(c.replaceStemTop(contours, [0], 565, 60, false)).toBe(false)
      expect([...contours[0].light]).toEqual(bar.flat())
    } finally {
      c.exclude.delete('丨')
    }
  })

  it('extends only the native 古 stem, including the separate Serif brush head', () => {
    for (const [face, record] of Object.entries(gu)) {
      if (face === 'sans') continue
      const native = partOf(record).contours, contours = native.slice()
      expect(c.replaceStemTop(contours, contours.map((_, i) => i), 950, 105, true)).toBe(true)
      const modified = contours.filter((outline, i) => outline !== native[i])
      expect(modified).toHaveLength(1)
      const p = modified[0].light
      expect([...p.slice(-4)]).toEqual([p.at(-6), 950, p[0], 950])
      if (face === 'serif') expect([...p]).toEqual([531.25, 334.25, 463.75, 334.25, 463.75, 950, 531.25, 950])
    }
  })

  it('corrects a side collision while preserving a clear bearing on attachment', () => {
    const rect = (l, b, r, t) => outline([[l, b], [r, b], [r, t], [l, t]])
    for (const end of [780, 800]) {
      const contours = [rect(140, 0, 200, 560), rect(800, 0, 860, 560), rect(140, 500, 860, 560),
        rect(470, 120, 530, 450), rect(300, 310, end, 360)]
      const part = c.adjustNativeGA({ contours, box: [140, 0, 860, 560] }, c.parse('⿵[@ct]冂古'))
      expect(pointsBox(part.contours[3].light)[3]).toBeGreaterThan(500)
      if (end === 780) expect(part.contours[4].light).toEqual(contours[4].light)
      else expect(pointsBox(part.contours[4].light)[2]).toBeLessThan(780)
    }
  })
})
