import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { isComponentForm } from '../src/component-forms.js'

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

describe('lifted ⿻口丿 and ⿸⿻口丿乚 (&CDP-8BCB; / &CDP-89B9;) forms', () => {
  it('registers &CDP-8BCB; and &CDP-89B9; across all six faces in custom-forms.json.gz', () => {
    const gz = fs.readFileSync(path.resolve(import.meta.dir, '../../data/custom-forms.json.gz'))
    const custom = JSON.parse(zlib.gunzipSync(gz).toString('utf8'))
    for (const [style] of localFaces) {
      expect(custom.forms[style]['&CDP-8BCB;']?.g?.length).toBeGreaterThan(0)
      expect(custom.forms[style]['&CDP-89B9;']?.g?.length).toBeGreaterThan(0)
      expect(isComponentForm('⿻口丿', style)).toBe(true)
      expect(isComponentForm('⿻丿口', style)).toBe(true)
      expect(isComponentForm('⿸⿻口丿乚', style)).toBe(true)
      expect(isComponentForm('⿸⿻丿口乚', style)).toBe(true)
    }
  })

  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`draws ⿻口丿, ⿸⿻口丿乚, 𱽔, and 𤽪 cleanly in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const seq of ['⿻口丿', '⿻丿口', '⿸⿻口丿乚', '⿸⿻丿口乚', '𱽔', '𤽪']) {
        const drawing = await compose(src, seq, { fontStyle })
        expect(drawing.d.length).toBeGreaterThan(0)
      }
      const leaves = await sketch(src, '𱽔', { fontStyle })
      expect(leaves.length).toBeGreaterThan(0)
    })
  }
})
