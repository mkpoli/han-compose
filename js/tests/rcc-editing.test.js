import { expect, it } from 'bun:test'
import { Composer, keyOf, leafTexts } from '../src/compose.js'
import { numberRccLeaves, rccLeafBoxes } from '../src/rcc-forms.js'

it('preserves operand ownership through repeated records and intervening ordinary leaves', () => {
  const record = ['⿵', '巾', '１']
  const tree = ['⿲', record, '木', record]
  const group = () => {
    const rccGroup = { key: keyOf(record) }
    return [1, 0, 0].map((rccLeaf, i) => ({ rccGroup, rccLeaf, target: [i, i, i + 1, i + 2] }))
  }
  const a = group(), b = group()
  const parts = [...a, {}, ...b]
  numberRccLeaves(tree, parts, keyOf, leafTexts)
  expect(parts.map(p => p.leaf)).toEqual([1, 0, 0, 2, 4, 3, 3])
  expect(rccLeafBoxes(a, 2)).toEqual([[1, 1, 3, 4], [0, 0, 1, 2]])
})

it('keeps an operand drawn from several pieces one leaf', () => {
  const composer = Object.assign(Object.create(Composer.prototype), { separate: true, exclude: new Set(), fontStyle: 'sans' })
  Object.assign(composer, { reviewedParts: () => null, constructed: () => [{ origin: 'host 芹' }, { origin: 'host 奉' }] })
  expect(composer.node('𦬒', [0, 0, 1000, 1000]).map(p => p.sameLeaf)).toEqual([undefined, true])

  const group = { key: '⿵冂丄' }, parts = [{}, { sameLeaf: true }, {}, { rccGroup: group, rccLeaf: 0 }, { rccGroup: group, rccLeaf: 1 }]
  numberRccLeaves(['⿱', '𦬒', ['⿱', '木', ['⿵', '冂', '丄']]], parts, keyOf, leafTexts)
  expect(parts.map(p => p.leaf)).toEqual([0, 0, 1, 2, 3])
  // A grid drawn column by column has its owners told before.
  const grid = [{ leaf: 0 }, { leaf: 0, sameLeaf: true }, { leaf: 2 }, { leaf: 1 }, { rccGroup: group, rccLeaf: 0 }]
  numberRccLeaves(['⿲', '가', ['⿱', '口', '口'], ['⿵', '冂', '丄']], grid, keyOf, leafTexts)
  expect(grid.map(p => p.leaf)).toEqual([0, 0, 2, 1, 3])
  // A further piece follows the piece before it, though that one stands for two leaves or for none.
  const after = first => [first, { sameLeaf: true }, { rccGroup: group, rccLeaf: 0 }, { rccGroup: group, rccLeaf: 1 }]
  const wide = after({ leafSpan: 2 })
  numberRccLeaves(['⿱', ['㇯', '馬', '灬'], ['⿵', '冂', '丄']], wide, keyOf, leafTexts)
  expect(wide.map(p => p.leaf)).toEqual([0, 0, 2, 3])
  const none = [{ leafSpan: 0 }, { sameLeaf: true }, {}, { rccGroup: group, rccLeaf: 0 }]
  numberRccLeaves(['⿱', '木', ['⿵', '冂', '丄']], none, keyOf, leafTexts)
  expect(none.map(p => p.leaf)).toEqual([0, 0, 0, 1])
  // A group drawn inside an operand is not one the description writes.
  Object.assign(composer, { constructed: () => [{ rccGroup: group, rccLeaf: 0 }, { rccGroup: group, rccLeaf: 1 }, {}] })
  expect(composer.node('𦬒', [0, 0, 1000, 1000]).map(p => p.rccGroup)).toEqual([undefined, undefined, undefined])
})
