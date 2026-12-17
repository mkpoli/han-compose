import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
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

describe('⿴行个 and ⿲彳个亍 wide-roof layout (#616)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws wide-roof 个 inside 銜 frame for ⿴行个 and ⿲彳个亍 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const drawing = await compose(src, '⿴行个', { fontStyle, separate: true })
      const leaves = await sketch(src, '⿴行个', { fontStyle })
      expect(groupParts(drawing.parts, leaves)).toHaveLength(2)
      expect(drawing.parts.some(p => p.origin === 'host 銜')).toBe(true)

      const rowDrawing = await compose(src, '⿲彳个亍', { fontStyle, separate: true })
      const rowLeaves = await sketch(src, '⿲彳个亍', { fontStyle })
      expect(groupParts(rowDrawing.parts, rowLeaves)).toHaveLength(3)
      expect(rowDrawing.parts.some(p => p.origin === 'host 銜')).toBe(true)

      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿴行个')
      const mid = parts.filter(p => p.branch[0] === 1)
      expect(mid).toHaveLength(2)
      expect(c.collide([mid[0]], [mid[1]], c.face, 256)).toBe(0)

      const whole = union(groupRings(parts).map(pointsBox))
      const roof = union(groupRings([mid[0]]).map(pointsBox))
      const W = whole[2] - whole[0], H = whole[3] - whole[1]
      // Roof uses 銜's own native 𠆢 across all faces (>= 34% width, <= 52% height).
      expect(mid[0].origin).toBe('host 銜')
      expect((roof[2] - roof[0]) / W).toBeGreaterThan(0.34)
      expect((roof[3] - roof[1]) / H).toBeLessThan(0.52)

      // Standalone 个 stays on its native monolithic glyph.
      const standalone = c.compose('个')
      expect(standalone).toHaveLength(1)
      expect(standalone[0].origin).toBe('glyph 个')
    })
  }
})
