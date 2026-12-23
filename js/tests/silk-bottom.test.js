import { expect, test } from 'bun:test'
import clipper from 'clipper-lib'
import { composerPreview } from '../src/index.js'
import { placed, rings, svgPath } from '../src/geometry.js'
import { silkBottomFamily } from '../src/silk-catalogue.js'
import { resolveSilkBottomForm, silkBottomForms } from '../src/silk-forms.js'
import { selectSilkBottom, silkOccurrences } from '../src/silk-occurrences.js'
import { silkBottomOutline, silkBottomPart } from '../src/silk-part.js'
import { yaoPart } from '../src/u26201-part.js'
import { chooseVariation, realizeVariation, variationExpression } from '../src/variation-expression.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { selectYao, yaoOccurrences } from '../src/yao-occurrences.js'
import { collapseYaoHost, collectYaoHosts, containsSilkBottomVariant, replaceYaoInPart } from '../src/yao-surgical.js'
import { constants } from './fixtures/small-export.js'

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

test('silkBottomForms and silkBottomFamily register cleanly in the variation catalogue', () => {
  expect(silkBottomForms.map(f => f.id)).toEqual(['small', 'straight', 'dots'])
  for (const form of silkBottomForms) {
    expect(resolveSilkBottomForm(form.id)).toBe(form)
    expect(resolveSilkBottomForm(form.text)).toBe(form)
  }
  expect(resolveSilkBottomForm('unknown')).toBeUndefined()
  expect(containsSilkBottomVariant('紅')).toBe(false)
  expect(containsSilkBottomVariant('⿰⿱幺&VR-7CF9-01;工')).toBe(true)

  const registry = createVariationRegistry([silkBottomFamily])
  expect(registry.familiesFor('糹').map(f => f.id)).toEqual(['VR/7CF9'])
  expect(registry.familiesFor('糸').map(f => f.id)).toEqual(['VR/7CF9'])
  const family = registry.familiesFor('糹')[0]
  expect(family?.forms.map(f => f.text)).toEqual(['⿱幺&VR-7CF9-01;', '⿱幺&VR-7CF9-02;', '⿱幺&VR-7CF9-03;'])
  expect(realizeVariation(chooseVariation(registry, variationExpression('⿰糹工'), [0], 'VR/7CF9', 'small'))).toBe('⿰⿱幺&VR-7CF9-01;工')
})

test('face-native silkBottomPart and silkBottomOutline draw valid distinct outlines for all 6 faces', () => {
  for (const face of FACES) {
    const paths = {}
    for (const form of silkBottomForms) {
      const part = silkBottomPart(form.id, face)
      expect(part.contours.length).toBeGreaterThanOrEqual(3)
      const d = svgPath([placed(part, part.box, constants.face, 0, '')])
      expect(d.startsWith('M')).toBe(true)
      expect(d.includes('NaN')).toBe(false)
      expect(d.includes('undefined')).toBe(false)
      const outline = silkBottomOutline(form.id, face)
      expect(outline.viewBox).toBe('0 0 1000 1000')
      expect(outline.d.startsWith('M')).toBe(true)
      paths[form.id] = d
    }
    expect(paths.small).not.toBe(paths.straight)
    expect(paths.small).not.toBe(paths.dots)
    expect(paths.straight).not.toBe(paths.dots)
  }
})

test('silkOccurrences and selectSilkBottom handle standalone, compound, and multi-site hosts and commute with selectYao', () => {
  expect(silkOccurrences('糹')).toEqual([{ path: [1], text: '⿲丶丶丶', defaultBottom: '⿲丶丶丶', form: null }])
  expect(silkOccurrences('⿱幺{86}')).toEqual([{ path: [1], text: '{86}', defaultBottom: '{86}', form: null }])
  expect(silkOccurrences('糸')).toEqual([{ path: [1], text: '小', defaultBottom: '小', form: null }])
  expect(silkOccurrences('紅')).toEqual([{ path: [0, 1], text: '⿲丶丶丶', defaultBottom: '⿲丶丶丶', form: null }])
  expect(silkOccurrences('絲').map(s => s.path)).toEqual([[0, 1], [1, 1]])
  expect(silkOccurrences('緊').map(s => s.path)).toEqual([[1, 1]])
  expect(silkOccurrences('素').map(s => s.path)).toEqual([[1, 1]])
  expect(silkOccurrences('木')).toEqual([])

  const hongSmall = selectSilkBottom('紅', [0, 1], 'small')
  expect(hongSmall).toBe('⿰⿱幺&VR-7CF9-01;工')
  expect(silkOccurrences(hongSmall)[0].form).toBe('small')
  // Resetting to null restores the documented default bottom (⿲丶丶丶 for left-side 糹, 小 for 糸/緊/素).
  expect(selectSilkBottom(hongSmall, [0, 1], null)).toBe('⿰⿱幺⿲丶丶丶工')
  expect(selectSilkBottom(selectSilkBottom('糸', [1], 'small'), [1], null)).toBe('⿱幺小')
  expect(selectSilkBottom(selectSilkBottom('緊', [1, 1], 'small'), [1, 1], null)).toBe('⿱臤⿱幺小')
  expect(selectSilkBottom(selectSilkBottom('素', [1, 1], 'small'), [1, 1], null)).toBe('⿱龶⿱幺小')

  // Commutativity with selectYao on both 糹 and 糸 hosts.
  for (const ch of ['紅', '絲', '緊', '糸', '糹']) {
    const yaoPath = yaoOccurrences(ch)[0].path
    const botPath = silkOccurrences(ch)[0].path
    const a = selectSilkBottom(selectYao(ch, yaoPath, 'returning'), botPath, 'straight')
    const b = selectYao(selectSilkBottom(ch, botPath, 'straight'), yaoPath, 'returning')
    expect(a).toBe(b)
  }
})

test('collapseYaoHost and collectYaoHosts recover bottom-only and combined edits on 糹 and 糸 hosts', () => {
  for (const ch of ['糹', '糸', '紅', '絲', '緊', '素', '變', '戀']) {
    const sites = silkOccurrences(ch)
    for (const [idx, site] of sites.entries()) {
      const edited = selectSilkBottom(ch, site.path, 'straight')
      const collapsed = collapseYaoHost(edited)
      expect(collapsed).not.toBeNull()
      expect(collapsed.host).toBe(ch === '糹' ? '糸' : ch)
      expect(collapsed.edits).toEqual([])
      expect(collapsed.bottomEdits).toEqual([{ index: idx, path: site.path, formId: 'straight' }])
      expect(collectYaoHosts(edited)).toContain(ch)
    }
  }
  expect(collapseYaoHost(selectSilkBottom('糸', [1], 'dots'))?.host).toBe('糹')
  expect(collapseYaoHost(selectSilkBottom('糹', [1], 'small'))?.host).toBe('糸')
  // VR/5E7A 幺-only hosts that depend on exact 糹 vs 糸 distinction must not regress.
  for (const ch of ['𦹴', '𧑿']) {
    for (const site of yaoOccurrences(ch)) {
      const edited = selectYao(ch, site.path, 'returning')
      expect(collapseYaoHost(edited)?.host).toBe(ch)
    }
  }
  const combined = selectSilkBottom(selectYao('紅', [0, 0], 'returning'), [0, 1], 'small')
  const col = collapseYaoHost(combined)
  expect(col).toEqual({
    host: '紅',
    paths: [[0, 0]],
    edits: [{ index: 0, path: [0, 0], formId: 'returning' }],
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'small' }],
  })
})

test('surgical bottom replacement swaps only the lower part and combines cleanly with 幺 edits', () => {
  const rect = (x0, y0, x1, y1) => ({
    ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
    light: [x0, y0, x1, y0, x1, y1, x0, y1],
    heavy: [x0, y0, x1, y0, x1, y1, x0, y1],
  })
  const mapPart = (part, toBox) => {
    const [fx0, fy0, fx1, fy1] = part.box
    const [tx0, ty0, tx1, ty1] = toBox
    const sx = (tx1 - tx0) / (fx1 - fx0), sy = (ty1 - ty0) / (fy1 - fy0)
    return part.contours.map(c => {
      const light = c.light.map((v, i) => i % 2 === 0 ? tx0 + (v - fx0) * sx : ty0 + (v - fy0) * sy)
      return { ops: c.ops, light, heavy: light }
    })
  }
  // Synthetic 紅 with separate 幺, 3 lower dots, and right-side 工.
  const yao = yaoPart('folded')
  const gong = [rect(540, 680, 920, 740), rect(700, 80, 760, 700), rect(500, 40, 950, 100)]
  const dots = [rect(100, 20, 155, 210), rect(220, 40, 275, 220), rect(340, 50, 395, 225)]
  const syntheticHong = {
    contours: [...mapPart(yao, [90, 290, 410, 790]), ...dots, ...gong],
    box: [90, 20, 950, 790],
  }
  const small = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [], constants.face, true, {
    fontStyle: 'serif',
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'small' }],
  })
  const straight = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [], constants.face, true, {
    fontStyle: 'serif',
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'straight' }],
  })
  const retSmall = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [{ index: 0, path: [0, 0], formId: 'returning' }], constants.face, true, {
    fontStyle: 'serif',
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'small' }],
  })
  expect(small).toHaveLength(1)
  expect(straight).toHaveLength(1)
  expect(retSmall).toHaveLength(1)
  const dotsKeep = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [], constants.face, true, {
    fontStyle: 'serif',
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'dots' }],
  })
  expect(dotsKeep).toHaveLength(1)
  expect(dotsKeep[0].origin).toBe('glyph 紅')
  expect(dotsKeep[0].part).toBe(syntheticHong)
  const dSmall = svgPath(small), dStraight = svgPath(straight), dRetSmall = svgPath(retSmall)
  expect(dSmall).not.toBe(dStraight)
  expect(dSmall).not.toBe(dRetSmall)

  // Synthetic stem-fused 紅 (幺 unioned with a vertical stem of 小, like Pen Kai).
  const S = 100
  const yaoRings = rings(mapPart(yao, [90, 310, 410, 790]), mapPart(yao, [90, 310, 410, 790]).map(c => c.light), 6)
  const cpr = new clipper.Clipper()
  for (const r of yaoRings) {
    const p = []
    for (let i = 0; i < r.length; i += 2) p.push({ X: Math.round(r[i] * S), Y: Math.round(r[i + 1] * S) })
    cpr.AddPath(p, clipper.PolyType.ptSubject, true)
  }
  cpr.AddPath([
    { X: 225 * S, Y: 20 * S }, { X: 275 * S, Y: 20 * S },
    { X: 275 * S, Y: 380 * S }, { X: 225 * S, Y: 380 * S },
  ], clipper.PolyType.ptSubject, true)
  const merged = []
  cpr.Execute(clipper.ClipType.ctUnion, merged, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  const fusedContours = merged.map(poly => {
    const light = poly.flatMap(pt => [pt.X / S, pt.Y / S])
    const ops = [['M', 1, false], ...Array.from({ length: poly.length - 1 }, () => ['L', 1, false])]
    return { ops, light, heavy: light }
  })
  const fusedHong = {
    contours: [...fusedContours, rect(100, 60, 155, 220), rect(340, 60, 395, 220), ...gong],
    box: [90, 20, 950, 790],
  }
  const fusedDots = replaceYaoInPart(fusedHong, '紅', [[0, 0]], [], constants.face, true, {
    fontStyle: 'pen-writing',
    bottomEdits: [{ index: 0, path: [0, 1], formId: 'dots' }],
  })
  expect(fusedDots).toHaveLength(1)
  expect(svgPath(fusedDots).startsWith('M')).toBe(true)
})

test('composerPreview renders standalone VR/7CF9 tokens without network fetches', async () => {
  for (const face of FACES) {
    const preview = composerPreview({ base: '', separate: true, fontStyle: face })
    for (const form of silkBottomForms) {
      const res = await preview(form.text)
      expect(res.missing).toEqual([])
      expect(res.d.startsWith('M')).toBe(true)
    }
  }
})
