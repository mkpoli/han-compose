import { describe, expect, test } from 'bun:test'
import { fill, groupRings, partOf, placed, pointsBox } from '../src/geometry.js'
import { sweptFoot } from '../src/swept-foot.js'
import { Composer, near } from '../src/compose.js'
import { readLayout } from '../src/layout.js'
import { constants, layout } from './fixtures/small-export.js'
// Nôm Na Tống, MIT: the pinned Woodblock export's own glyphs.
// https://composer.glyphatlas.org/bb670569f8ae-woodblock-compose-layout-v4-woodblock-f7/
import records from './fixtures/woodblock-foot.json' with { type: 'json' }

const glyph = partOf(records.足.G)
const outer = placed(glyph, glyph.box, glyph.box.slice(), records.足.ink, 'glyph 足')

describe('Woodblock 足 as a lower-left enclosure', () => {
  test('presses the body left and preserves its counter, foot tip and ink height', () => {
    expect(sweptFoot({ ...outer, origin: 'glyph 土' }, 450, constants)).toBeNull()
    const swept = sweptFoot(outer, 450, constants)
    expect(swept).not.toBeNull()
    if (!swept) return
    expect(swept).toHaveLength(1)
    const result = swept[0]
    const [body, counter] = result.part.contours.map(c => pointsBox(c.light))
    expect(body).toEqual(glyph.box)
    expect(counter[2]).toBeLessThan(450)
    const original = pointsBox(glyph.contours[1].light)
    expect(counter[2] - counter[0]).toBeLessThan(original[2] - original[0])
    const mask = fill(groupRings(swept), 160, body)
    const x = (counter[0] + counter[2]) / 2, y = (counter[1] + counter[3]) / 2
    const col = Math.floor((x - body[0]) / (body[2] - body[0]) * 160)
    const row = Math.floor((body[3] - y) / (body[3] - body[1]) * 160)
    expect(mask[row * 160 + col]).toBe(0)
  })

  for (const inner of ['口', '木', '日', '包']) {
    test(`seats ${inner} beside the narrowed body when no host or kin is available`, () => {
      const bias = Buffer.from(new Float32Array([0, 0, 1, 1, 0.45, 0.15, 1, 1]).buffer).toString('base64')
      const composer = new Composer({
        manifest: { constants, spelled: [] },
        layout: readLayout({ ...layout, seeds: [[layout.seeds[0][0], bias]] }),
        rec: key => records[key] ?? null, hosts: () => [], places: () => [], kin: () => null,
      }, { fontStyle: 'woodblock' })
      const [frame, held] = composer.shares('⿺', ['足', inner], composer.face)
      expect(frame.origin).toBe('swept glyph 足')
      const width = frame.target[2] - frame.target[0], height = frame.target[3] - frame.target[1]
      expect(held.target[2] - held.target[0]).toBeGreaterThan(width * 0.45)
      expect(held.target[3] - held.target[1]).toBeGreaterThan(height * 0.7)
      expect(held.target[0]).toBeGreaterThan(frame.target[0] + width * 0.4)
      expect(near([frame], [held], composer.face, 0, 256)).toBe(false)
    })
  }
})
