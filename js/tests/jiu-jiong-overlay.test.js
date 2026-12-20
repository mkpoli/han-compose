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

describe('⿻久冂 piercing overlay (#843)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws ⿻久冂 and ⿰⿻久冂豕 with 久 piercing above 冂 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const seq of ['⿻久冂', '⿻冂久', '⿰⿻久冂豕']) {
        const drawing = await compose(src, seq, { fontStyle })
        expect(drawing.d.length).toBeGreaterThan(0)
      }
      const leaves = await sketch(src, '⿰⿻久冂豕', { fontStyle })
      expect(leaves).toHaveLength(3)
      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿰⿻久冂豕')
      const jiu = parts.filter(p => p.branch[0] === 0 && p.branch[1] === 0)
      const jiong = parts.filter(p => p.branch[0] === 0 && p.branch[1] === 1)
      expect(jiu.length).toBeGreaterThan(0)
      expect(jiong.length).toBeGreaterThan(0)
      const jiuBox = union(groupRings(jiu).map(pointsBox))
      const jiongBox = union(groupRings(jiong).map(pointsBox))
      const h = jiongBox[3] - jiongBox[1]
      // 久's first 撇 protrudes above 冂's top bar, while its sides and bottom sit inside 冂.
      expect(jiuBox[3] - jiongBox[3]).toBeGreaterThan(0.06 * h)
      expect(jiuBox[0]).toBeGreaterThan(jiongBox[0])
      expect(jiuBox[2]).toBeLessThan(jiongBox[2])
      expect(jiuBox[1]).toBeGreaterThan(jiongBox[1])
      // Sketch frame [x, y, w, h] (SVG y = 880 - fontY) matches composed ink bounds closely.
      const [, sy, , sh] = leaves[0].box
      expect(Math.abs((880 - sy) - jiuBox[3])).toBeLessThan(40)
      expect(Math.abs((880 - (sy + sh)) - jiuBox[1])).toBeLessThan(40)
    })
  }
})
