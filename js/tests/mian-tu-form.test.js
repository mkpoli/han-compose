import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupRings, pointsBox, union } from '../src/geometry.js'

const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const localFaces = [
  ['sans', path.join(exportsDir, 'sans-6290a89')],
  ['serif', path.join(exportsDir, 'serif-6290a89')],
  ['woodblock', path.join(exportsDir, 'woodblock-bb67056')],
  ['fangsong', path.join(exportsDir, 'fangsong-bb67056')],
  ['pen-writing', path.join(exportsDir, 'pen-writing-bb67056')],
  ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular-bb67056')],
]

const localSource = dir => createSource(async name => {
  const file = path.join(dir, name)
  if (!fs.existsSync(file)) return null
  const buf = fs.readFileSync(file)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
})

describe('𭀠 / 𭀣 / ⿻⿸𫡏乚口 native 免/兔 top-replacement (#841)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws 𭀣, 𭀠, ⿻⿸𫡏乚口, and ⿰亻𭀠 cleanly in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const seq of ['𭀣', '𭀠', '⿻⿸𫡏乚口', '⿰亻𭀠', '⿰亻⿻⿸𫡏乚口']) {
        const drawing = await compose(src, seq, { fontStyle })
        expect(drawing.d.length).toBeGreaterThan(0)
      }
      const leaves = await sketch(src, '⿰亻⿻⿸𫡏乚口', { fontStyle })
      expect(leaves.length).toBeGreaterThan(0)
      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿻⿸𫡏乚口')
      const body = parts.find(p => p.origin === 'body from 免')
      expect(body).toBeDefined()
      const head = parts.filter(p => p !== body)
      expect(head.length).toBeGreaterThan(0)
      const bodyBox = union(groupRings([body]).map(pointsBox))
      const headBox = union(groupRings(head).map(pointsBox))
      // 𠂉 head sits above the stripped 免 body and spans a comparable horizontal extent.
      expect(headBox[3]).toBeGreaterThan(bodyBox[3] + 100)
      expect(headBox[1]).toBeGreaterThan(bodyBox[1] + 0.5 * (bodyBox[3] - bodyBox[1]))
      expect(headBox[2] - headBox[0]).toBeGreaterThan(0.55 * (bodyBox[2] - bodyBox[0]))
      // Weight compensation is baked into the stripped body when compressed in a compound slot.
      const narrowParts = c.compose('⿰亻⿻⿸𫡏乚口')
      const narrowBody = narrowParts.find(p => p.origin === 'body from 免')
      expect(narrowBody).toBeDefined()
      if (c.weighted) {
        expect(narrowBody.part.box).not.toEqual(body.part.box)
      }
    })
  }
})
