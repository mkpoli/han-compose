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
  ['woodblock', path.join(exportsDir, 'woodblock-7719093')],
  ['fangsong', path.join(exportsDir, 'fangsong-b53713c')],
  ['pen-writing', path.join(exportsDir, 'kaisho-b53713c')],
  ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular')],
]

const localSource = dir => createSource(async name => {
  const file = path.join(dir, name)
  if (!fs.existsSync(file)) return null
  const buf = fs.readFileSync(file)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
})

describe('⿻丄𬺣 piercing overlay (#728)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws ⿱艹⿻丄𬺣 with 丄 piercing below 𬺣 to form 土 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const drawing = await compose(src, '⿱艹⿻丄𬺣', { fontStyle })
      expect(drawing.d.length).toBeGreaterThan(0)
      const leaves = await sketch(src, '⿱艹⿻丄𬺣', { fontStyle })
      expect(leaves).toHaveLength(3)
      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿱艹⿻丄𬺣')
      const shang = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 0)
      const dan = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 1)
      expect(shang.length).toBeGreaterThan(0)
      expect(dan.length).toBeGreaterThan(0)
      const sBox = union(groupRings(shang).map(pointsBox))
      const dBox = union(groupRings(dan).map(pointsBox))
      const sH = sBox[3] - sBox[1]
      // 丄's bottom bar must sit clearly below 𬺣's horizontal bar (forming 土, not ⿱丄一 or merged bars),
      // and 丄's vertical stem must protrude slightly above 𬺣's 口.
      expect(dBox[1] - sBox[1]).toBeGreaterThan(0.12 * sH)
      expect(sBox[3] - dBox[3]).toBeGreaterThan(0.05 * sH)
      expect(sBox[2] - sBox[0]).toBeGreaterThan(dBox[2] - dBox[0])
      if (dan.length === 2) {
        const mouth = union(groupRings([dan[0]]).map(pointsBox))
        const bar = union(groupRings([dan[1]]).map(pointsBox))
        expect((mouth[2] - mouth[0]) / (bar[2] - bar[0])).toBeGreaterThan(0.75)
      }
    })
  }
})
