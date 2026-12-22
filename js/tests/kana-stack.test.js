import { describe, expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const STYLES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

function kanaSource(extra = {}) {
  // Four-bar 囗 enclosure frame with a clear central cavity [180, 40, 820, 720].
  const wei = character('囗', [
    [100, -40, 180, 800],
    [820, -40, 900, 800],
    [100, 720, 900, 800],
    [100, -40, 900, 40],
  ])
  // Katakana エ (wide 3-bar shape, aspect ~1.56) and ン (near-square diagonal shape, aspect ~1.16).
  const e = character('エ', [
    [100, 520, 900, 600],
    [450, 120, 550, 560],
    [90, 80, 910, 160],
  ])
  const n = character('ン', [
    [180, 480, 380, 620],
    [200, 80, 820, 380],
  ])
  const a = character('ア', [
    [120, 520, 880, 620],
    [380, 100, 520, 520],
  ])
  const i = character('イ', [
    [220, 400, 780, 660],
    [460, 80, 580, 460],
  ])
  const glyphs = { ...records, 囗: wei, エ: e, ン: n, ア: a, イ: i, ...extra }
  const data = { ...files, ...shards('g', Object.entries(glyphs)) }
  return createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
}

describe('stacked kana layout (kanaBlock) and ⿴囗⿱エン spacing', () => {
  for (const fontStyle of STYLES) {
    it(`spaces ⿴囗⿱エン cleanly in normal and separated rendering (${fontStyle})`, async () => {
      const source = kanaSource()
      // Cold sketch before any compose() must match separated part boxes.
      const coldLeaves = await sketch(source, '⿴囗⿱エン', { fontStyle })
      const whole = await compose(source, '⿴囗⿱エン', { fontStyle })
      const separate = await compose(source, '⿴囗⿱エン', { fontStyle, separate: true })
      const warmLeaves = await sketch(source, '⿴囗⿱エン', { fontStyle })

      expect(separate.d).toBe(whole.d)
      expect(separate.parts).toHaveLength(3)
      expect(coldLeaves).toHaveLength(3)
      expect(warmLeaves).toEqual(coldLeaves)
      expect(separate.parts.map(p => p.origin)).toEqual(['glyph 囗', 'glyph エ', 'glyph ン'])
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 4; k++) {
          expect(Math.abs(coldLeaves[i].box[k] - separate.parts[i].box[k])).toBeLessThan(35)
        }
      }
      expect(coldLeaves[2].box[1] - (coldLeaves[1].box[1] + coldLeaves[1].box[3])).toBeGreaterThan(40)

      const [wei, top, bot] = separate.parts.map(p => p.box)
      // SVG box is [x, y, w, h] with y growing downward.
      const topBottom = top[1] + top[3]
      const botTop = bot[1]
      const gap = botTop - topBottom

      // Crisp positive vertical separation between エ and ン, never overlapping.
      expect(gap).toBeGreaterThan(40)
      // Equal vertical band heights for エ and ン.
      expect(Math.abs(top[3] - bot[3])).toBeLessThanOrEqual(2)
      // Horizontally centered inside 囗.
      const weiCx = wei[0] + wei[2] / 2
      expect(Math.abs((top[0] + top[2] / 2) - weiCx)).toBeLessThan(15)
      expect(Math.abs((bot[0] + bot[2] / 2) - weiCx)).toBeLessThan(15)
      // Strictly contained within 囗 outer bounds.
      expect(top[0]).toBeGreaterThan(wei[0])
      expect(top[0] + top[2]).toBeLessThan(wei[0] + wei[2])
      expect(top[1]).toBeGreaterThan(wei[1])
      expect(bot[1] + bot[3]).toBeLessThan(wei[1] + wei[3])
    })
  }

  it('spaces standalone ⿱エン and ternary ⿳アエイ stacks with positive vertical gaps', async () => {
    const source = kanaSource()
    const coldPair = await sketch(source, '⿱エン', { fontStyle: 'regular' })
    const pair = await compose(source, '⿱エン', { fontStyle: 'regular', separate: true })
    expect(pair.parts).toHaveLength(2)
    expect(coldPair).toHaveLength(2)
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 4; k++) {
        expect(Math.abs(coldPair[i].box[k] - pair.parts[i].box[k])).toBeLessThan(2)
      }
    }
    const [eBox, nBox] = pair.parts.map(p => p.box)
    expect(nBox[1] - (eBox[1] + eBox[3])).toBeGreaterThan(60)

    const triple = await compose(source, '⿳アエイ', { fontStyle: 'regular', separate: true })
    expect(triple.parts).toHaveLength(3)
    const [aBox, mBox, iBox] = triple.parts.map(p => p.box)
    expect(mBox[1] - (aBox[1] + aBox[3])).toBeGreaterThan(20)
    expect(iBox[1] - (mBox[1] + mBox[3])).toBeGreaterThan(20)
  })

  it('tightens tapered/slanted pairs (アイ) closer than flat-edged pairs (エン) without colliding', async () => {
    const source = kanaSource({
      // Tapered bottom-left leg on ア and high top-right peak on イ so ink faces with extra vertical whitespace.
      ア: character('ア', [[120, 560, 880, 640], [340, 100, 440, 560]]),
      イ: character('イ', [[640, 520, 840, 660], [180, 320, 740, 420], [440, 80, 540, 360]]),
    })
    const en = await compose(source, '⿴囗⿱エン', { fontStyle: 'regular', separate: true })
    const ai = await compose(source, '⿴囗⿱アイ', { fontStyle: 'regular', separate: true })
    const enGap = en.parts[2].box[1] - (en.parts[1].box[1] + en.parts[1].box[3])
    const aiGap = ai.parts[2].box[1] - (ai.parts[1].box[1] + ai.parts[1].box[3])
    expect(aiGap).toBeLessThan(enGap)
    expect(enGap).toBeGreaterThan(40)
  })
})
