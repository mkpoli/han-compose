import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Composer } from '../src/compose.js'
import { alphabeticLines, alphabeticRun, fitMetricFrame, hasAlphabeticBlock, isMetricLetter, lettersOnly } from '../src/alphabetic-row.js'
import { sketch } from '../src/loader.js'
import { regularLatinSource } from '../src/regular-latin.js'
import constants from '../src/constants.json' with { type: 'json' }
import { drawnBox, fill, groupRings, partOf } from '../src/geometry.js'

const regularLatin = JSON.parse(
  gunzipSync(readFileSync(new URL('../data/sources/regular-latin/outlines.json.gz', import.meta.url))),
).records

/** Build a minimal synthetic store backed by real bundled Yuji Syuku outlines plus an optional CJK frame. */
function makeStore(extra = {}) {
  const records = { ...regularLatin, ...extra }
  return {
    manifest: {
      constants,
      style: 'regular',
      face: constants.face,
      stem: constants.stem,
      rooms: {},
    },
    missing: new Set(),
    layout: null,
    rec: key => records[key] ?? null,
    hosts: () => [],
    places: () => [],
    identity: () => null,
    kin: () => null,
  }
}

describe('alphabetic-row metric helpers', () => {
  it('recognizes baseline-metric scripts and rejects CJK, punctuation, symbols, and empty slots', () => {
    for (const ch of ['X', 'e', '0', '9', '０', '９', 'é', 'Ａ', 'ａ', 'Δ', 'α', 'А', 'б']) {
      expect(isMetricLetter(ch)).toBe(true)
    }
    for (const ch of ['气', '木', 'あ', '한', 'ㄅ', '҂', '-', '.', '⬚', '⿰', 'Xe', '']) {
      expect(isMetricLetter(ch)).toBe(false)
    }
  })

  it('carries punctuation in a run that holds a letter or digit', () => {
    expect(alphabeticRun(['⿲', '0', '.', '9'])).toEqual(['0', '.', '9'])
    expect(alphabeticRun(['⿰', 'A', '!'])).toEqual(['A', '!'])
    expect(alphabeticRun(['⿰', '.', '.'])).toBeNull()
    expect(alphabeticRun(['⿰', '木', '.'])).toBeNull()
  })

  it('never raises a part into the letters above it', () => {
    const cut = () => ({ origin: 'learned 鯊', gap: -60, source: [0, 0, 900, 600], target: [50, 0, 950, 500],
      part: { contours: [{ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false]],
        light: Float64Array.from([0, 0, 900, 0, 450, 600]), heavy: Float64Array.from([0, 0, 900, 0, 450, 600]) }], box: [0, 0, 900, 600] }, weight: [0, 0] })
    const above = (/** @type {string} */ char) => [{ ...cut(), origin: `glyph ${char}`, target: [300, 520, 700, 900] }]
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    expect(lettersOnly(above('9'))).toBe(true)
    expect(lettersOnly(above('木'))).toBe(false)
    const letters = cut(), han = cut()
    expect(composer.closed([letters], above('9'))).toBe(false)
    expect(letters.target).toEqual([50, 0, 950, 500])
    expect(composer.closed([han], above('木'))).toBe(true)
    expect(han.target[3]).toBeGreaterThan(520)
  })

  it('detects nested alphabetic blocks for sketch shard loading', () => {
    expect(hasAlphabeticBlock(['⿰', 'X', 'e'])).toBe(true)
    expect(hasAlphabeticBlock(['⿹', '气', ['⿰', 'X', 'e']])).toBe(true)
    expect(hasAlphabeticBlock(['⿰', '木', '口'])).toBe(false)
  })

  it('flattens horizontal alphabetic runs and splits vertical alphabetic stacks into lines', () => {
    expect(alphabeticRun(['⿰', 'X', 'e'])).toEqual(['X', 'e'])
    expect(alphabeticRun(['⿲', 'U', 'u', 'e'])).toEqual(['U', 'u', 'e'])
    expect(alphabeticRun(['⿰', 'A', ['⿰', 'b', 'c']])).toEqual(['A', 'b', 'c'])
    expect(alphabeticRun(['⿰', '气', 'e'])).toBeNull()

    expect(alphabeticLines(['⿱', 'X', 'e'])).toEqual([['X'], ['e']])
    expect(alphabeticLines(['⿱', ['⿰', 'h', 'P'], 'a'])).toEqual([['h', 'P'], ['a']])
    expect(alphabeticLines(['⿹', '气', ['⿰', 'X', 'e']])).toBeNull()

    const noted = Object.assign(['⿰', 'X', 'e'], { note: '1' })
    expect(alphabeticRun(noted)).toBeNull()
    expect(alphabeticLines(noted)).toBeNull()
  })

  it('clamps aspect distortion asymmetrically in fitMetricFrame', () => {
    const narrow = fitMetricFrame([0, 0, 1500, 700], [0, 0, 500, 900])
    const sx = (narrow[2] - narrow[0]) / 1500
    const sy = (narrow[3] - narrow[1]) / 700
    expect(sy / sx).toBeLessThanOrEqual(1.351)

    const wide = fitMetricFrame([0, 0, 400, 1400], [0, 0, 900, 900])
    const wsx = (wide[2] - wide[0]) / 400
    const wsy = (wide[3] - wide[1]) / 1400
    expect(wsx / wsy).toBeLessThanOrEqual(1.051)
  })
})

describe('alphabetic block composition with bundled Kai Latin (Yuji Syuku)', () => {
  it('keeps lowercase e shorter than uppercase X on a shared baseline in ⿰Xe', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const parts = composer.compose('⿰Xe')
    expect(parts.map(p => p.origin)).toEqual(['glyph X', 'glyph e'])

    const [pX, pE] = parts
    const hX = pX.target[3] - pX.target[1]
    const hE = pE.target[3] - pE.target[1]
    const nativeX = partOf(regularLatin.X.G).box
    const nativeE = partOf(regularLatin.e.G).box
    const nativeRatio = (nativeE[3] - nativeE[1]) / (nativeX[3] - nativeX[1])

    expect(hE).toBeLessThan(hX)
    expect(hE / hX).toBeCloseTo(nativeRatio, 2)
    // Shared baseline: e's round bottom overshoot sits slightly below X's baseline, never above cap-height.
    expect(pE.target[1]).toBeLessThanOrEqual(pX.target[1] + 5)
    expect(pE.target[3]).toBeLessThan(pX.target[3])
    // Clear horizontal separation between X and e.
    expect(pE.target[0]).toBeGreaterThan(pX.target[2])
  })

  it('keeps g descender below A baseline and bowl below A cap-height in ⿰Ag', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const [pA, pG] = composer.compose('⿰Ag')
    expect(pG.target[1]).toBeLessThan(pA.target[1] - 50)
    expect(pG.target[3]).toBeLessThan(pA.target[3] - 50)
  })

  it('lays out nested horizontal runs ⿰A⿰bc and ternary ⿲Uue at one shared scale', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const abc = composer.compose('⿰A⿰bc')
    expect(abc.map(p => p.origin)).toEqual(['glyph A', 'glyph b', 'glyph c'])
    const hA = abc[0].target[3] - abc[0].target[1]
    const hC = abc[2].target[3] - abc[2].target[1]
    expect(hC).toBeLessThan(hA)
    expect(abc[1].target[0]).toBeGreaterThan(abc[0].target[2])
    expect(abc[2].target[0]).toBeGreaterThan(abc[1].target[2])

    const uue = composer.compose('⿲Uue')
    expect(uue.map(p => p.origin)).toEqual(['glyph U', 'glyph u', 'glyph e'])
    const hU = uue[0].target[3] - uue[0].target[1]
    const hu = uue[1].target[3] - uue[1].target[1]
    const he = uue[2].target[3] - uue[2].target[1]
    expect(hu).toBeLessThan(hU)
    expect(he).toBeLessThan(hU)
  })

  it('preserves case height ratios in vertical stacks ⿱Xe and stacked rows ⿱⿰hPa', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const [pX, pE] = composer.compose('⿱Xe')
    expect(pE.target[3] - pE.target[1]).toBeLessThan(pX.target[3] - pX.target[1])
    expect(pX.target[1]).toBeGreaterThan(pE.target[3])

    const [pH, pP, pA] = composer.compose('⿱⿰hPa')
    expect(pA.target[3] - pA.target[1]).toBeLessThan(pP.target[3] - pP.target[1])
    expect(pP.target[0]).toBeGreaterThan(pH.target[2])
    expect(Math.min(pH.target[1], pP.target[1])).toBeGreaterThan(pA.target[3])
  })

  it('preserves metric leaf boxes in sketch() when glyph records are loaded', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const leaves = composer.sketch('⿰Xe')
    expect(leaves.length).toBe(2)
    const hX = leaves[0].box[3] - leaves[0].box[1]
    const hE = leaves[1].box[3] - leaves[1].box[1]
    expect(hE).toBeLessThan(hX)
  })

  it('keeps e shorter than X inside an upper-right enclosure ⿹气⿰Xe', () => {
    const composer = new Composer(makeStore({ '气': { G: regularLatin.T.G, ink: 3000 } }), { fontStyle: 'regular' })
    const parts = composer.compose('⿹气⿰Xe')
    expect(parts.map(p => p.origin)).toEqual(['glyph 气', 'glyph X', 'glyph e'])
    const [, pX, pE] = parts
    const hX = pX.target[3] - pX.target[1]
    const hE = pE.target[3] - pE.target[1]
    expect(hE).toBeLessThan(hX)
    expect(pE.target[3]).toBeLessThan(pX.target[3])
    expect(pE.target[0]).toBeGreaterThan(pX.target[2])
  })

  it('keeps narrow repeated stems separated after stroke balancing in ⿲WW⿰ll', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const parts = composer.compose('⿲WW⿰ll')
    expect(parts.map(p => p.origin)).toEqual(['glyph W', 'glyph W', 'glyph l', 'glyph l'])
    const [l1, l2] = parts.slice(-2)
    expect(l2.target[0]).toBeGreaterThan(l1.target[2])
    const [m1, m2] = [l1, l2].map(p => fill(groupRings([p]), 256, constants.face))
    let overlap = 0
    for (let i = 0; i < m1.length; i++) if (m1[i] && m2[i]) overlap++
    expect(overlap).toBe(0)
  })

  it('keeps pure alphabetic blocks out of automatic cell layout even at 8+ leaves', () => {
    const composer = new Composer(makeStore(), { fontStyle: 'regular' })
    const tree = composer.parse('⿰⿰⿰Aa⿰Aa⿰⿰Aa⿰Aa')
    expect(composer.cellsFor(tree)).toBe(false)
    const parts = composer.compose('⿰⿰⿰Aa⿰Aa⿰⿰Aa⿰Aa')
    expect(parts.length).toBe(8)
    expect(parts[1].target[3] - parts[1].target[1]).toBeLessThan(parts[0].target[3] - parts[0].target[1])
  })

  it('aligns woodblock native (+31) and fallback (v=0) glyphs onto one baseline', () => {
    const rectGlyph = (b, v) => {
      const [x0, y0, x1, y1] = b
      const pts = Int16Array.from([x0, y0, x1, y0, x1, y1, x0, y1].map(n => Math.round(n * 4)))
      const light = Buffer.from(pts.buffer).toString('base64')
      const zero = Buffer.from(new Int16Array(8).buffer).toString('base64')
      return { G: { b, p: [['MLLL', light, zero]], v }, ink: 3000 }
    }
    const nativeH = rectGlyph([17, 31, 702, 693], 1)
    const fallbackEta = rectGlyph([97, 0, 643, 714], 0)
    const composer = new Composer(makeStore({ H: nativeH, 'Η': fallbackEta }), { fontStyle: 'woodblock' })
    const [pH, pEta] = composer.compose('⿰HΗ')
    expect(Math.abs(drawnBox(pH)[1] - drawnBox(pEta)[1])).toBeLessThan(1)
  })

  it('loads letter outlines for a cold loader.sketch() of ⿰Xe', async () => {
    const src = regularLatinSource()
    const leaves = await sketch(src, '⿰Xe', { fontStyle: 'regular' })
    expect(leaves.length).toBe(2)
    expect(leaves[1].box[3]).toBeLessThan(leaves[0].box[3])
  })
})
