import { expect, it } from 'bun:test'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { componentParts, isGroupedForm } from '../src/component-forms.js'
import { makePart, mapped } from '../src/geometry.js'
import { specimenParts } from '../src/specimen-parts.js'
import { files } from './fixtures/small-export.js'

const ids = '⿺辶⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心'
const source = () => createSource(async name => {
  const file = files[name]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

for (const fontStyle of ['sans', 'serif']) {
  it(`${fontStyle} keeps biang's native enclosure and eleven editable leaves`, async () => {
    expect(isGroupedForm(ids, fontStyle)).toBe(true)
    const auto = await compose(source(), ids, { fontStyle, separate: true })
    const composed = await compose(source(), ids, { fontStyle, layout: 'composed' })
    expect(auto.cells).toBeUndefined()
    expect(auto.parts).toHaveLength(11)
    expect(auto.d).toBe(composed.d)
    expect(auto.approximate).toEqual([])
    expect(auto.missing).toEqual([])
    expect(auto.d).not.toMatch(/NaN|Infinity/)
    const [walk, cave, moon, thread, long, speech, horse, rightThread, rightLong, knife, heart] = componentParts(ids, undefined, fontStyle)
    // 辶 runs under the whole interior, rather than occupying a narrow left cell.
    expect(walk.target[2] - walk.target[0]).toBeGreaterThan(900)
    expect(walk.target[1]).toBeLessThan(heart.target[1])
    expect(cave.target[3]).toBeGreaterThan(knife.target[3])
    expect(thread.target[1]).toBeGreaterThan(long.target[3] - 30)
    expect(rightThread.target[1]).toBeGreaterThan(rightLong.target[3] - 30)
    expect(speech.target[1]).toBeGreaterThan(horse.target[3] - 30)
    expect(moon.target[0]).toBeLessThan(thread.target[0])
    expect(knife.target[0]).toBeGreaterThan(rightLong.target[2] - 30)
    for (const part of auto.parts) expect(part.origin).toContain('Noto')
  })

  it(`${fontStyle} preserves native grouped placement when nested`, async () => {
    const result = await compose(source(), `⿰木${ids}`, { fontStyle, separate: true })
    expect(result.parts).toHaveLength(12)
    expect(result.cells).toBeUndefined()
    expect(result.d).not.toMatch(/NaN|Infinity/)
  })
}

it('does not substitute Noto biang outlines for Kaisho', () => {
  expect(isGroupedForm(ids, 'pen-writing')).toBe(false)
  expect(componentParts(ids, undefined, 'pen-writing')).toBeNull()
})

it('emboldens interior FangSong and Regular biang components and thins 辶 with growthDirection awareness', () => {
  const tree = ['⿺', '辶', ['⿳', '穴', ['⿰', '月', ['⿰', ['⿲', ['⿱', '幺', '長'], ['⿱', '言', '馬'], ['⿱', '幺', '長']], '刂']], '心']]
  const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node
  const face = [50, -80, 950, 840]
  const samplePart = inward => makePart([{
    ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
    light: Float64Array.from([200, 200, 800, 200, 800, 800, 200, 800]),
    heavy: Float64Array.from(inward
      ? [260, 260, 740, 260, 740, 740, 260, 740]
      : [140, 140, 860, 140, 860, 860, 140, 860]),
  }], [0, 0, 1000, 1000])

  for (const fontStyle of ['fangsong', 'regular']) {
    const draw = (inward, activeFace = face, region = activeFace) => specimenParts({
      fontStyle,
      C: { face },
      face: activeFace,
      excluded: () => false,
      glyph: () => samplePart(inward),
      glyphRecord: () => null,
    }, tree, region, keyOf)
    const outward = draw(false)
    const inward = draw(true)
    const customFace = [100, -120, 900, 800]
    const custom = draw(false, customFace)
    outward.forEach((part, i) => expect(custom[i].target).toEqual(mapped(part.target, face, customFace)))
    expect(outward).toHaveLength(11)
    expect(outward.every(p => p.fixed === true)).toBe(true)
    // 辶 is thinned relative to the interior; all ten interior parts are emboldened.
    expect(outward[0].weight[0]).toBeLessThan(0)
    expect(outward[0].weight[1]).toBeLessThan(0)
    for (const p of outward.slice(1)) {
      expect(p.weight[0]).toBeGreaterThan(0.3)
      expect(p.weight[1]).toBeGreaterThan(0.4)
    }
    inward.forEach((p, i) => {
      expect(p.weight).toEqual(outward[i].weight.map(v => -v))
      expect(p.target).toEqual(outward[i].target)
    })
  }
})

it('reuses biang interior as ten fixed parts and keeps explicit leaves editable', async () => {
  const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node
  const interiorA = ['⿳', '穴', ['⿲', '月', ['⿱', '𮘎', ['⿰', '長', '𮪉']], '刂'], '心']
  const interiorB = ['⿳', '穴', ['⿰', '月', ['⿰', ['⿲', ['⿱', '幺', '長'], ['⿱', '言', '馬'], ['⿱', '幺', '長']], '刂']], '心']
  const interiorC = ['⿳', '穴', ['⿲', '月', ['⿱', ['⿲', '幺', '言', '幺'], ['⿲', '長', '馬', '長']], '刂'], '心']
  const region = [280, 40, 700, 840]
  const samplePart = makePart([{
    ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
    light: Float64Array.from([200, 200, 800, 200, 800, 800, 200, 800]),
    heavy: Float64Array.from([140, 140, 860, 140, 860, 860, 140, 860]),
  }], [0, 0, 1000, 1000])

  for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular']) {
    for (const [tree, expectedLen] of [[interiorA, 7], [interiorB, 10], [interiorC, 10]]) {
      const parts = specimenParts({
        fontStyle,
        exclude: new Set(),
        excluded: () => false,
        glyph: () => samplePart,
        glyphRecord: () => null,
      }, tree, region, keyOf)
      expect(parts).toHaveLength(expectedLen)
      expect(parts.every(p => p.fixed === true)).toBe(true)
      const xs = parts.flatMap(p => [p.target[0], p.target[2]])
      const ys = parts.flatMap(p => [p.target[1], p.target[3]])
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(region[0] - 25)
      expect(Math.max(...xs)).toBeLessThanOrEqual(region[2] + 25)
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan((region[2] - region[0]) * 0.9)
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan((region[3] - region[1]) * 0.9)
    }
    const excluded = specimenParts({
      fontStyle,
      exclude: new Set(['𰻞']),
      excluded: ch => ch === '𰻞',
      glyph: () => samplePart,
      glyphRecord: () => null,
    }, interiorA, region, keyOf)
    expect(excluded).toBeNull()
  }

  // Explicit 10-leaf interior keeps all ten leaves individually editable.
  const explicit = '⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心'
  const drawing = await compose(source(), explicit, { fontStyle: 'sans', separate: true })
  const leaves = await sketch(source(), explicit, { fontStyle: 'sans' })
  expect(drawing.parts).toHaveLength(10)
  expect(leaves).toHaveLength(10)
  expect(groupParts(drawing.parts, leaves)).toHaveLength(10)
})
