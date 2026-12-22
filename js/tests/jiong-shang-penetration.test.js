import { describe, expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

function penetrationSource() {
  // 冂 frame: left leg, right leg, and top bar with clear interior cavity [180, 0, 820, 720].
  const jiong = character('冂', [
    [100, -40, 180, 800],
    [820, -40, 900, 800],
    [100, 720, 900, 800],
  ])
  // 丄: central vertical stem rising above a horizontal base bar.
  const shang = character('丄', [
    [460, 120, 540, 820],
    [120, 80, 880, 160],
  ])
  // 乂: crossed strokes in the lower box.
  const yi = character('乂', [
    [160, 80, 840, 760],
  ])
  const glyphs = { ...records, 冂: jiong, 丄: shang, 乂: yi }
  const data = { ...files, ...shards('g', Object.entries(glyphs)) }
  return createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
}

describe('overlapping vertical penetration in ⿵冂⿱丄乂', () => {
  for (const fontStyle of FACES) {
    it(`penetrates 冂 top bar with 丄 and seats 乂 below (${fontStyle})`, async () => {
      const source = penetrationSource()
      const coldLeaves = await sketch(source, '⿵冂⿱丄乂', { fontStyle })
      const whole = await compose(source, '⿵冂⿱丄乂', { fontStyle })
      const separate = await compose(source, '⿵冂⿱丄乂', { fontStyle, separate: true })
      const warmLeaves = await sketch(source, '⿵冂⿱丄乂', { fontStyle })

      expect(separate.d).toBe(whole.d)
      expect(separate.parts).toHaveLength(3)
      expect(coldLeaves).toHaveLength(3)
      expect(warmLeaves).toEqual(coldLeaves)
      expect(separate.parts.map(p => p.origin)).toEqual(['glyph 冂', 'glyph 丄', 'glyph 乂'])

      // SVG coordinates: box = [x, y, w, h] with y growing downward.
      const [jiong, shang, yi] = separate.parts.map(p => p.box)
      // 丄 rises ABOVE 冂's top edge (penetrating upward through 冂's top bar).
      expect(shang[1]).toBeLessThan(jiong[1] - 40)
      // 丄's bottom sits inside 冂's interior cavity.
      const shangBottom = shang[1] + shang[3]
      expect(shangBottom).toBeGreaterThan(jiong[1] + 100)
      expect(shangBottom).toBeLessThan(jiong[1] + jiong[3] - 100)
      // 乂 sits cleanly below 丄 with positive vertical separation and inside 冂's bounds.
      expect(yi[1] - shangBottom).toBeGreaterThan(15)
      expect(yi[0]).toBeGreaterThan(jiong[0])
      expect(yi[0] + yi[2]).toBeLessThan(jiong[0] + jiong[2])
      expect(yi[1] + yi[3]).toBeLessThan(jiong[1] + jiong[3])
    })
  }
})
