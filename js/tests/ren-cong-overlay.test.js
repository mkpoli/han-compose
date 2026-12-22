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

describe('⿻人⿱从丛 piercing overlay (#815)', () => {
  it('computes symmetric target boxes for ⿻人⿱从丛 and ignores unrelated overlays', () => {
    const c = Object.create(Composer.prototype)
    const region = [100, 0, 900, 700]
    const fwd = c.renCongPierceBoxes(['人', ['⿱', '从', '丛']], region)
    const rev = c.renCongPierceBoxes([['⿱', '从', '丛'], '人'], region)
    expect(fwd).not.toBeNull()
    expect(rev).not.toBeNull()
    expect(fwd[0]).toEqual(region)
    expect(rev[1]).toEqual(region)
    expect(fwd[1]).toEqual(rev[0])
    expect(fwd[1][1]).toBeGreaterThan(region[1] + 0.25 * (region[3] - region[1]))
    expect(c.renCongPierceBoxes(['大', ['⿱', '从', '丛']], region)).toBeNull()
    expect(c.renCongPierceBoxes(['人', ['⿱', '从', '从']], region)).toBeNull()
  })

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws ⿱亠⿻人⿱从丛 and ⿰亻⿱亠⿻人⿱从丛 cleanly in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const seq of ['⿱亠⿻人⿱从丛', '⿻人⿱从丛', '⿻⿱从丛人', '⿰亻⿱亠⿻人⿱从丛']) {
        const drawing = await compose(src, seq, { fontStyle })
        expect(drawing.d.length).toBeGreaterThan(0)
      }
      const leaves = await sketch(src, '⿱亠⿻人⿱从丛', { fontStyle })
      expect(leaves).toHaveLength(4)
      expect(await sketch(src, '⿰亻⿱亠⿻人⿱从丛', { fontStyle })).toHaveLength(5)

      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿱亠⿻人⿱从丛')
      const ren = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 0)
      const topPair = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 1 && p.branch[2] === 0)
      const botCong = parts.filter(p => p.branch[0] === 1 && p.branch[1] === 1 && p.branch[2] === 1)
      expect(ren.length).toBeGreaterThan(0)
      expect(topPair.length).toBe(2)
      expect(botCong.length).toBe(3)

      const renBox = union(groupRings(ren).map(pointsBox))
      const topBox = union(groupRings(topPair).map(pointsBox))
      const botBox = union(groupRings(botCong).map(pointsBox))
      const h = renBox[3] - renBox[1]
      // Central 人's legs extend below 丛's horizontal bar, and 从 sits above 丛.
      expect(botBox[1] - renBox[1]).toBeGreaterThan(0.18 * h)
      expect(topBox[1]).toBeGreaterThan(botBox[1])
      expect(topBox[3]).toBeGreaterThan(botBox[3])
      // Sketch frame for 人 matches composed ink bounds closely.
      const [, sy, , sh] = leaves[1].box
      expect(Math.abs((880 - sy) - renBox[3])).toBeLessThan(60)
      expect(Math.abs((880 - (sy + sh)) - renBox[1])).toBeLessThan(60)
    })
  }
})
