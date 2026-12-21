import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { measureEdgeProtrusion, protrusionClearanceGain } from '../src/enclosure-protrusion.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { makePart, placed } from '../src/geometry.js'
import { character, files, shards } from './fixtures/small-export.js'

const cliff = [[340, 730, 940, 800], [340, 0, 410, 800]]
const earth = [[130, 200, 200, 830], [40, 530, 290, 600], [30, 150, 300, 220]]
function sourceOf(missing = '') {
  const input = { ...files, ...shards('g', [
    ['𡉃', { ...character('𡉃', [...earth, ...cliff]), s: '⿰土厂' }],
    ['𬑹', { ...character('𬑹', [...earth, ...cliff]), s: '⿰石厂' }],
    ['土', character('土', earth)], ['石', character('石', earth)],
    ['厂', character('厂', cliff)],
    ['申', character('申', [[160, 260, 230, 720], [770, 260, 840, 720],
      [160, 650, 840, 720], [160, 455, 840, 525], [160, 260, 840, 330], [465, 0, 535, 860]])],
    ['二', character('二', [[180, 560, 820, 630], [80, 120, 920, 190]])],
    ['灬', character('灬', [[100, 0, 200, 160], [350, 0, 450, 160], [600, 0, 700, 160], [850, 0, 950, 160]])],
  ].filter(([key]) => key !== missing)) }
  return createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
}

describe('cliff frames with a left neighbour', () => {
  it('checks a nested stem overlay against its nearest enclosure', async () => {
    const source = sourceOf(), sequence = '⿸厂⿸厂⿻[:-1]申二'
    await compose(source, sequence)
    const composer = new Composer(source.store())
    const parts = composer.node(composer.parse(sequence), composer.face)
    const frames = parts.filter(p => p.origin === 'glyph 厂')
    const body = parts.find(p => p.origin === 'glyph 申')
    expect(frames).toHaveLength(2)
    expect(body.stemOverlay.overlay.frame).toBe(frames[1].stemOverlayFrame)
    expect(body.stemOverlay.overlay.frame).not.toBe(frames[0].stemOverlayFrame)
  })

  for (const fontStyle of ['sans', 'serif', 'fangsong']) {
    it(`gives named and explicit frames the row's opening in ${fontStyle}`, async () => {
      const source = sourceOf(), inner = '⿳⿻[:-1]申二灬土'
      const expected = await compose(source, '⿰土⿸厂' + inner, { fontStyle })
      for (const outer of ['𡉃', '⿰土厂']) {
        const drawing = await compose(source, '⿸' + outer + inner, { fontStyle })
        expect(drawing.d).toBe(expected.d)
        expect(drawing.origins).not.toContain('glyph 𡉃')
      }
    })
  }

  it('keeps encoded frames together and explicit frame leaves editable, including nested neighbours', async () => {
    const source = sourceOf()
    for (const [outer, left, count] of [['𡉃', '土', 1], ['𬑹', '石', 1], ['⿰土厂', '土', 2], ['⿰⿱土石厂', '⿱土石', 3]]) {
      for (const inner of ['木', '⿱木⬚']) {
        const text = '⿸' + outer + inner
        const drawing = await compose(source, text, { separate: true })
        const expected = await compose(source, '⿰' + left + '⿸厂' + inner, { separate: true })
        expect(drawing.d).toBe(expected.d)
        const leaves = await sketch(source, text)
        expect(leaves).toHaveLength(count + (inner === '木' ? 1 : 2))
        const groups = groupParts(drawing.parts, leaves)
        expect(groups).not.toBeNull()
        expect(groups).toHaveLength(count + 1)
        if (count === 1) expect(groups[0].parts).toHaveLength(2)
      }
    }
  })

  it('leaves other corners and enclosure directions unchanged', async () => {
    const source = sourceOf()
    await source.ready()
    const composer = new Composer(source.store())
    for (const text of ['⿵⿰土厂木', '⿴⿰土厂木', '⿸⿰土广木', '⿸⿱土厂木']) {
      expect(composer.splitEnclosure(composer.parse(text))).toBeNull()
    }
  })

  it('uses the complete frame when a subset export lacks its separate components', async () => {
    for (const missing of ['土', '厂']) {
      const source = sourceOf(missing)
      const drawing = await compose(source, '⿸𡉃木')
      expect(drawing.origins).toContain('glyph 𡉃')
      expect(drawing.origins).toContain('glyph 木')
    }
  })

  it('measures narrow top protrusions and computes monotonic optical clearance gain', () => {
    const rectPart = boxes => makePart(boxes.map(([x0, y0, x1, y1]) => ({
      ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
      light: [x0, y0, x1, y0, x1, y1, x0, y1],
      heavy: [x0, y0, x1, y0, x1, y1, x0, y1],
    })))
    const flat = rectPart([[160, 40, 840, 760]])
    const protruded = rectPart([[160, 40, 840, 620], [465, 620, 535, 860]])
    const flatM = measureEdgeProtrusion([placed(flat, flat.box, flat.box, 0, 'flat')], flat.box, 'T')
    const protM = measureEdgeProtrusion([placed(protruded, protruded.box, protruded.box, 0, 'prot')], protruded.box, 'T')
    expect(flatM.depth).toBe(0)
    expect(protrusionClearanceGain(flatM.depth, flatM.spanFrac, 70)).toBe(0)
    expect(protM.depth).toBeGreaterThan(200)
    expect(protM.spanFrac).toBeLessThan(0.2)
    expect(protrusionClearanceGain(protM.depth, protM.spanFrac, 70)).toBeGreaterThan(10)
    expect(protrusionClearanceGain(protM.depth, protM.spanFrac, 70)).toBeLessThanOrEqual(0.26 * 70 + 1e-6)
  })
})
