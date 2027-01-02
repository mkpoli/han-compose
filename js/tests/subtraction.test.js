// ㇯ takes a part out of a character. Where the export holds the character's description and its
// cuts, what is left is the character's own outlines (`Composer.remainder`).
import { describe, expect, it } from 'bun:test'
import { gzipSync } from 'node:zlib'
import { Composer } from '../src/compose.js'
import { onlyBundled } from '../src/local.js'
import { compose, createSource } from '../src/loader.js'
import { character, constants, files, identityOf, records, shardOf } from './fixtures/small-export.js'

/** The fixture export with `added` records and host lists for `hosts` (`[key, place, entries]`). */
const sourceOf = (added, hosts = []) => {
  const extra = new Map()
  const put = (folder, text, value) => {
    const name = shardOf(folder, text)
    const file = extra.has(name) ? JSON.parse(extra.get(name)) : {}
    file[text] = value
    extra.set(name, JSON.stringify(file))
  }
  for (const [key, record] of Object.entries(added)) put('g', key, record)
  for (const [key, place, entries] of hosts) put('p', `${place}\t${key}`, entries)
  const identity = identityOf(Object.entries(added))
  return createSource(async name => {
    const body = name === 'identity.json' ? identity : extra.has(name) ? gzipSync(extra.get(name)) : files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

// 杏 as 木 over 口: two outlines above, four below, each a box.
const TREE = [[100, 500, 900, 560], [470, 420, 530, 820]]
const MOUTH = [[200, -40, 800, 20], [200, 300, 800, 360], [200, -40, 260, 360], [740, -40, 800, 360]]
const FACE = [100, -40, 900, 820], UPPER = [100, 420, 900, 820], LOWER = [200, -40, 800, 360]
const cut = (host, contours, box, frame = FACE) => ({ h: host, r: 0, c: { k: contours, b: box, fr: frame, wh: [0, 0, 1000, 1000], g: 0 } })
const base = {
  木: { ...records.木, P: ['T', 'L'] },
  口: { ...records.口, P: ['B'] },
  永: records.永,
  三: records.三,
  杏: { ...character('杏', [...TREE, ...MOUTH]), s: '⿱木口', P: ['R'] },
  // 椛 as 木 beside 杏: its right half is 杏 at half the width.
  椛: { ...character('椛', [[60, 300, 440, 360], [220, -40, 280, 820],
    [520, 500, 940, 560], [700, 420, 760, 820], [560, -40, 900, 20], [560, 300, 900, 360], [560, -40, 620, 360], [840, -40, 900, 360]]), s: '⿰木杏' },
}
const cuts = [
  ['木', 'T', [cut('杏', [0, 1], UPPER)]],
  ['口', 'B', [cut('杏', [2, 3, 4, 5], LOWER)]],
  ['木', 'L', [cut('椛', [0, 1], [60, -40, 440, 820], [60, -40, 940, 820])]],
  ['杏', 'R', [cut('椛', [2, 3, 4, 5, 6, 7], [520, -40, 940, 820], [60, -40, 940, 820])]],
]
/** The drawn parts' union as [left, top, right, bottom], y down. */
const span = parts => [Math.min(...parts.map(p => p.box[0])), Math.min(...parts.map(p => p.box[1])),
  Math.max(...parts.map(p => p.box[0] + p.box[2])), Math.max(...parts.map(p => p.box[1] + p.box[3]))]

describe('a part taken out of a character', () => {
  it('leaves the outlines the character itself draws for the rest, where they lie', async () => {
    const whole = await compose(sourceOf(base, cuts), '杏', { layout: 'composed' })
    const drawn = await compose(sourceOf(base, cuts), '㇯杏口', { layout: 'composed' })
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 杏'])
    expect(drawn.cut).toBe('')
    expect(drawn.approximate).not.toContain('㇯')
    // The upper two boxes of 杏, not moved or resized: the same top and sides, and nothing below.
    const [left, top, right, bottom] = span(drawn.parts), all = span(whole.parts)
    expect([left, top, right]).toEqual([all[0], all[1], all[2]])
    expect(bottom).toBeLessThan((all[1] + all[3]) / 2 + 10)
    // Taking the upper part leaves the lower one in its place.
    const lower = span((await compose(sourceOf(base, cuts), '㇯杏木', { layout: 'composed' })).parts)
    expect(lower[3]).toBe(all[3])
    expect(lower[1]).toBeGreaterThan((all[1] + all[3]) / 2 - 10)
  })

  it('takes a part out of an operand in the operand\'s place', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯椛口', { layout: 'composed' })
    // 木 from 椛 itself, and the 木 of 杏 where 杏 stands in 椛.
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 椛', 'host 杏'])
    expect(drawn.approximate).not.toContain('㇯')
    const [beside, above] = drawn.parts.map(part => span([part]))
    expect(above[0]).toBeGreaterThan(beside[2])
    expect(above[3]).toBeLessThan(beside[3] - 200)
  })

  it('takes several parts out, one after another', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯㇯椛口木', { layout: 'composed' })
    // The first 木 is the one beside; what stays is the 木 of 杏.
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 杏'])
    expect(drawn.approximate).not.toContain('㇯')
  })

  it('gives each of two like parts its own cut', async () => {
    // 森 as 木 over 口 beside 木 over 三: with 口 and 三 gone, the two 木 stay, each in its half.
    const twice = { ...base, 森: { ...character('森', [[60, 500, 440, 560], [220, 420, 280, 820], [100, -40, 400, 360],
      [560, 500, 940, 560], [720, 420, 780, 820], [600, -40, 900, 360]]), s: '⿰⿱木口⿱木三' } }
    const whole = [60, -40, 940, 820]
    const both = [...cuts, ['木', 'T', [cut('杏', [0, 1], UPPER), cut('森', [0, 1], [60, 420, 440, 820], whole), cut('森', [3, 4], [560, 420, 940, 820], whole)]]]
      .filter(([key, place], i, all) => !(key === '木' && place === 'T' && i < all.length - 1))
    const drawn = await compose(sourceOf(twice, both), '㇯㇯森口三', { layout: 'composed' })
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 森', 'host 森'])
    const [first, second] = drawn.parts.map(part => span([part]))
    expect(second[0]).toBeGreaterThan(first[2])
  })

  it('takes the like part its index names, counted in reading order', async () => {
    const twice = { ...base, 森: { ...character('森', [[60, 500, 440, 560], [220, 420, 280, 820], [100, -40, 400, 360],
      [560, 500, 940, 560], [720, 420, 780, 820], [600, -40, 900, 360]]), s: '⿰⿱木口⿱木三' } }
    const whole = [60, -40, 940, 820]
    const both = [...cuts, ['木', 'T', [cut('杏', [0, 1], UPPER), cut('森', [0, 1], [60, 420, 440, 820], whole), cut('森', [3, 4], [560, 420, 940, 820], whole)]]]
      .filter(([key, place], i, all) => !(key === '木' && place === 'T' && i < all.length - 1))
    const left = span((await compose(sourceOf(twice, both), '㇯[1]㇯㇯森口三木', { layout: 'composed' })).parts)
    const right = span((await compose(sourceOf(twice, both), '㇯㇯㇯森口三木', { layout: 'composed' })).parts)
    expect(left[2]).toBeLessThan(500)
    expect(right[0]).toBeGreaterThan(500)
    // [0] is the index left unwritten.
    expect(span((await compose(sourceOf(twice, both), '㇯[0]㇯㇯森口三木', { layout: 'composed' })).parts)).toEqual(right)
  })

  it('counts the like parts inside an operand, and takes the one there', async () => {
    // 椛 is 木 beside 杏, and 杏 is 木 over 口: [1] is the 木 of 杏, so 口 stays under it.
    const drawn = await compose(sourceOf(base, cuts), '㇯[1]椛木', { layout: 'composed' })
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 椛', 'host 杏'])
    expect(drawn.approximate).not.toContain('㇯')
    const [beside, below] = drawn.parts.map(part => span([part]))
    expect(below[0]).toBeGreaterThan(beside[2])
    expect(below[1]).toBeGreaterThan(beside[1] + 200)
    // Unindexed, the 木 beside goes and 杏 stays whole.
    const first = await compose(sourceOf(base, cuts), '㇯椛木', { layout: 'composed' })
    expect(first.parts.map(part => part.origin)).toEqual(['host 椛'])
    expect(span(first.parts)[0]).toBeGreaterThan(450)
  })

  it('cuts the ink where the index passes every like part', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯[2]椛木', { layout: 'composed' })
    expect([drawn.cut, drawn.subtractions?.length]).toEqual(['', 1])
    expect(drawn.approximate).toContain('㇯')
  })

  it('composes what is left of the description where the export has no cut of it', async () => {
    const drawn = await compose(sourceOf(base, cuts.filter(([key]) => key !== '木')), '㇯杏口', { layout: 'composed' })
    // 木 from its own glyph, in the upper share of the cell; nothing of 口, and no slot shown.
    expect(drawn.parts.map(part => part.origin)).toEqual(['glyph 木'])
    const face = span((await compose(sourceOf(base, cuts), '杏', { layout: 'composed' })).parts)
    expect(span(drawn.parts)[3]).toBeLessThan((face[1] + face[3]) / 2 + 60)
    expect(drawn.cut).toBe('')
    expect(drawn.slots).toEqual([])
    expect(drawn.approximate).not.toContain('㇯')
  })

  it('keeps the character\'s proportion where it is an operand', async () => {
    // Over 永 the row is wider than 杏 may be stretched: what is left stands where the glyph of 杏
    // would, short of the row's sides.
    const drawn = await compose(sourceOf(base, cuts), '⿱㇯杏口永', { layout: 'composed' })
    const left = drawn.parts.find(part => part.origin === 'host 杏')
    const [x0, , x1] = constants.face
    expect(left.box[0]).toBeGreaterThan(x0 + 10)
    expect(left.box[0] + left.box[2]).toBeLessThan(x1 - 10)
  })

  it('takes out a part that is itself a description', async () => {
    const twice = { ...base, 森: { ...character('森', [[60, 500, 440, 560], [220, 420, 280, 820], [100, -40, 400, 360],
      [560, 500, 940, 560], [720, 420, 780, 820], [600, -40, 900, 360]]), s: '⿰⿱木口⿱木三' },
      '⿱木三': { k: '⿱木三', P: ['R'] } }
    const right = [...cuts, ['⿱木三', 'R', [cut('森', [3, 4, 5], [560, -40, 940, 820], [60, -40, 940, 820])]]]
    const drawn = await compose(sourceOf(twice, right), '㇯森⿱木口', { layout: 'composed' })
    expect(drawn.parts.map(part => part.origin)).toEqual(['host 森'])
    expect(drawn.approximate).not.toContain('㇯')
    expect(span(drawn.parts)[0]).toBeGreaterThan(450)
  })

  it('does not draw a part from the cut of another like it', async () => {
    // The export could not cut the first 木 of 森 and cut the second: the first is not the second.
    const twice = { ...base, 森: { ...character('森', [[60, 500, 440, 560], [220, 420, 280, 820], [100, -40, 400, 360],
      [560, 500, 940, 560], [720, 420, 780, 820], [600, -40, 900, 360]]), s: '⿰⿱木口⿱木三' } }
    const whole = [60, -40, 940, 820]
    const second = [...cuts.filter(([key, place]) => !(key === '木' && place === 'T')),
      ['木', 'T', [cut('杏', [0, 1], UPPER), { h: '森', r: 0, c: null }, cut('森', [3, 4], [560, 420, 940, 820], whole)]]]
    const drawn = await compose(sourceOf(twice, second), '㇯㇯森口三', { layout: 'composed' })
    const boxes = drawn.parts.map(part => span([part]))
    // Both 木 are drawn, one in each half, and none twice in the right half.
    expect(boxes.filter(box => box[2] < 520)).toHaveLength(1)
    expect(boxes.filter(box => box[0] > 480)).toHaveLength(1)
  })

  it('does not read a character the drawing excludes', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯杏口', { layout: 'composed', exclude: ['杏'] })
    expect(drawn.parts.map(part => part.origin)).not.toContain('host 杏')
    expect(drawn.approximate).toContain('㇯')
  })

  it('names no leaf for the parts of a separated drawing', async () => {
    // What is left has no part for the leaf taken out, so a count of parts that happens to match
    // the leaves names nothing: here three parts and three leaves, the third leaf being 口.
    const source = sourceOf(base, cuts)
    await compose(source, '⿰永㇯椛口', { layout: 'composed', separate: true })
    const composer = new Composer(source.store(), { separate: true })
    composer.leafOwners = () => ({ split: true, owners: [0, 1, 2] })
    const parts = composer.compose('⿰永㇯椛口')
    expect(parts).toHaveLength(3)
    expect(parts.every(part => part.leaf === undefined)).toBe(true)
  })

  it('cuts the ink of a character that has no description, and says so', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯永口', { layout: 'composed' })
    expect([drawn.cut, drawn.subtractions?.length]).toEqual(['', 1])
    expect(drawn.approximate).toContain('㇯')
  })

  it('cuts the ink of a character whose description does not hold the part', async () => {
    const drawn = await compose(sourceOf(base, cuts), '㇯杏三', { layout: 'composed' })
    expect([drawn.cut, drawn.subtractions?.length]).toEqual(['', 1])
    expect(drawn.approximate).toContain('㇯')
  })

  it('is not drawn from bundled outlines alone', () => {
    // Two Jurchen characters the package holds outlines of: beside each other they need no export,
    // one taken out of the other needs the description only the export has.
    const a = String.fromCodePoint(0x18E00), b = String.fromCodePoint(0x18E01)
    expect(onlyBundled(`⿰${a}${b}`)).toBe(true)
    expect(onlyBundled(`㇯${a}${b}`)).toBe(false)
    expect(onlyBundled(`⿰${a}㇯${a}${b}`)).toBe(false)
  })
})

it('opens the upper bar of 䖝 with the drawing of 𭕿, including inside a row (#1023)', async () => {
  for (const fontStyle of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    const glyph = character('𭕿', [[100, 0, 900, 80], [460, 0, 520, 800]])
    const exported = ['sans', 'serif'].includes(fontStyle) ? { '𭕿': glyph } : {}
    const src = sourceOf({ ...exported, 䖝: character('䖝', MOUTH), 一: character('一', [UPPER]), 木: records.木 })
    const options = { fontStyle, separate: true }
    const open = await compose(src, '㇯䖝一', options)
    const reference = await compose(src, '𭕿', options)
    expect(open.d).toBe(reference.d)
    expect(open.cut).toBeFalsy()
    const row = await compose(src, '⿰㇯䖝一木', options)
    expect(row.parts.map(p => p.leaf)).toEqual([0, 2])
    expect(row.parts[0].origin).toBe(reference.parts[0].origin)
    const numbered = await compose(src, '㇯[1]䖝一', options)
    expect(numbered.d).not.toBe(reference.d)
    if (!['sans', 'serif'].includes(fontStyle)) {
      const noKan = await compose(src, '㇯䖝一', { ...options, exclude: ['凵'] })
      expect(noKan.d).not.toBe(reference.d)
    }
  }
})

it('maps unnumbered closed-box bar subtractions to exact native glyphs without masking', async () => {
  const box = [[100, 0, 900, 80], [100, 0, 180, 800], [820, 0, 900, 800]]
  const targetChars = ['冂', '巾', '口', '日', '白', '中']
  const baseChars = ['口', '囗', '中', '日', '目', '自', '申']
  const dict = {
    一: character('一', [UPPER]),
    '㇐': character('㇐', [UPPER]),
    木: records.木,
    ...Object.fromEntries(baseChars.map((ch, i) => [ch, character(ch, [[100, i * 20, 900, 80 + i * 20]])])),
    ...Object.fromEntries(targetChars.map((ch, i) => [ch, character(ch, [[120 + i * 10, 0, 880, 80], ...box.slice(1)])])),
  }
  const src = sourceOf(dict)
  for (const [seq, target] of [
    ['㇯口一', '冂'],
    ['㇯口㇐', '冂'],
    ['㇯囗一', '冂'],
    ['㇯中一', '巾'],
    ['㇯日一', '口'],
    ['㇯目一', '日'],
    ['㇯自一', '白'],
    ['㇯申一', '中'],
  ]) {
    const drawn = await compose(src, seq, { fontStyle: 'serif', separate: true })
    const ref = await compose(src, target, { fontStyle: 'serif', separate: true })
    expect(drawn.d).toBe(ref.d)
    expect(drawn.cut).toBeFalsy()
    expect(drawn.parts[0].origin).toBe(`glyph ${target}`)
  }
  // Excluding the target disables the native substitution.
  const excluded = await compose(src, '㇯口一', { fontStyle: 'serif', separate: true, exclude: ['冂'] })
  const refJiong = await compose(src, '冂', { fontStyle: 'serif', separate: true })
  expect(excluded.d).not.toBe(refJiong.d)
  // Indexed subtractions are not hijacked by the unnumbered table.
  const indexed = await compose(src, '㇯[2]日一', { fontStyle: 'serif', separate: true })
  const refKou = await compose(src, '口', { fontStyle: 'serif', separate: true })
  expect(indexed.d).not.toBe(refKou.d)
})
