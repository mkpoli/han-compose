import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'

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

describe('narrow-column 个 expansion (#616)', () => {
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`expands squeezed 个 to native ⿱𠆢丨 inside ⿴行个 in ${fontStyle}`, async () => {
      const src = localSource(dir)
      const drawing = await compose(src, '⿴行个', { fontStyle })
      const leaves = await sketch(src, '⿴行个', { fontStyle })
      expect(groupParts(drawing.parts, leaves)).toHaveLength(2)

      const c = new Composer(src.store(), { fontStyle })
      const parts = c.compose('⿴行个')
      const mid = parts.filter(p => p.branch[0] === 1)
      expect(mid).toHaveLength(2)
      expect(mid[0].origin).toBe('host 領')
      expect(c.collide([mid[0]], [mid[1]], c.face, 256)).toBe(0)

      const outer = parts.filter(p => p.branch[0] !== 1)
      expect(c.collide(outer, mid, c.face, 256)).toBe(0)

      // Wide/standalone 个 stays on its native monolithic glyph.
      const standalone = c.compose('个')
      expect(standalone).toHaveLength(1)
      expect(standalone[0].origin).toBe('glyph 个')
    })
  }
})
