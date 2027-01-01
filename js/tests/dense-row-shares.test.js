import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { makePart, pathMask } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'
import { exportSource } from './parity/parity.js'

const DENSE = ['⿳', ['⿲', '糹', '言', '糹'], ['⿲', '長', '馬', '長'], '心']
/** Usual extents along the row or stack by side, in a face 1000 by 1000. @type {Record<string, number>} */
const USUAL = { '⿰0月': 320, '⿰1戈': 480, '⿰1見': 600, '⿱1心': 350 }
/** Ink of each part. @type {Record<string, number>} */
const INK = { 月: 3, 戈: 3, 心: 3, 言: 5, 見: 6, 糹: 5, 長: 7, 馬: 8, 龍: 14 }
/** @param {any} tree @returns {number} */
const ink = tree => Array.isArray(tree) ? tree.slice(1).reduce((n, kid) => n + ink(kid), 0) : INK[tree] ?? 3
const self = {
  face: [0, 0, 1000, 1000],
  ink,
  layoutKey: (/** @type {string} */ op, /** @type {number} */ side, /** @type {any} */ kid) => `${op}${side}${kid}`,
  slot: (/** @type {string} */ op, /** @type {number} */ side) => op + side,
  rec: (/** @type {string} */ key) => {
    if (!USUAL[key]) return null
    return { u: { [key.slice(0, 2)]: [key[0] === '⿰' ? [0, 0, USUAL[key], 1000] : [0, 0, 1000, USUAL[key]]] } }
  },
}
const shares = (/** @type {any[]} */ ...kids) => Composer.prototype.sideShares.call(self, kids)

describe('a row of single parts and a dense one', () => {
  it('gives 月 less than its usual width and the dense part the rest', () => {
    const [moon, dense] = shares('月', DENSE)
    expect(moon).toBeCloseTo(0.272)
    expect(moon + dense).toBeCloseTo(1)
  })
  it('gives a part less the more strokes stand beside it', () => {
    const [seen] = shares('見', DENSE), [dragon] = shares('龍', DENSE)
    expect(seen).toBeLessThan(dragon)
    expect(dragon).toBeLessThan(0.5)
  })
  it('leaves the dense part more than half of three columns', () => {
    const [moon, dense, halberd] = shares('月', DENSE, '戈')
    expect(dense).toBeCloseTo(0.62)
    expect(moon).toBeLessThan(halberd)
    const [left, middle] = shares('月', '月', DENSE)
    expect(middle).toBeCloseTo(left)
  })
  it('leaves other rows alone', () => {
    expect(shares('月', ['⿱', '口', '心'])).toBeNull()
    expect(shares(DENSE, DENSE)).toBeNull()
    expect(shares(['⿱', '口', '心'], DENSE)).toBeNull()
  })
})

describe('a stack of rows and a single part', () => {
  const stack = (/** @type {any[]} */ ...kids) => Composer.prototype.stackShares.call(self, kids)

  it('gives 心 a quarter at the foot and the rows the rest by their ink', () => {
    const [upper, lower, heart] = /** @type {number[]} */ (stack(DENSE[1], DENSE[2], '心'))
    expect(heart).toBeCloseTo(0.25)
    expect(upper).toBeLessThan(lower)
    expect(upper).toBeGreaterThan(0.3)
    expect(upper + lower + heart).toBeCloseTo(1)
  })
  it('leaves stacks without a row of three, or without a single part at an end, alone', () => {
    expect(stack(['⿰', '口', '口'], '心')).toBeNull()
    expect(stack(DENSE[1], DENSE[2])).toBeNull()
  })
})

describe('the strokes of a crowded drawing', () => {
  /** A part of `n` bars, `thick` high at rest and half as thick again at weight 1. */
  const bars = (/** @type {number} */ n, /** @type {number} */ thick) => {
    const bar = (/** @type {number} */ y, /** @type {number} */ t) => [0, y - t / 2, 1000, y - t / 2, 1000, y + t / 2, 0, y + t / 2]
    const contours = Array.from({ length: n }, (_, i) => {
      const y = (i + 0.5) * 1000 / n
      return { light: bar(y, thick), heavy: bar(y, thick * 1.5), ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['Z', 0]] }
    })
    const box = [0, 0, 1000, 1000]
    return /** @type {any} */ ({ part: makePart(contours, box), source: box, target: box, weight: [0, 0] })
  }
  const opened = (/** @type {any[]} */ ...parts) => {
    Composer.prototype.open.call({ fontStyle: 'sans' }, [[], parts.map(([p, base]) => [p, base, 0.5])])
    return parts.map(([p]) => p.weight[1])
  }

  it('thins a part whose bars leave less white than the font’s own dense characters', () => {
    const [weight] = opened([bars(6, 130), 130])
    expect(weight).toBeLessThan(-0.3)
    expect(weight).toBeGreaterThanOrEqual(-0.6)
  })
  it('bounds positive growth even when three strokes cannot trigger the four-crossing check', () => {
    const block = bars(3, 90)
    block.weight[1] = 3
    const [weight] = opened([block, 90])
    expect(weight).toBeGreaterThan(0)
    expect(90 * (1 + weight * 0.5)).toBeLessThanOrEqual(160)
  })
  it('preserves a six-unit hairline next to crowded bars', () => {
    const p = bars(6, 130)
    const thin = p.part.contours[0]
    thin.light = [0, 80, 1000, 80, 1000, 86, 0, 86]
    thin.heavy = [0, 35, 1000, 35, 1000, 131, 0, 131]
    const [weight] = opened([p, 130])
    expect(6 + 90 * weight).toBeGreaterThan(3.5)
  })
  it('thins a part whose bars have run together', () => {
    const [weight] = opened([bars(6, 170), 170])
    expect(weight).toBeLessThan(-0.3)
  })
  it('brings an open part beside it down as well', () => {
    const [crowded, open] = opened([bars(6, 130), 130], [bars(2, 130), 130])
    expect(crowded).toBeLessThan(0)
    expect(open).toBeLessThan(0)
    expect(open).toBeGreaterThanOrEqual(crowded)
  })
  it('leaves parts with room between their strokes alone', () => {
    expect(opened([bars(6, 60), 60], [bars(3, 60), 60])).toEqual([0, 0])
    expect(opened([bars(6, 60), 60], [bars(2, 120), 120])).toEqual([0, 0])
  })
})

describe('eligibility of the whole cell layout', () => {
  const records = Object.entries(INK).map(([ch, n]) => [ch, character(ch,
    Array.from({ length: n }, (_, i) => [0, 150 * i, 900, 150 * i + 130]))])
  const input = { ...files, ...shards('g', records) }
  const cells = async (/** @type {string} */ seq) => {
    const source = createSource(async name => input[name] ? new Blob([input[name]]).arrayBuffer() : null)
    await compose(source, seq, { layout: 'cells' })
    const composer = new Composer(source.store())
    const tree = composer.parse(seq)
    let opened = false
    const open = composer.open.bind(composer)
    composer.open = drawn => { opened = true; open(drawn) }
    const draw = () => composer.cellLayout(tree).map(p => [p.target, p.weight])
    const result = draw()
    composer.measuringCells = true
    return { result, ordinary: draw(), opened }
  }

  it('preserves nested stack and row shares when a sibling is blank', async () => {
    const { result, ordinary } = await cells('⿱⬚⿳⿲糹言糹⿲長馬長心')
    expect(result).toEqual(ordinary)
  })
  it('keeps ordinary side shares for an explicit grid below eight leaves', async () => {
    const { result, ordinary } = await cells('⿰月⿱⿲糹言糹⿲長馬長')
    expect(result).toEqual(ordinary)
  })
  it('excludes eight six-bar parts with a blank and opens the complete grid', async () => {
    const rows = '⿳⿲見見見⿲見見見⿲見見'
    const partial = await cells(rows + '⬚')
    expect(partial.opened).toBe(false)
    expect(partial.result).toEqual(partial.ordinary)
    expect((await cells(rows + '見')).opened).toBe(true)
  })
})

describe('the gaps between dense cells', () => {
  const core = '⿳⿲糹言糹⿲長馬長心'
  const forest = '⿴囗⿳⿲木木木⿲木木木⿲木木木'
  const faces = {
    sans: 'sans-c66fb03-siblings-b1b061e', serif: 'serif-bdfd736-siblings-b1b061e',
    woodblock: 'woodblock-bb67056', fangsong: 'fangsong-bb67056', regular: 'regular-bb67056', 'pen-writing': 'pen-writing-bb67056',
  }
  for (const [fontStyle, folder] of Object.entries(faces)) {
    const dir = join(process.env.HOME ?? '', 'projects/Philology/exports/f7', folder)
    it.if(existsSync(join(dir, 'manifest.json')))(`keeps nine trees and the bars of 馬 apart in ${fontStyle}`, async () => {
      const source = exportSource(dir)
      for (const seq of [forest, '⿰月' + core, '⿲月' + core + '戈']) {
        const { parts, d } = await compose(source, seq, { fontStyle })
        expect(parts.length).toBe([...seq].filter(ch => !'⿰⿱⿲⿳⿴'.includes(ch)).length)
        const ink = (/** @type {string} */ path) => pathMask(path, 512).reduce((n, bit) => n + bit, 0)
        const pixels = ink(d)
        expect(parts.reduce((sum, p) => sum + ink(p.d), 0)).toBe(pixels)
        expect(pixels / 512 ** 2).toBeGreaterThan(0.16)
        expect(pixels / 512 ** 2).toBeLessThan(0.34)
        if (seq === forest) {
          const centres = parts.slice(1).map(p => p.box[0] + p.box[2] / 2)
          for (let i = 3; i < centres.length; i++) expect(centres[i]).toBeCloseTo(centres[i % 3], 2)
        }
      }
    })
  }
})
