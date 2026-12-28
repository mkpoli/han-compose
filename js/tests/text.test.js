// A text of characters and sequences set as one drawing (`text.js`).
import { describe, expect, it } from 'bun:test'
import { inflateSync } from 'node:zlib'
import { createSource } from '../src/loader.js'
import { composeText, grownPath, textUnits } from '../src/text.js'
import { files } from './fixtures/small-export.js'

const source = createSource(async name => files[name] === undefined ? null : new Uint8Array(Buffer.from(files[name])).buffer)
const at = svg => [...svg.matchAll(/<path transform="matrix\(([^)]*)\)"/g)].map(([, m]) => m.split(' ').map(Number))
const set = (text, options = {}) => composeText(source, text, { size: 100, margin: 0, ...options })

describe('a text', () => {
  it('splits into characters and descriptions', () => {
    expect(textUnits('清⿰日⿳ㄇㄧㄥ，⿻[2]木口葛󠄀a')).toEqual(['清', '⿰日⿳ㄇㄧㄥ', '，', '⿻[2]木口', '葛󠄀', 'a'])
    expect(textUnits('⿰木{53}⿻[x]木口⿰[2]')).toEqual(['⿰木{53}', '⿻[x]木口', '⿰[2', ']'])
    expect(textUnits('⿰#(HSg)\uFE00木e\u0301か\u3099')).toEqual(['⿰#(HSg)\uFE00木', '\u00E9', 'が'])
    expect(textUnits('⿰日')).toEqual(['⿰', '日'])
    expect(textUnits('⿰&CDP-8B7C;#(木)口')).toEqual(['⿰&CDP-8B7C;#(木)', '口'])
  })

  it('sets lines downwards, and columns from right to left', async () => {
    const across = await set('木木\n木')
    expect([across.width, across.height]).toEqual([200, 250])
    expect(at(across.svg()).map(m => m.slice(4))).toEqual([[0, 0], [100, 0], [0, 150]])
    const down = await set('木木\n木', { vertical: true })
    expect([down.width, down.height]).toEqual([250, 200])
    expect(at(down.svg()).map(m => m.slice(4))).toEqual([[150, 0], [150, 100], [0, 0]])
  })

  it('seats a comma low on the left of a line, and high on the right of a column', async () => {
    const seat = async vertical => {
      const drawing = await set('，', { vertical })
      const [[, , , , x, y]] = at(drawing.svg()), v = drawing.svg().match(/ d="([^"]*)"/)[1].match(/-?[\d.]+/g).map(Number)
      const xs = v.filter((_, i) => !(i % 2)), ys = v.filter((_, i) => i % 2)
      return [x + (Math.min(...xs) + Math.max(...xs)) / 20, y + (Math.min(...ys) + Math.max(...ys)) / 20]
    }
    const [lineX, lineY] = await seat(false), [columnX, columnY] = await seat(true)
    expect(lineX).toBeLessThan(35); expect(lineY).toBeGreaterThan(65)
    expect(columnX).toBeGreaterThan(65); expect(columnY).toBeLessThan(35)
  })

  it('hangs a closing mark and carries an opening one when it wraps', async () => {
    expect((await set('木木，木', { wrap: 2 })).width).toBe(300)
    expect(at((await set('「木」', { wrap: 1 })).svg()).every(m => m[5] === 0)).toBe(true)
    const carried = at((await set('木「木', { wrap: 2 })).svg())
    expect(carried[1][5]).toBeGreaterThan(carried[0][5])
  })

  it('sets a gloss smaller, over its base or beside it', async () => {
    const [base, over] = at((await set('{木|木}')).svg()), [column, beside] = at((await set('{木|木}', { vertical: true })).svg())
    expect(over[0] / base[0]).toBeCloseTo(0.45)
    expect(over[5]).toBeLessThan(base[5])
    expect(beside[4]).toBeGreaterThan(column[4])
  })

  it('frames and names what it cannot draw, once', async () => {
    const drawing = await set('木\u{F0000}\u{F0000}')
    expect(drawing.missing).toEqual(['\u{F0000}'])
    expect(drawing.width).toBe(300)
  })

  it('writes a PNG of its own size, with ink where the glyph is', async () => {
    const bytes = Buffer.from(await (await set('木')).png())
    expect(bytes.subarray(1, 4).toString()).toBe('PNG')
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([100, 100])
    const length = bytes.readUInt32BE(33), rows = inflateSync(bytes.subarray(41, 41 + length))
    expect(rows).toHaveLength(100 * 301)
    expect(Math.min(...rows.filter((_, i) => i % 301))).toBe(0)
    expect(rows[1]).toBe(255)
  })

  it('refuses a colour or a size it cannot use', async () => {
    await expect(set('木', { ink: 'red"/>' })).rejects.toThrow(RangeError)
    await expect(set('木', { size: 0 })).rejects.toThrow(RangeError)
  })
})

it('moves an outline by the same distance on every side', () => {
  expect(grownPath('M0 0L100 0L100 100L0 100Z', 10)).toBe('M-10.0 -10.0L110.0 -10.0L110.0 110.0L-10.0 110.0Z')
  expect(grownPath('M0 0L0 100L100 100L100 0Z', -10)).toBe('M10.0 10.0L10.0 90.0L90.0 90.0L90.0 10.0Z')
})
