import { expect, it } from 'bun:test'
import { riverWellParts } from '../src/river-well.js'
import { derived, EM_BOX, fill, groupRings, mapped, partOf, placed, pointsBox, union } from '../src/geometry.js'
// Native records retrieved 2026-12-14 from the pinned exports in examples/font-mixer/exports.json.
// Noto Sans/Serif CJK, Zhuque Fangsong, Kureedo: SIL OFL 1.1;
// TW-Kai: OGDL 1.0; Nom Na Tong: MIT. See docs/licensing.md.
import donors from './fixtures/river-well.json' with { type: 'json' }

const children = ['川', '井']
const face = fontStyle => ({ fontStyle, excluded: () => false, ink: () => 1,
  glyphRecord: ch => donors[fontStyle][ch]?.G })
const mask = p => fill(groupRings([p], 32), 256, EM_BOX)
const split = p => p.part.contours.map(c => ({ ...p, part: derived(p.part, [c]) }))
const inkBox = parts => union(groupRings(parts, 64).map(pointsBox))

for (const fontStyle of Object.keys(donors)) {
  it(`interleaves five uprights with two crossing bars in ${fontStyle}`, () => {
    const parts = riverWellParts(face(fontStyle), children, EM_BOX)
    expect(parts).toHaveLength(2)
    const river = split(parts[0]), well = split(parts[1])
    expect(river).toHaveLength(3)
    expect(well).toHaveLength(4)
    const posts = [river[0], well[0], river[1], well[1], river[2]]
    const boxes = posts.map(p => inkBox([p]))
    for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThan(boxes[i - 1][2])
    for (const bar of well.slice(2)) {
      const ink = mask(bar)
      for (const post of posts) expect(mask(post).some((v, i) => v && ink[i])).toBe(true)
    }
    for (const p of parts) for (const c of p.part.contours) {
      expect(c.heavy.length).toBe(c.light.length)
      expect([...c.heavy].every(Number.isFinite)).toBe(true)
    }
  })

  it(`retains the combined ink extent and scales into nested regions in ${fontStyle}`, () => {
    const composer = face(fontStyle)
    const original = children.map(ch => {
      const p = partOf(donors[fontStyle][ch].G)
      return placed(p, p.box, p.box, 1, '')
    })
    const actual = inkBox(riverWellParts(composer, children, EM_BOX))
    const expected = inkBox(original)
    actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThan(1))
    const region = [120, 180, 580, 720]
    const nested = inkBox(riverWellParts(composer, children, region))
    mapped(actual, EM_BOX, region).forEach((v, i) => expect(nested[i]).toBeCloseTo(v, 5))
  })

  it(`falls back for unavailable or changed outlines in ${fontStyle}`, () => {
    const composer = face(fontStyle)
    for (const ch of ['⿻川井', ...children]) {
      expect(riverWellParts({ ...composer, excluded: k => k === ch }, children, EM_BOX)).toBeNull()
    }
    for (const ch of children) {
      expect(riverWellParts({ ...composer, glyphRecord: k => k === ch ? null : composer.glyphRecord(k) }, children, EM_BOX)).toBeNull()
    }
    const changed = { ...donors[fontStyle]['井'].G, p: [] }
    expect(riverWellParts({ ...composer, glyphRecord: ch => ch === '井' ? changed : composer.glyphRecord(ch) }, children, EM_BOX)).toBeNull()
    for (const other of [['川', '川'], ['井', '川'], ['川', ['⿰', '井', '井']]]) {
      expect(riverWellParts(composer, other, EM_BOX)).toBeNull()
    }
  })
}
