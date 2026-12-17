import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { fill, groupRings, pointsBox, union } from '../src/geometry.js'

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

/** Measure left-to-right baseline rise of the bottom horizontal bar of a group (normalized by width). */
function bottomBarSlope(group) {
  const box = union(groupRings(group).map(pointsBox))
  const size = 96, mask = fill(groupRings(group), size, box)
  const lowestAt = colRange => {
    let sum = 0, count = 0
    for (const x of colRange) {
      for (let y = size - 1; y >= 0; y--) {
        if (mask[y * size + x]) { sum += y; count++; break }
      }
    }
    return count ? sum / count : size
  }
  const leftY = lowestAt([8, 12, 16, 20])
  const rightY = lowestAt([size - 21, size - 17, size - 13, size - 9])
  // In fill() coordinates, smaller y is higher on the page; a rising 提 has leftY > rightY.
  return (leftY - rightY) / size
}

describe('bottom 䒑 flat-bar composition (#657)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws a flat bottom bar for ⿱口䒑 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const drawing = await compose(src, '⿱口䒑', { fontStyle })
      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿱口䒑')
      const top = parts.filter(p => p.branch[0] === 0)
      const bot = parts.filter(p => p.branch[0] === 1)
      expect(top.length).toBeGreaterThan(0)
      expect(bot.length).toBeGreaterThan(0)
      expect(c.collide(top, bot, c.face, 256)).toBe(0)
      // Bottom 䒑 must not rise sharply like a left-side 提 stroke.
      expect(bottomBarSlope(bot)).toBeLessThan(0.10)
      if (fontStyle === 'fangsong') {
        expect(drawing.origins[1]).toMatch(/^(host|learned) 登$/)
      }
      if (fontStyle === 'regular') {
        expect(drawing.origins[1]).toMatch(/^(host|learned) 豆$/)
      }
    })
  }

  const fangsongDir = path.join(exportsDir, 'fangsong-b53713c')
  it.if(fs.existsSync(fangsongDir))('keeps top 䒑 from 前 and honours 登 exclusion in fangsong', async () => {
    const src = localSource(fangsongDir)
    expect((await compose(src, '⿱䒑口', { fontStyle: 'fangsong' })).origins[0]).toMatch(/^(host|learned) 前$/)
    expect((await compose(src, '⿱口䒑', { fontStyle: 'fangsong' })).origins[1]).toMatch(/^(host|learned) 登$/)
    expect((await compose(src, '⿱口䒑', { fontStyle: 'fangsong', exclude: ['登'] })).origins[1]).toMatch(/^(host|learned) 前$/)
  })
})
