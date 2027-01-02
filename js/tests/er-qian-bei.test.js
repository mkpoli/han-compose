import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { compose } from '../src/loader.js'
import { exportSource } from './parity/parity.js'

const root = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const faces = {
  sans: 'sans-c66fb03-siblings-b1b061e',
  serif: 'serif-bdfd736-siblings-b1b061e',
  woodblock: 'woodblock-bb67056',
  fangsong: 'fangsong-bb67056',
  regular: 'regular-bb67056',
  'pen-writing': 'pen-writing-bb67056',
}
const cases = ['⿱⿰二欠貝', '⿱⿰三欠貝', '⿱⿰工欠貝', '⿱⿰土欠貝', '⿱⿰二攵貝', '⿱⿰二欠心', '⿱⿰二欠皿']

for (const [style, dir] of Object.entries(faces)) {
  it(`keeps 二/三/工/土 clear of 欠/攵 and top feet clear of 貝/心/皿 in ${style}`, async () => {
    if (!existsSync(root)) return
    const src = exportSource(join(root, dir))
    for (const seq of cases) {
      const r = await compose(src, seq, { fontStyle: style, separate: true })
      expect(r.parts.length === 2 || r.parts.length === 3).toBe(true)
      if (r.parts.length === 3) {
        const [left, right] = r.parts
        const hGap = right.box[0] - (left.box[0] + left.box[2])
        expect(hGap).toBeGreaterThanOrEqual(15)
      }
      const topParts = r.parts.slice(0, -1), bot = r.parts[r.parts.length - 1]
      const topBotY = Math.max(...topParts.map(p => p.box[1] + p.box[3]))
      const vGap = bot.box[1] - topBotY
      expect(vGap).toBeGreaterThanOrEqual(15)
    }
  }, 30000)
}

it('does not override explicit GA contact modifiers like ⿱[@c]⿰二欠貝', async () => {
  if (!existsSync(root)) return
  const src = exportSource(join(root, faces.sans))
  const plain = await compose(src, '⿱⿰二欠貝', { fontStyle: 'sans', separate: true })
  const contact = await compose(src, '⿱[@c]⿰二欠貝', { fontStyle: 'sans', separate: true })
  const vGapOf = (r) => r.parts.at(-1).box[1] - Math.max(...r.parts.slice(0, -1).map(p => p.box[1] + p.box[3]))
  expect(vGapOf(contact)).toBeLessThan(vGapOf(plain) - 10)
}, 30000)
