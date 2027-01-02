import { expect, test } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { fill, groupRings, partOf, placed, pointsBox, union } from '../src/geometry.js'
import { fitHand } from '../src/hand-frames.js'
import faces from './fixtures/hand-frames.json' with { type: 'json' }

// The primary records from the six web exports are shared with test_hand_frames.py.
const bounds = parts => union(groupRings(parts, 32).map(pointsBox))
const mask = parts => fill(groupRings(parts, 32), 192, bounds(parts))
const draw = glyph => placed(glyph, glyph.box, glyph.box, 0, 'glyph')
const hosts = [['月', '有'], ['冂', '冇'], ['巾', '布'], ['工', '左'], ['口', '右'], [['⿰', '丨', '子'], '存']]

function expectBarClearance(frame, held) {
  for (let x = 100; x < 180; x++) {
    const col = Array.from({ length: 192 }, (_, y) => y * 192 + x)
    const roof = col.findIndex(i => held[i])
    if (roof >= 0) expect(roof - col.findLastIndex(i => frame[i])).toBeGreaterThan(3)
  }
}

for (const [style, records] of Object.entries(faces)) {
  const composer = { fontStyle: style, exclude: new Set(), glyphRecord: ch => records[ch] }
  const original = () => [draw(partOf(records.有)), draw(partOf(records.用))]
  test(style + ' reconstructs native 𠂇 joints on separate layers', () => {
    for (const [inner, host] of hosts) {
      const tree = ['⿸', '𠂇', inner], parts = original(), before = bounds(parts)
      expect([...designedSources(tree, style)]).toContain(host)
      fitHand(composer, tree, parts)
      expect(parts.map(p => p.leaf)).toEqual(host === '存' ? [0, 1, 2] : [0, 1])
      expect(parts.map(p => p.origin)).toEqual(Array(host === '存' ? 3 : 2).fill('cut ' + host))
      bounds(parts).forEach((v, i) => expect(v).toBeCloseTo(before[i], 5))
      const native = mask([draw(partOf(records[host]))]), actual = mask(parts)
      expect(native.reduce((n, ink, i) => n + Number(ink !== actual[i]), 0)).toBeLessThan(16)
    }
  })
  test(style + ' fits both hands to primary components at the original size', () => {
    for (const hand of ['𠂇', '龵']) for (const inner of '用口日田目月冂巾工且角土木寸子') {
      const tree = ['⿸', hand, inner], parts = original(), before = bounds(parts)
      const sources = designedSources(tree, style)
      fitHand(composer, tree, parts)
      expect(parts.map(p => p.leaf)).toEqual([0, 1])
      for (const p of parts) {
        expect(p.origin).toStartWith('cut ')
        expect([...sources]).toContain(p.origin.slice(4))
        expect(p.part.contours.every(c => !c.foreign && !c.kindred)).toBe(true)
      }
      bounds(parts).forEach((v, i) => expect(v).toBeCloseTo(before[i], 5))
    }
  })
  test(style + ' joins upright corners to the sweep without touching the bar', () => {
    const cases = [['𠂇', '且'], ...Array.from('用月且日田口巾冂𠘨', inner => ['龵', inner])]
    for (const [hand, inner] of cases) {
      const parts = original(), box = bounds(parts)
      fitHand(composer, ['⿸', hand, inner], parts)
      const [frame, held] = parts.map(p => fill(groupRings([p], 32), 192, box))
      const joint = []
      held.forEach((ink, i) => { if (ink && frame[i]) joint.push(i) })
      expect(joint.length).toBeGreaterThan(8)
      expect(joint.every(i => i % 192 < 96)).toBe(true)
      // Woodblock 日 and 田 share the projecting corner of native 看.
      if ('且巾𠘨'.includes(inner)) {
        for (const row of new Set(joint.map(i => i - i % 192))) {
          const firstInk = layer => layer.subarray(row, row + 192).findIndex(Boolean)
          expect(firstInk(held)).toBeGreaterThanOrEqual(firstInk(frame))
        }
      }
      expectBarClearance(frame, held)
    }
  })
  test(style + ' places 用, open and flat components under the hand', () => {
    for (const inner of '用𠘨且角日土火') {
      const tree = ['⿸', '𠂇', inner], parts = original()
      fitHand(composer, tree, parts)
      expect(parts[0].origin).toBe('cut ' + (inner === '日' ? '右' : inner === '𠘨' ? '冇' : '有'))
      expect(parts[1].origin).toMatch(/^cut /)
      const [x, y, right, top] = bounds(parts), box = bounds(parts.slice(1))
      expect(box[2] - box[0]).toBeGreaterThan((right - x) * 0.38)
      expect(box[3] - y).toBeLessThan((top - y) * 0.76)
      const frame = fill(groupRings(parts.slice(0, 1)), 192, bounds(parts))
      const held = fill(groupRings(parts.slice(1)), 192, bounds(parts))
      if (inner === '角') expect(held.some((ink, i) => ink && frame[i])).toBe(false)
      expectBarClearance(frame, held)
    }
  })
}

test('exclusion, other fonts and changed outlines cannot supply the hand', () => {
  const records = faces.regular
  for (const [exclude, ch, record] of [[['有']], [[], '用', { ...records.用, v: 0 }], [[], '有', records.右]]) {
    const parts = [draw(partOf(records.右)), draw(partOf(records.用))]
    fitHand({ fontStyle: 'regular', exclude: new Set(exclude), glyphRecord: k => k === ch ? record : records[k] }, ['⿸', '𠂇', '用'], parts)
    expect(parts.map(p => p.origin)).toEqual(['glyph', 'glyph'])
  }
})
