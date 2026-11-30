import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { cutContours, partOf, pathMask, pathRings, pointsBox, union } from '../src/geometry.js'
import { goldParts } from '../src/rcc-gold.js'
import { hexOf } from '../src/sha256.js'
import { files, shards } from './fixtures/small-export.js'
// Noto Sans/Serif CJK JP 2.004 and Zhuque Fangsong (SIL OFL 1.1); Nôm Na Tống 5.20 (MIT).
import records from './fixtures/rcc-gold.json' with { type: 'json' }

const ids = '⿰金⿳冖丷⿸⿻[1:]丿口乚'
const touches = (a, b) => a.some((ink, i) => ink && b[i])
const brushMainHashes = {
  fangsong: '6081cb91d0b59b9b1a0b3ea7b2e23aed0c38d94f4face13bf2fe64a5dc70e329',
  regular: '5175192a691cd875b9014ee114fbf032251ea01086f215ebcd0033b65408e334',
  'pen-writing': '76b87dd4c650f38deb0ca833739a39598c071f4639116f3e74d1c4855ecb85cf',
}

for (const [fontStyle, glyphs] of Object.entries(records)) {
  it(`places the native right-column roof above the crossed box in ${fontStyle}`, async () => {
    const data = { ...files, ...shards('g', Object.entries(glyphs)) }
    const source = createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
    const cold = await sketch(source, ids, { fontStyle })
    for (const separate of [false, true]) {
      const { parts } = await compose(source, ids, { fontStyle, separate })
      expect(parts.map(p => p.origin)).toEqual([...'金冖丷丿口乚'].map(ch => 'R+07DF ' + ch))
      if (separate) expect(parts.map(p => p.leaf)).toEqual([0, 1, 2, 3, 4, 5])
      const [gold, crown, dots, slash, mouth, hook] = parts.map(p => pathMask(p.d, 384))
      const dabs = parts[2].d.match(/M[^M]+/g).map(d => pathMask(d, 384))
      expect(dabs).toHaveLength(2)
      expect(touches(dabs[0], dabs[1])).toBe(false)
      expect(touches(dabs[0], mouth)).toBe(false)
      expect(touches(dabs[1], slash)).toBe(true)
      expect(touches(dots, gold)).toBe(false)
      expect(parts[2].box[0]).toBeGreaterThan(parts[1].box[0])
      expect(parts[2].box[0] + parts[2].box[2]).toBeLessThan(parts[1].box[0] + parts[1].box[2])
      if (fontStyle === 'sans' || fontStyle === 'serif' || fontStyle === 'woodblock') {
        const drawn = pathRings(parts[2].d, 24).map(pointsBox)
        const crownBox = union(pathRings(parts[1].d, 24).map(pointsBox))
        // Both dabs nest deeply inside 冖’s vertical span (pathRings uses font y up).
        const pctIn = b => Math.max(0, Math.min(b[3], crownBox[3]) - Math.max(b[1], crownBox[1])) / (b[3] - b[1])
        expect(pctIn(drawn[0])).toBeGreaterThan(fontStyle === 'woodblock' ? .5 : .55)
        expect(pctIn(drawn[1])).toBeGreaterThan(.42)
        expect(drawn[1][3]).toBeGreaterThan(drawn[0][3]) // Right dab rises higher than left dab (font y up).
        expect(drawn[1][0] - drawn[0][2]).toBeGreaterThan(fontStyle === 'woodblock' ? 3 : 10)
        // Compact 金 leaves horizontal room for a wide right-column 冖 overhanging 口 on both sides.
        expect(parts[0].box[0] + parts[0].box[2]).toBeLessThan(445)
        expect(parts[1].box[2]).toBeGreaterThan(530)
        expect(parts[4].box[0] - parts[1].box[0]).toBeGreaterThan(35)
        expect(parts[1].box[0] + parts[1].box[2] - (parts[4].box[0] + parts[4].box[2])).toBeGreaterThan(20)
        expect(touches(gold, crown)).toBe(false)
        if (fontStyle === 'sans') {
          expect(crownBox[3]).toBeLessThan(810)
          expect(crownBox[1]).toBeLessThan(drawn[0][3] - 80)
        } else if (fontStyle === 'serif') {
          const [l, b, r, t] = cutContours(partOf(glyphs['䤟'].G), [8, 9, 10]).box
          const [, , w, h] = parts[1].box
          expect(Math.abs(h / w - (t - b) / (r - l))).toBeLessThan(.035)
        } else {
          expect(crownBox[1]).toBeLessThan(drawn[0][3] - 80)
        }
      } else {
        const crest = parts[1].box[1], shoulder = parts[3].box[1]
        const dabTop = dabs.map(mask => Math.floor(mask.findIndex(Boolean) / 384) * 1000 / 384)
        expect(dabTop[1]).toBeLessThan(crest + (shoulder - crest) * .42)
        expect(dabTop[1]).toBeLessThan(dabTop[0])
        const donor = fontStyle === 'fangsong' ? '暝' : '䤟'
        const indices = fontStyle === 'fangsong' ? [7] : [0]
        const [l, b, r, t] = cutContours(partOf(glyphs[donor].G), indices).box
        const [, , w, h] = parts[1].box
        expect(Math.abs(h / w - (t - b) / (r - l))).toBeLessThan(.035)
      }
      expect(touches(crown, mouth)).toBe(false)
      expect(touches(crown, dots)).toBe(false)
      expect(touches(dots, slash)).toBe(true)
      expect(touches(slash, mouth)).toBe(true)
      expect(touches(hook, mouth)).toBe(true)
      expect(touches(gold, mouth)).toBe(false)
      const box = parts[4].box
      const y = Math.floor((box[1] + box[3] / 2) * 384 / 1000)
      let runs = 0, inside = false
      for (let x = 0; x < 384; x++) {
        const i = y * 384 + x, ink = Boolean(mouth[i] || slash[i])
        if (ink && !inside) runs++
        inside = ink
      }
      expect(runs).toBe(3) // Left wall, diagonal and right wall, with space between them.
    }
    const alt = '⿰金⿳冖丷⿻[1:]⿸丿乚口'
    const a = await compose(source, ids, { fontStyle, separate: true })
    const b = await compose(source, alt, { fontStyle, separate: true })
    expect(b.d).toEqual(a.d)
    expect(b.parts.map(p => p.leaf)).toEqual([0, 1, 2, 3, 5, 4])
    expect((await sketch(source, alt, { fontStyle })).map(p => p.box))
      .toEqual([0, 1, 2, 3, 5, 4].map(i => cold[i].box))
    if (fontStyle in brushMainHashes) {
      expect(hexOf(a.d)).toBe(brushMainHashes[fontStyle])
    }
    if (fontStyle === 'sans') {
      for (const excluded of [ids, '䥂', '鋔', '冞', '⿳冖丷⿸⿻[1:]丿口乚', '⿸⿻[1:]丿口乚', '⿻[1:]丿口']) {
        expect((await compose(source, ids, { fontStyle, exclude: [excluded] })).origins).not.toContain('R+07DF 金')
      }
    }
    if (fontStyle === 'serif') {
      for (const excluded of [ids, '䥉', '䤟', '鮮']) {
        const composer = new Composer(source.store(), { fontStyle, exclude: new Set([excluded]) })
        expect(goldParts(composer, ids, composer.C.face)).toBeNull()
      }
    }
    if (fontStyle === 'woodblock') {
      for (const excluded of [ids, '鋔', '瞑', '説']) {
        const composer = new Composer(source.store(), { fontStyle, exclude: new Set([excluded]) })
        expect(goldParts(composer, ids, composer.C.face)).toBeNull()
      }
    }
    if (fontStyle === 'fangsong') {
      expect((await compose(source, ids, { fontStyle, exclude: ['壶'] })).origins).not.toContain('R+07DF 金')
    }
    expect(cold).toHaveLength(6)
    expect(await sketch(source, ids, { fontStyle })).toEqual(cold)
  })
}
