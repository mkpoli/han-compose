import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { partOf } from '../src/geometry.js'
import { character } from './fixtures/small-export.js'
// Noto Serif CJK JP, SIL OFL 1.1; see docs/licensing.md.
// https://composer.glyphatlas.org/bdfd736a5724-serif-compose-layout-v4-serif-f7+siblings/
import records from './fixtures/serif-ren-frame.json' with { type: 'json' }

const face = [0, -120, 1000, 880]
const own = partOf(records.人)
const low = partOf(records.龰)
const tall = partOf(character('', [
  [50, -80, 300, 800], [200, -60, 940, 80],
  [500, 180, 600, 800], [500, 600, 840, 700],
]).G)
const composer = {
  face, ink: () => 1,
  glyph: ch => ch === '龰' ? low : tall,
}
const cut = (hosts, region = face, atRoot = true, glyph = own) =>
  Composer.prototype.cutSweptFrame.call(composer, glyph, hosts.map(h => ({ h })), region, atRoot)

it('passes over the half-height Serif 人 cut from 龰', () => {
  expect(cut(['龰'])).toBeNull()
})

it('continues to a full-height host after passing over a short cut', () => {
  const found = cut(['龰', '\uE000'])
  expect(found.parts[0].origin).toBe('host \uE000')
  expect(found.parts[0].part.box).toEqual([50, -80, 940, 800])
})

it('keeps a full-height host inside a smaller nested cell', () => {
  const found = cut(['\uE000'], [0, 0, 500, 500], false)
  found.parts[0].target.forEach((value, i) => expect(value).toBeCloseTo([0, 0, 500, 500][i]))
})

it('measures a naturally short outer against its own glyph', () => {
  const short = partOf(character('', [[50, -80, 300, 380], [200, -60, 940, 80]]).G)
  expect(cut(['龰'], face, true, short)).not.toBeNull()
})
