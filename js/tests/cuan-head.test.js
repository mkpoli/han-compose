import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { partOf, pathMask, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { files, shards } from './fixtures/small-export.js'
// Noto Serif CJK JP 2.003, SIL OFL 1.1, export bdfd736.
import serif from './fixtures/serif-cuan.json' with { type: 'json' }

const head = ['⿱', ['⿴', '𦥑', '同'], '冖']
const full = ['⿱', head, '𤍾']
const region = [0, -120, 1000, 880]

it('loads the 爨 donor and keeps the three written leaves of its crown (#517)', async () => {
  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    expect(designedSources(head, style)).toContain('爨')
  }
  const data = { ...files, ...shards('g', [['爨', { G: serif }]]) }
  const src = createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
  const opts = { fontStyle: 'serif', separate: true }
  const boxes = await sketch(src, '⿱⿴𦥑同冖', opts)
  const drawn = await compose(src, '⿱⿴𦥑同冖', opts)
  expect(drawn.origins).toEqual(['爨 𦥑', '爨 同', '爨 冖'])
  expect(boxes.map(p => p.box)).toEqual(drawn.parts.map(p => p.box))
  const c = new Composer(src.store(), opts)
  const groups = c.cuanParts(full, c.C.face, true)
  expect(groups).toHaveLength(4)
  const glyph = partOf(serif)
  const whole = pathMask(svgPath([{
    ...groups[0], part: glyph, source: glyph.box, target: glyph.box,
  }]), 512)
  expect(pathMask(svgPath(groups), 512).every((pixel, i) => pixel === whole[i])).toBe(true)
})

it('omits the joins to the lower body when drawing the Pen crown alone', () => {
  const manifest = { composer: { font_sha256: { 'KureedoFull-Regular.ttf': '737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6' } } }
  const c = { fontStyle: 'pen-writing', data: { manifest }, excluded: ch => ch === '𤍾', glyphRecord: () => null }
  const pieces = Composer.prototype.cuanParts.call(c, head, region, true)
  expect(pieces[2].part.contours).toHaveLength(1)
  expect(Composer.prototype.cuanParts.call(c, full, region, true)).toBeNull()
  expect(Composer.prototype.cuanParts.call({ ...c, excluded: ch => ch === '爨' }, head, region, true)).toBeNull()
})

it('draws UCV 321 同 variants inside the 爨 crown and rewrites ⿵冂〒 to ⿵冂⿱一丅', async () => {
  const variants = [
    ['⿱', ['⿴', '𦥑', ['⿵', '冂', ['⿱', '一', '口']]], '冖'],
    ['⿱', ['⿴', '𦥑', ['⿵', '冂', ['⿱', '一', 'コ']]], '冖'],
    ['⿱', ['⿴', '𦥑', ['⿵', '冂', '〒']], '冖'],
    ['⿱', ['⿴', '𦥑', ['⿵', '冂', ['⿱', '一', '丅']]], '冖'],
  ]
  for (const tree of variants) {
    expect(designedSources(tree, 'serif')).toContain('爨')
  }
  const postal = ['⿵', '冂', '〒']
  expect(designedSources(postal, 'serif')).toContain('一')
  expect(designedSources(postal, 'serif')).toContain('丅')

  const data = { ...files, ...shards('g', [['爨', { G: serif }]]) }
  const src = createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
  const opts = { fontStyle: 'serif', separate: true }
  // Serif's native 爨 crown is 一コ, so 一コ reuses the native cut while 一口 and 〒 compose into its box.
  const nativeVariant = await compose(src, '⿱⿴𦥑⿵冂⿱一コ冖', opts)
  expect(nativeVariant.origins).toEqual(['爨 𦥑', '爨 同', '爨 冖'])

  const c = new Composer(src.store(), opts)
  const composedCalls = []
  c.node = (tree, box) => {
    composedCalls.push({ tree, box })
    return [{ origin: 'mock', box }]
  }
  const yiKou = c.cuanParts(variants[0], region, true)
  expect(yiKou.map(p => p.origin)).toEqual(['爨 𦥑', 'mock', '爨 冖'])
  expect(composedCalls[0].tree).toEqual(['⿵', '冂', ['⿱', '一', '口']])

  const postalHead = c.cuanParts(variants[2], region, true)
  expect(postalHead.map(p => p.origin)).toEqual(['爨 𦥑', 'mock', '爨 冖'])
  expect(composedCalls[1].tree).toEqual(['⿵', '冂', ['⿱', '一', '丅']])

  const stub = {
    repeatedGrid: () => null,
    splitEnclosure: () => null,
    forced: () => false,
    excluded: () => false,
    own: ch => ch === '一' || ch === '丅',
    ruleOn: () => false,
  }
  expect(Composer.prototype.respelled.call(stub, postal)).toEqual(['⿵', '冂', ['⿱', '一', '丅']])
  expect(Composer.prototype.respelled.call({ ...stub, forced: ch => ch === '〒' }, postal)).toEqual(postal)
  expect(Composer.prototype.respelled.call({ ...stub, excluded: ch => ch === '丅' }, postal)).toEqual(postal)
})
