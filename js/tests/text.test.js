// A text of characters and sequences set as one drawing (`text.js`).
import { afterAll, describe, expect, it } from 'bun:test'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { createSource } from '../src/loader.js'
import { composeText, grownPath, textLength, textUnits } from '../src/text.js'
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
    expect(textUnits('⿰木か\u3099')).toEqual(['⿰木か\u3099'])
    expect(textUnits('⿰'.repeat(3000))).toHaveLength(3000)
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

it('sets a title on one line', async () => {
  const [plain, broken] = [await set('木', { title: '木 木' }), await set('木', { title: '木\r\n木\n' })]
  expect(broken.missing).toEqual([])
  expect(broken.svg()).toBe(plain.svg())
})

describe('han-compose-text', () => {
  const folder = mkdtempSync(join(tmpdir(), 'han-compose-text-')), out = join(folder, 'page.png'), report = join(folder, 'page.json')
  const served = path => files[path.replace(/^\/export\//, '')]
  const server = Bun.serve({ port: 0, fetch: request => {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/silent/')) return new Promise(() => {})
    return served(pathname) === undefined ? new Response(null, { status: 404 }) : new Response(served(pathname))
  } })
  /** The exit code of the command given `text` on standard input. */
  const run = (text, ...args) => new Promise(done => {
    for (const file of [out, report]) rmSync(file, { force: true })
    const child = spawn('node', [join(import.meta.dirname, '../bin/han-compose-text.js'), '-', '--out', out, '--report', report, ...args], { env: { ...process.env, XDG_CACHE_HOME: folder }, stdio: ['pipe', 'ignore', 'ignore'] })
    child.on('close', done)
    child.stdin.end(text)
  })
  const at = name => ['--export', `http://localhost:${server.port}/${name}/`]
  afterAll(() => { server.stop(true); rmSync(folder, { recursive: true, force: true }) })

  it('counts a sequence, a gloss\'s character and a line end as one', () => {
    expect(textLength('⿰日木{清|ㄑㄧㄥ}\n明')).toBe(7)
    expect(textLength('木\r\n口\r\n')).toBe(3)
  })

  it('writes what it drew and what it could not', async () => {
    expect(await run('木口\n⿰木口', ...at('export'), '--max', '4', '--timeout', '30')).toBe(0)
    expect(JSON.parse(readFileSync(report, 'utf8'))).toEqual({ width: 256, height: 288, missing: [], kanjivg: false })
    expect(await run('木\u{F0000}', ...at('export'))).toBe(1)
    expect(JSON.parse(readFileSync(report, 'utf8')).missing).toEqual(['\u{F0000}'])
  }, 30_000)

  it('draws from an export in a local folder', async () => {
    const local = join(folder, 'an export')
    for (const [name, body] of Object.entries(files)) {
      mkdirSync(dirname(join(local, name)), { recursive: true })
      writeFileSync(join(local, name), body)
    }
    expect(await run('木口', '--export', local)).toBe(0)
    expect(await run('木口', '--export', folder)).toBe(2)
  }, 30_000)

  it('keeps what stood there where a file cannot be written', async () => {
    const kept = join(folder, 'kept.json'), taken = join(folder, 'taken.png')
    writeFileSync(kept, 'before')
    mkdirSync(taken, { recursive: true })
    expect(await run('木', ...at('export'), '--out', taken, '--report', kept)).toBe(4)
    expect(readFileSync(kept, 'utf8')).toBe('before')
    expect(readdirSync(folder).filter(name => name.endsWith('.part'))).toEqual([])
  }, 30_000)

  it('frames a sequence nested too deep to follow', async () => {
    expect(await run('⿰'.repeat(6000) + '木'.repeat(6001), ...at('export'))).toBe(1)
  }, 30_000)

  it('ends with 2, 3 or 4 and no file where nothing is drawn', async () => {
    for (const [code, text, ...args] of [
      [2, '木日木', '--max', '2'], [3, '⿰'.repeat(200_000), '--max', '600', '--timeout', '1'], [2, ' \n'], [2, '木', '--size', 'x'], [2, '木', '--unknown'], [2, '木', '--style', 'constructor'],
      [2, '木', ...at('export'), '--size', '9000'], [3, '木', ...at('silent'), '--timeout', '1'], [4, '木', ...at('nothing')], [4, '木', ...at('export'), '--report', join(folder, 'none', 'page.json')],
    ]) expect([await run(text, ...args), existsSync(out), existsSync(report)]).toEqual([code, false, false])
  }, 60_000)
})
