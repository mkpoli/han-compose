import { expect, describe, it } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import {
  descriptionEnd,
  gaModifierAt,
  isGAModifier,
  parseContactModifier,
  parseDescription,
  writeDescription,
} from '../src/tree.js'
import { Composer, hasGA, keyOf, stripGA } from '../src/compose.js'
import { compose, createSource } from '../src/loader.js'
import { pathRings, pointsBox, union } from '../src/geometry.js'
import { character, files, shards } from './fixtures/small-export.js'

const box = parts => union(parts.flatMap(p => pathRings(p.d, 8)).map(pointsBox))

// Minimal synthetic glyph fixture for 亠, 丷, 冂, 古, 囗, 十, 丨, 二, 一.
const fixtureData = {
  ...files,
  ...shards('g', Object.entries({
    '亠': character('亠', [[460, 620, 540, 820], [100, 540, 900, 620]]),
    '丷': character('丷', [[260, 300, 340, 700], [660, 300, 740, 700]]),
    '冂': character('冂', [[100, 0, 160, 800], [840, 0, 900, 800], [100, 740, 900, 800]]),
    '古': character('古', [[470, 360, 530, 800], [200, 540, 800, 600], [240, 0, 760, 60], [240, 300, 760, 360], [240, 0, 300, 360], [700, 0, 760, 360]]),
    '囗': character('囗', [[100, 0, 160, 800], [840, 0, 900, 800], [100, 740, 900, 800], [100, 0, 900, 60]]),
    '十': character('十', [[470, 100, 530, 700], [150, 370, 850, 430]]),
    '丨': character('丨', [[470, 0, 530, 800]]),
    '二': character('二', [[150, 600, 850, 660], [150, 140, 850, 200]]),
    '一': character('一', [[150, 370, 850, 430]]),
  })),
}
const source = () => createSource(async name => fixtureData[name] === undefined ? null : Uint8Array.from(Buffer.from(fixtureData[name])).buffer)

describe('GA-IDS [@…] parser and AST', () => {
  it('validates and reads contact flags, vectors, and stroke pairs', () => {
    for (const valid of ['c', 'c0', 'ct', 'cb', 'cl', 'cr', 'c:01', 'c:010', 'c:1111', 'c:?1', 'c:0-1', 'ct,c:0-1', 'c:1/0', 'c:1/?', 'c:01/0']) {
      expect(isGAModifier(valid)).toBe(true)
      expect(gaModifierAt([...`[@${valid}]`], 0)).toBe(valid)
    }
    for (const invalid of ['', 'x', 'c2', 'c:2', 'c:-1', 'GTJKV', 'c:/0', 'c:1/', 'c:1//0']) {
      expect(isGAModifier(invalid)).toBe(false)
    }
  })

  it('round-trips through parseDescription / writeDescription without stripping explicit [@c]', () => {
    const seqs = [
      '⿳亠丷⿵[@ct]冂古',
      '⿳亠丷⿵[@c0]冂古',
      '⿴[@c:1111]囗十',
      '⿴[1][@c0]囗十',
      '⿰[@c:01]丨二',
      '⿰[@c:010]丨三',
      '⿰[@c:?1]丨二',
      '⿰[@c:0-1]丨二',
      '⿱[@c]丨一',
      '⿳[@c:1/0]土儿土',
      '⿳[@c:1/?]土儿土',
      '⿲[@c:01/0]丨二丨',
      '⿳[@c]土儿土',
      '⿳[@c0]土儿土',
    ]
    for (const seq of seqs) {
      const tree = parseDescription(seq)
      expect(writeDescription(tree)).toBe(seq)
      expect(descriptionEnd([...seq])).toBe([...seq].length)
    }
  })

  it('composes BaiModifier before GAModifier and keeps bare IDCs unspecified', () => {
    const both = /** @type {any} */ (parseDescription('⿴[1][@c0]囗十'))
    expect(both.op).toBe('⿴')
    expect(both.note).toBe('1')
    expect(both.ga).toBe('c0')

    const bare = /** @type {any} */ (parseDescription('⿵冂古'))
    expect(bare.ga).toBeUndefined()
    expect(bare.note).toBeUndefined()
  })

  it('parses closed-world and stroke-level contact semantics into ContactSpec', () => {
    expect(parseContactModifier('c')?.sides).toEqual({ top: true, bottom: true, left: true, right: true })
    expect(parseContactModifier('c0')?.sides).toEqual({ top: false, bottom: false, left: false, right: false })
    expect(parseContactModifier('ct')?.sides).toEqual({ top: true, bottom: false, left: false, right: false })
    expect(parseContactModifier('cb')?.sides).toEqual({ top: false, bottom: true, left: false, right: false })
    expect(parseContactModifier('cl')?.sides).toEqual({ top: false, bottom: false, left: true, right: false })
    expect(parseContactModifier('cr')?.sides).toEqual({ top: false, bottom: false, left: false, right: true })
    expect(parseContactModifier('c:1111')?.sides).toEqual({ top: true, bottom: true, left: true, right: true })
    expect(parseContactModifier('c:?1')?.vector).toBe('?1')
    expect(parseContactModifier('c:0-1')?.pairs).toEqual([[0, 1]])
    expect(parseContactModifier('c:1/0')?.boundaries).toEqual(['1', '0'])
    expect(parseContactModifier('c:1/?')?.boundaries).toEqual(['1', '?'])
    expect(parseContactModifier('c:01/0')?.boundaries).toEqual(['01', '0'])
  })

  it('preserves [@…] in Composer.parse and keyOf', async () => {
    const src = source()
    await compose(src, '⿵冂古')
    const c = new Composer(src.store())
    const t1 = c.parse('⿳亠丷⿵[@ct]冂古')
    const t2 = c.parse('⿳亠丷⿵[@c0]冂古')
    expect(keyOf(t1)).toBe('⿳亠丷⿵[@ct]冂古')
    expect(keyOf(t2)).toBe('⿳亠丷⿵[@c0]冂古')
    expect(keyOf(t1)).not.toBe('⿳亠丷⿵冂古')
  })
})

describe('GA-IDS contact geometry', () => {
  it('resolves 啇: ⿵[@ct]冂古 touches ceiling while ⿵[@c0]冂古 detaches cleanly', async () => {
    const touch = await compose(source(), '⿳亠丷⿵[@ct]冂古')
    const detach = await compose(source(), '⿳亠丷⿵[@c0]冂古')
    expect(touch.d).not.toBe(detach.d)
    const frameTouch = box([touch.parts[2]])
    const innerTouch = box([touch.parts[3]])
    const frameDetach = box([detach.parts[2]])
    const innerDetach = box([detach.parts[3]])
    // [@ct] pulls 古's top flush into 冂's ceiling bar (within ~40u of outer top, well above detached).
    expect(innerTouch[3]).toBeGreaterThan(innerDetach[3] + 50)
    expect(frameTouch[3] - innerTouch[3]).toBeLessThan(65)
    // [@c0] keeps a clear gap below 冂's top bar.
    expect(frameDetach[3] - innerDetach[3]).toBeGreaterThan(95)
  })

  it('extends ⿴[@c:1111]囗十 flush to all 4 walls and detaches ⿴[@c0]囗十', async () => {
    const allTouch = await compose(source(), '⿴[@c:1111]囗十')
    const allDetach = await compose(source(), '⿴[@c0]囗十')
    const innerTouch = box([allTouch.parts[1]])
    const innerDetach = box([allDetach.parts[1]])
    expect(innerTouch[2] - innerTouch[0]).toBeGreaterThan((innerDetach[2] - innerDetach[0]) + 80)
    expect(innerTouch[3] - innerTouch[1]).toBeGreaterThan((innerDetach[3] - innerDetach[1]) + 80)
  })

  it('applies stroke-level vector ⿰[@c:01]丨二 so only the 2nd stroke reaches 丨', async () => {
    const vec = await compose(source(), '⿰[@c:01]丨二')
    const leftBox = box([vec.parts[0]])
    const rings = pathRings(vec.parts[1].d, 8).map(pointsBox).sort((a, b) => (b[1] + b[3]) - (a[1] + a[3]))
    expect(rings).toHaveLength(2)
    // Top stroke detached from 丨; bottom stroke reaches into 丨.
    expect(rings[0][0]).toBeGreaterThan(leftBox[2] + 30)
    expect(rings[1][0]).toBeLessThanOrEqual(leftBox[2] + 5)
  })

  it('applies stroke-pair syntax ⿰[@c:0-1]丨二 and compound-stroke rows ⿰[@c]⿰丨丨丨 vs ⿰[@c0]⿰丨丨丨', async () => {
    const pair = await compose(source(), '⿰[@c:0-1]丨二')
    const leftBox = box([pair.parts[0]])
    const rings = pathRings(pair.parts[1].d, 8).map(pointsBox).sort((a, b) => (b[1] + b[3]) - (a[1] + a[3]))
    expect(rings[1][0]).toBeLessThanOrEqual(leftBox[2] + 5)

    const cTouch = await compose(source(), '⿰[@c]⿰丨丨丨')
    const cDetach = await compose(source(), '⿰[@c0]⿰丨丨丨')
    expect(cTouch.d).not.toBe(cDetach.d)
  })

  it('preserves GA modifier through normalizeYan', async () => {
    const src = source()
    await compose(src, '⿵冂古')
    const c = new Composer(src.store())
    const tree = c.normalizeYan(c.parse('⿳亠丷⿸[@c0]厂木'))
    expect(keyOf(tree)).toBe('⿳亠丷⿸[@c0]厂木')
  })

  it('includes versioned data/contact-defaults.yaml', () => {
    const yamlPath = path.resolve(import.meta.dir, '../../data/contact-defaults.yaml')
    const text = fs.readFileSync(yamlPath, 'utf8')
    expect(text).toContain('version:')
    expect(text).toContain('never_strip_explicit: true')
    expect(text).toContain('⿳亠丷⿵[@ct]冂古')
    expect(text).toContain('⿳亠丷⿵[@c0]冂古')
  })

  it('preserves bare native glyph when it already satisfies [@ct] or [@c0] and matches bare proportions otherwise', async () => {
    const c = new Composer((await (async () => { const s = source(); await compose(s, '⿵冂古'); return s.store() })()))
    const treeCt = c.parse('⿳亠丷⿵[@ct]冂古')
    expect(hasGA(treeCt)).toBe(true)
    expect(keyOf(stripGA(treeCt))).toBe('⿳亠丷⿵冂古')

    // Synthetic touching 啇: 亠 + 丷 + 冂(y=0..560) with 古 stem reaching up to 冂 ceiling (y=520..560).
    const touchingDi = character('啇', [
      [470, 820, 530, 920], [180, 760, 820, 820],
      [320, 620, 380, 720], [620, 620, 680, 720],
      [140, 0, 200, 560], [800, 0, 860, 560], [140, 500, 860, 560],
      [470, 240, 530, 540], [300, 340, 700, 400], [320, 60, 680, 240],
    ])
    // Synthetic detached 啇: same 冂(y=0..560), but 古 stem stops at y=420 (80u gap below ceiling at y=500).
    const detachedDi = character('啇', [
      [470, 820, 530, 920], [180, 760, 820, 820],
      [320, 620, 380, 720], [620, 620, 680, 720],
      [140, 0, 200, 560], [800, 0, 860, 560], [140, 500, 860, 560],
      [470, 220, 530, 420], [300, 300, 700, 350], [320, 60, 680, 220],
    ])
    const withDi = di => {
      const data = {
        ...fixtureData,
        'identity.json': JSON.stringify({ characters: '啇', sequences: '⿳亠丷⿵冂古', e: { '⿳亠丷⿵冂古': '啇' } }),
        ...shards('g', [['啇', { ...di, s: '⿳亠丷⿵冂古' }], ['⿳亠丷⿵冂古', { e: '啇' }]]),
      }
      return createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
    }

    // Touching native 啇: [@ct] preserves bare glyph 啇 untouched; [@c0] adjusts only inner 古 in place.
    const bareT = await compose(withDi(touchingDi), '啇')
    const ctOnT = await compose(withDi(touchingDi), '⿳亠丷⿵[@ct]冂古')
    const c0OnT = await compose(withDi(touchingDi), '⿳亠丷⿵[@c0]冂古')
    expect(ctOnT.origins).toEqual(['glyph 啇'])
    expect(ctOnT.d).toBe(bareT.d)
    expect(c0OnT.origins).toEqual(['glyph 啇'])
    expect(c0OnT.d).not.toBe(bareT.d)

    // Detached native 啇: [@c0] preserves bare glyph 啇 untouched; [@ct] adjusts only inner 古 in place.
    const bareD = await compose(withDi(detachedDi), '啇')
    const c0OnD = await compose(withDi(detachedDi), '⿳亠丷⿵[@c0]冂古')
    const ctOnD = await compose(withDi(detachedDi), '⿳亠丷⿵[@ct]冂古')
    expect(c0OnD.origins).toEqual(['glyph 啇'])
    expect(c0OnD.d).toBe(bareD.d)
    expect(ctOnD.origins).toEqual(['glyph 啇'])
    expect(ctOnD.d).not.toBe(bareD.d)
  })
})
