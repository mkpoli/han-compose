import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'

const rectContour = (x0, y0, x1, y1) => {
  const pts = new Float64Array([x0, y0, x1, y0, x1, y1, x0, y1])
  return { light: pts, heavy: new Float64Array(pts), ops: ['M', 'L', 'L', 'L'] }
}

it('enclosedRoomShare and keptRoom inherit 辶 room for ⻌, ⻍, and ⻎ under ⿺ (hosted and glyph-drawn)', () => {
  const share = [0.26, 0.14, 0.99, 1.03]
  const fake = Object.create(Composer.prototype)
  fake.rooms = { '⿺\t辶': share }
  const hosted = [{ origin: 'learned 遮', target: [40, -70, 960, 810] }]
  const box = [200, 100, 900, 800]
  const expected = fake.keptRoom('⿺', '辶', hosted, box)
  expect(expected).not.toBeNull()
  for (const ch of ['⻌', '⻍', '⻎']) {
    expect(fake.enclosedRoomShare('⿺', ch)).toEqual(share)
    expect(fake.keptRoom('⿺', ch, hosted, box)).toEqual(expected)
    expect(fake.keptRoom('⿺', ch, [{ origin: `glyph ${ch}`, target: [40, -70, 960, 810] }], box)).toEqual(expected)
    expect(fake.enclosedRoomShare('⿰', ch)).toBeUndefined()
    expect(fake.keptRoom('⿰', ch, hosted, box)).toBeNull()
  }
})

it('chuoVariantGlyph synthesizes native strokes for fangsong and regular and preloads 辶/建/廴', () => {
  for (const ch of ['⻌', '⻍', '⻎']) {
    const sources = designedSources(['⿺', ch, '庶'], 'regular')
    expect(sources).toContain('辶')
    expect(sources).toContain('建')
    expect(sources).toContain('廴')
  }

  const gChuo = {
    contours: [rectContour(150, 580, 285, 700), rectContour(86, -18, 920, 507)],
    box: [86, -18, 920, 700],
  }
  const gYin = {
    contours: [rectContour(83, 16, 945, 699)],
    box: [83, 16, 945, 699],
  }
  const gJian = {
    contours: [rectContour(49, -63, 950, 633), rectContour(343, 85, 903, 801)],
    box: [49, -63, 950, 801],
  }
  for (const [fontStyle, ownVariant] of /** @type {const} */ ([['fangsong', false], ['regular', true]])) {
    const fake = Object.create(Composer.prototype)
    fake.fontStyle = fontStyle
    fake.excluded = () => false
    fake.own = ch => (ch === '辶' || ch === '建' || ch === '廴') ? true : ownVariant
    fake.glyph = ch => ch === '辶' ? gChuo : ch === '建' ? gJian : ch === '廴' ? gYin : null
    const p2ecc = fake.chuoVariantGlyph('⻌')
    const p2ecd = fake.chuoVariantGlyph('⻍')
    const p2ece = fake.chuoVariantGlyph('⻎')
    expect(p2ecc).toBe(gChuo)
    expect(p2ecd?.contours.length).toBe(3)
    expect(p2ece?.contours.length).toBe(2)
    expect(pointsBox(p2ecd.contours[0].light)[1]).toBeGreaterThan(pointsBox(p2ecd.contours[1].light)[3])
    // Falls back cleanly to standalone 廴 when 建 is excluded.
    fake.excluded = ch => ch === '建'
    expect(fake.chuoVariantGlyph('⻎')?.contours.length).toBe(2)
  }

  // Pen Writing keeps its own ⻌/⻍, and synthesizes double-bend ⻎ from ⻌ + 建/廴.
  const pen = Object.create(Composer.prototype)
  pen.fontStyle = 'pen-writing'
  pen.excluded = () => false
  pen.own = () => true
  pen.glyph = ch => (ch === '⻌' || ch === '辶') ? gChuo : ch === '建' ? gJian : ch === '廴' ? gYin : null
  expect(pen.chuoVariantGlyph('⻌')).toBeNull()
  expect(pen.chuoVariantGlyph('⻍')).toBeNull()
  expect(pen.chuoVariantGlyph('⻎')?.contours.length).toBe(2)

  // Left-crossing overshoot peninsula on 建's 廴 contour is trimmed off cleanly.
  const pts = new Float64Array([
    220, 180,  // M entry
    120, 200,  // L left overshoot out
    80, 210,   // L leftmost tip (x < bx0 + 0.10*bw, y in [0.20, 0.48]*bh)
    150, 225,  // L return
    235, 210,  // L exit on stem
    260, 600,  // L top of bend
    950, -50,  // L bottom-right sweep
    50, -60,   // L bottom-left tip
  ])
  const ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1]]
  const gJianCross = {
    contours: [{ light: pts, heavy: new Float64Array(pts), ops }, rectContour(343, 85, 903, 801)],
    box: [50, -60, 950, 801],
  }
  pen.glyph = ch => (ch === '⻌' || ch === '辶') ? gChuo : ch === '建' ? gJianCross : ch === '廴' ? gYin : null
  const trimmed = pen.chuoVariantGlyph('⻎')
  expect(trimmed?.contours.length).toBe(2)
  // The leftmost overshoot vertex (80, 210) is excised so the body has fewer ops than the raw 建 contour.
  expect(trimmed.contours[1].ops.length).toBeLessThan(ops.length)

  // Native faces like serif keep their own glyphs instead of synthesizing.
  const serif = Object.create(Composer.prototype)
  serif.fontStyle = 'serif'
  serif.excluded = () => false
  serif.own = () => true
  serif.glyph = () => gChuo
  for (const ch of ['⻌', '⻍', '⻎']) {
    expect(serif.chuoVariantGlyph(ch)).toBeNull()
  }
})
