import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { drawnContours, partOf, placed, pointsBox, union } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

const glyph = (box, ...flat) => ({
  G: {
    b: box,
    p: flat.map(points => [`M${'L'.repeat(points.length / 2 - 1)}`,
      Buffer.from(Int16Array.from(points.map(v => Math.round(v * 4))).buffer).toString('base64'),
      Buffer.from(Int16Array.from(points, () => 0).buffer).toString('base64')]),
  },
})

describe('additional ⿵ frames', () => {
  const frame = glyph([50, 0, 950, 850],
    [50, 0, 130, 0, 130, 850, 50, 850],
    [870, 0, 950, 0, 950, 850, 870, 850],
    [50, 770, 950, 770, 950, 850, 50, 850])
  const person = glyph([100, 50, 900, 750],
    [100, 50, 470, 750, 550, 750, 230, 50],
    [490, 550, 900, 50, 770, 50, 450, 450])
  const mouth = glyph([100, 100, 900, 800],
    [100, 100, 180, 100, 180, 800, 100, 800],
    [820, 100, 900, 100, 900, 800, 820, 800],
    [100, 720, 900, 720, 900, 800, 100, 800],
    [100, 100, 900, 100, 900, 180, 100, 180])
  const bar = glyph([50, 400, 950, 470], [50, 400, 950, 400, 950, 470, 50, 470])
  const dot = glyph([350, 350, 650, 650], [350, 650, 650, 450, 600, 350, 350, 550])
  const dan = glyph([50, 0, 950, 850],
    [50, 0, 130, 0, 130, 850, 50, 850],
    [870, 0, 950, 0, 950, 850, 870, 850],
    [50, 770, 950, 770, 950, 850, 50, 850],
    [50, 420, 950, 420, 950, 490, 50, 490],
    [350, 700, 550, 600, 510, 540, 350, 640])
  const records = { 冂: frame, 内: { ...frame, G: { ...frame.G, p: [...frame.G.p, ...person.G.p] } },
    人: person, 口: mouth, 一: bar, 丶: dot, 丹: dan, 冇: frame, 几: frame, '㇒': person }
  for (const record of Object.values(records)) record.ink = 100000
  const make = (fontStyle = 'sans', options = {}, extra = {}) => new Composer({
    manifest: { constants, spelled: [], style: fontStyle }, layout: null,
    rec: key => extra[key] ?? records[key] ?? null, hosts: () => [], places: () => [],
  }, { fontStyle, separate: true, ...options })
  const ink = parts => union(parts.flatMap(p => drawnContours(p).map(pointsBox)))

  for (const face of ['sans', 'serif', 'fangsong', 'regular', 'woodblock']) {
    it(`${face}: shares a filled frame between its two inner components`, () => {
      const composer = make(face)
      for (const [outer, shell, top, incoming] of [
        ['内', '冂', '人', '人'], ['冈', '冂', '㐅', '古'], ['夙', '𠘨', '歹', '玉'], ['𦉪', '冂', '儿', '十'],
        ['風', '𠘨', '䖝', '口'], ['风', '𠘨', '乂', '口'],
      ]) {
        const node = ['⿵', outer, incoming]
        expect(composer.respelled(node)).toEqual(['⿵', shell, ['⿱', top, incoming]])
        for (const excluded of [shell, top]) expect(make(face, { exclude: [excluded] }).respelled(node)).toBe(node)
      }
      expect(composer.respelled(['⿵', '風', ['⿱', '風', '臣']])).toEqual(['⿵', '𠘨', ['⿱', '䖝', ['⿱', '風', '臣']]])
      for (const outer of ['乃', '冇', '凢', '丹', '𠆢', '人', '网']) {
        const node = ['⿵', outer, '口']
        expect(composer.respelled(node)).toBe(node)
      }
    })

    it(`${face}: gives both people useful size while preserving the original ink extent`, () => {
      const before = make(face, { disableRules: ['top-enclosure-layout'] }).compose('⿵内人')
      const after = make(face).compose('⿵内人')
      expect(after).toHaveLength(3)
      expect(after.map(p => p.leaf)).toEqual([0, 0, 1])
      for (const person of after.slice(1)) {
        expect(person.target[2] - person.target[0]).toBeGreaterThan(350)
        expect(person.target[3] - person.target[1]).toBeGreaterThan(200)
      }
      ink(after).forEach((value, i) => expect(value).toBeCloseTo(ink(before)[i], 5))
    })
  }

  it('regroups an explicitly nested filled frame and respects excluded leaves', () => {
    const node = ['⿵', ['⿵', '冂', ['⿰', '人', '人']], '口']
    expect(make().respelled(node)).toEqual(['⿵', '冂', ['⿱', ['⿰', '人', '人'], '口']])
    expect(make('sans', { exclude: ['人'] }).respelled(node)).toBe(node)
  })

  it('seats a bar across 冇’s opening without thickening it into a slab', () => {
    const [outer, inner] = make().compose('⿵冇一')
    expect(inner.target[2] - inner.target[0]).toBeGreaterThan(0.6 * (outer.target[2] - outer.target[0]))
    expect(inner.target[3] - inner.target[1]).toBeLessThan(0.15 * (outer.target[3] - outer.target[1]))
    expect(inner.target[0]).toBeGreaterThan(outer.target[0])
    expect(inner.target[2]).toBeLessThan(outer.target[2])
  })

  it('keeps 丹’s new dot below its crossbar at the size of its existing dot', () => {
    const composer = make()
    const outer = [placed(partOf(dan.G), dan.G.b, dan.G.b, 0, 'glyph 丹')]
    const [inner] = composer.topFrameInner('⿵', ['丹', '丶'], outer, dan.G.b)
    expect(inner.target[3]).toBeLessThan(420)
    expect(inner.target[2] - inner.target[0]).toBeLessThanOrEqual(200)
    expect(inner.target[3] - inner.target[1]).toBeLessThanOrEqual(160)
    expect(inner.target[2] - inner.target[0]).toBeGreaterThan(150)
  })

  it('joins a missing 凢’s slash to a full-height 几 instead of halving the frame', () => {
    const parts = make('fangsong').enclosing('⿵', ['凢', '口'], [0, 0, 1000, 1000])
    expect(parts.map(p => p.origin)).toEqual(['glyph ㇒', 'glyph 几'])
    const [slash, frame] = parts.map(p => p.target)
    expect(frame[3] - frame[1]).toBeGreaterThan(750)
    expect(slash[1]).toBeLessThan(frame[3])
    expect(slash[3]).toBeGreaterThan(frame[3])
    expect(slash[3] - slash[1]).toBeLessThan(300)
  })

  it('retains a native 凢 and honours exclusions in the synthesized frame', () => {
    expect(make('regular', {}, { 凢: frame }).enclosing('⿵', ['凢', '口'], [0, 0, 1000, 1000])
      .map(p => p.origin)).toEqual(['glyph 凢'])
    expect(() => make('fangsong', { exclude: ['㇒'] }).enclosing('⿵', ['凢', '口'], [0, 0, 1000, 1000])).toThrow()
  })

  it('preserves loose mark placement when restoring the body’s ink extent', () => {
    const before = make('sans', { disableRules: ['top-enclosure-layout'] }, { 'ˊ': dot }).compose('⿵内人', 'ˊ')
    const after = make('sans', {}, { 'ˊ': dot }).compose('⿵内人', 'ˊ')
    const marks = parts => parts.filter(p => p.origin.startsWith('mark ')).map(p => p.target)
    expect(marks(after)).toHaveLength(1)
    expect(marks(after)).toEqual(marks(before))
  })
})

/** Minimal 戊-like frame: top bar, left sweep, diagonal across the middle-right so the lower-left
 *  pocket is narrower than half the cell width, plus empty space on the far right below the bar. */
const wuRecord = glyph([40, -80, 960, 840],
  [180, 620, 960, 620, 960, 700, 180, 700],
  [120, -80, 200, -80, 200, 700, 120, 700],
  [540, -80, 620, -80, 620, 840, 540, 840],
)

/** Simple 𠃌-like hook glyph (top bar + right vertical). */
const gouRecord = glyph([100, 0, 900, 800],
  [100, 700, 900, 700, 900, 800, 100, 800],
  [800, 0, 900, 0, 900, 800, 800, 800],
)

const flatRoofRecord = glyph([40, 440, 960, 840],
  [40, 440, 500, 840, 560, 780, 120, 440],
  [960, 440, 500, 840, 440, 780, 880, 440],
)

describe('⿵ enclosing frames with narrow pockets', () => {
  it('does not treat a character with full-height ⿵ host cuts as a roof', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '戊' ? wuRecord : key === '𠃌' ? gouRecord : null),
      hosts: (key, place) => (key === '戊' && place === '⿵0'
        ? [{ h: '咸', op: '⿵', i: 0, k: [0, 1, 2], b: [40, -80, 960, 840], ok: true }]
        : []),
      places: () => [],
    })
    expect(composer.roof('戊', composer.face)).toBe(false)
    const parts = composer.compose('⿵戊𠃌')
    const [outer, inner] = parts.map(p => p.target)
    // Encloses 𠃌 inside 戊 rather than stacking 戊 above 𠃌.
    expect(inner[3]).toBeLessThan(outer[3])
    expect(inner[1]).toBeGreaterThanOrEqual(outer[1])
  })

  it('still treats a character whose only ⿵ host cuts are flat roofs as a roof', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '𠆢' ? flatRoofRecord : key === '一' ? glyph([100, 400, 900, 480], [100, 400, 900, 400, 900, 480, 100, 480]) : null),
      hosts: (key, place) => (key === '𠆢' && place === '⿵0'
        ? [{ h: '𢁰', op: '⿵', i: 0, k: [0, 1], b: [40, 440, 960, 840], ok: true }]
        : []),
      places: () => [],
    })
    expect(composer.roof('𠆢', composer.face)).toBe(true)
  })

  it('treats only chevron roofs (入, 人, 𠆢, 八) as ⿵ roofs and keeps narrow-pocket frames even without host cuts', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '戊' ? wuRecord : null),
      hosts: () => [],
      places: () => [],
    })
    for (const roof of ['入', '人', '𠆢', '八']) expect(composer.roof(roof)).toBe(true)
    for (const frame of ['戊', '戌', '几', '齊', '齐', '网', '乃', '内', '冇', '冈', '夙', '冂', '門']) {
      expect(composer.roof(frame)).toBe(false)
    }
  })

  it('keeps fit() inside the target room instead of jumping to an open pocket on the opposite side', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: () => null,
      hosts: () => [],
      places: () => [],
    })
    const region = [0, -120, 1000, 880]
    const wuPart = partOf(wuRecord.G)
    const gouPart = partOf(gouRecord.G)
    const outer = [placed(wuPart, wuPart.box, wuPart.box, 1000, 'learned 戌')]
    // Target room is the lower-left pocket between x=200 and x=540.
    // Place 𠃌 slightly too wide for scale=1.0 so it must shrink inside the pocket rather than jump to x>620.
    const room = [200, 40, 540, 560]
    const inner = [placed(gouPart, gouPart.box, [180, 40, 560, 560], 1000, 'glyph 𠃌')]
    const fitted = composer.fit(outer, inner, region, 60, constants, { room, anchor: [370, 300] })
    expect(fitted).toBe(true)
    const [x0, , x1] = inner[0].target
    expect(x0).toBeGreaterThanOrEqual(160)
    expect(x1).toBeLessThanOrEqual(580)
  })

  it('falls back to unbounded fit() when the target room has no collision-free placement', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: () => null,
      hosts: () => [],
      places: () => [],
    })
    const region = [0, -120, 1000, 880]
    const wuPart = partOf(wuRecord.G)
    const gouPart = partOf(gouRecord.G)
    const outer = [placed(wuPart, wuPart.box, wuPart.box, 1000, 'learned 戌')]
    const blockedRoom = [130, 100, 190, 500]
    const inner = [placed(gouPart, gouPart.box, [130, 100, 190, 500], 1000, 'glyph 𠃌')]
    expect(composer.fit(outer, inner, region, 60, constants, { room: blockedRoom, anchor: [160, 300] })).toBe(true)
  })

  it('splits 7-contour native 成 for ⿵戊𠃌 unless excluded, and joins 𠃌 flush to 戊 left sweep otherwise', () => {
    const cheng7 = glyph([40, -80, 960, 840],
      // contours 0, 1: 𠃌 inside lower-left pocket
      [180, 380, 440, 380, 440, 440, 180, 440],
      [380, 80, 440, 80, 440, 440, 380, 440],
      // contours 2..6: 戊
      [680, 680, 880, 680, 880, 820, 680, 820],
      [400, -70, 880, 500, 840, 520, 380, -50],
      [180, 600, 950, 600, 950, 670, 180, 670],
      [40, -80, 200, -80, 200, 670, 40, 670],
      [540, -70, 960, -70, 620, 840, 540, 840],
    )
    const data = {
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '成' ? cheng7 : key === '戊' ? wuRecord : key === '𠃌' ? gouRecord : null),
      hosts: (key, place) => (key === '戊' && place === '⿵0'
        ? [{ h: '咸', op: '⿵', i: 0, k: [0, 1, 2], b: [40, -80, 960, 840], ok: true }]
        : []),
      places: () => [],
    }
    const split = new Composer(data, { separate: true }).compose('⿵戊𠃌')
    expect(split.map(p => p.origin)).toEqual(['成 戊', '成 𠃌'])

    const excluded = new Composer(data, { separate: true, exclude: ['成'] }).compose('⿵戊𠃌')
    expect(excluded.map(p => p.origin)).not.toEqual(['成 戊', '成 𠃌'])
    const [outer, inner] = excluded.map(p => p.target)
    // Inner 𠃌 connects to 戊's left sweep and stays in the mid-lower pocket.
    expect(inner[0]).toBeLessThan(outer[0] + 0.25 * (outer[2] - outer[0]))
    expect(inner[2]).toBeLessThan(outer[0] + 0.5 * (outer[2] - outer[0]))
    expect(inner[3]).toBeLessThan(outer[1] + 0.6 * (outer[3] - outer[1]))
  })

  it('uses ENCLOSURE_FORMS[⿵] before ownParts standalone fallback when host cuts are absent', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '齐' ? wuRecord : key === '示' ? gouRecord : null),
      hosts: () => [],
      places: () => [],
    }, { fontStyle: 'fangsong', separate: true })
    // With no matching digest for 斎, enclosureForm returns null cleanly without throwing.
    expect(composer.enclosureForm('⿵', '齐')).toBeNull()
  })

  it('filters out the fused Woodblock 齋 host cut for 齊', () => {
    const composer = new Composer({
      manifest: { constants, spelled: [], style: 'woodblock' },
      layout: null,
      rec: () => null,
      hosts: (key, place) => (key === '齊' && place === '⿵0'
        ? [
          { h: '齋', op: '⿵', i: 0, k: [1, 3, 5, 6, 7], b: [45, -116, 956, 885], ok: true },
          { h: '齎', op: '⿵', i: 0, k: [3, 4, 7, 8, 9], b: [46, -125, 968, 889], ok: true },
        ]
        : []),
      places: () => [],
    }, { fontStyle: 'woodblock' })
    expect(composer.hostsOf('齊', '⿵0').map(h => h.h)).toEqual(['齎'])
  })

  it('caps the vertical band of 一 in a two-part roof stack so shares() does not stretch it into a slab', () => {
    const bar = { ...glyph([500, 510, 800, 570], [500, 510, 800, 510, 800, 570, 500, 570]), ink: 18000 }
    const roof = { ...flatRoofRecord, ink: 50000 }
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (key === '入' ? roof : key === '一' ? bar : null),
      hosts: () => [],
      places: () => [],
    })
    const [top, bottom] = composer.compose('⿵入一').map(p => p.target)
    const barH = bottom[3] - bottom[1]
    const totalH = top[3] - bottom[1]
    expect(barH).toBeLessThan(0.2 * totalH)
  })

  it('caps 一 vertical height to its donor stroke height in learned() vertical stacks', () => {
    const barDonor = {
      ...glyph([100, 100, 900, 860],
        [200, 300, 800, 300, 800, 860, 200, 860],
        [100, 100, 900, 100, 900, 190, 100, 190]),
      ink: 72000,
    }
    const bar = { ...glyph([100, 100, 900, 190], [100, 100, 900, 100, 900, 190, 100, 190]), ink: 72000 }
    const roof = { ...glyph([100, 260, 900, 860], [100, 260, 900, 260, 900, 860, 100, 860]), ink: 200000 }
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: {},
      rec: key => (key === '入' ? roof : key === '丕' ? barDonor : key === '一' ? bar : null),
      hosts: (key, place) => (key === '一' && place === 'B'
        ? [{ h: '丕', op: '⿱', i: 1, k: [1], b: [100, 100, 900, 190], g: 20, ok: true }]
        : []),
      places: () => [],
    }, { fontStyle: 'fangsong' })
    composer.learnedBoxes = () => [[80, 260, 920, 860], [80, 50, 920, 200]]
    const parts = composer.learned('⿱', ['入', '一'], [80, 50, 920, 860])
    expect(parts).not.toBeNull()
    expect(parts[1].origin).toBe('learned 丕')
    const barTarget = parts[1].target
    expect(barTarget[3] - barTarget[1]).toBeLessThanOrEqual(90.5)
  })

  it('skips simplified 门 host cuts on regular/kaisho so REGULAR_MEN seats the inner part', () => {
    const gate = { ...glyph([112, -67, 864, 790], [112, -67, 864, -67, 864, 790, 112, 790]), ink: 80000 }
    const makeComposer = (manifestStyle, fontStyle) => new Composer({
      manifest: { constants, spelled: [], style: manifestStyle },
      layout: null,
      rec: key => (key === '闸' ? gate : null),
      hosts: (key, place) => (key === '门' && place === '⿵0'
        ? [{ h: '闸', op: '⿵', i: 0, k: [0], b: [112, -67, 864, 790], ok: true }]
        : []),
      places: () => [],
    }, { fontStyle })
    expect(makeComposer('kaisho', 'regular').hostsOf('门', '⿵0')).toEqual([])
    expect(makeComposer('regular', 'regular').hostsOf('门', '⿵0')).toEqual([])
    expect(makeComposer('sans', 'sans').hostsOf('门', '⿵0').map(h => h.h)).toEqual(['闸'])
  })

  it('respells ⿵戌X into ⿵戊⿱一X unless 戊 or 一 is excluded', () => {
    const makeComposer = (exclude = []) => new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: () => null,
      hosts: () => [],
      places: () => [],
    }, { exclude })
    expect(makeComposer().respelled(['⿵', '戌', '女'])).toEqual(['⿵', '戊', ['⿱', '一', '女']])
    expect(makeComposer(['戊']).respelled(['⿵', '戌', '女'])).toEqual(['⿵', '戌', '女'])
    expect(makeComposer(['一']).respelled(['⿵', '戌', '女'])).toEqual(['⿵', '戌', '女'])
  })

  it('unwraps filled ⿵ characters via sequenceOf (e.g. ⿵咸心, ⿵威心) while keeping true ⿵ frames intact', () => {
    const sequences = { 咸: '⿵戊𠮛', 威: '⿵戌女', 网: '⿵冂⿰㐅㐅' }
    const composer = new Composer({
      manifest: { constants, spelled: [] },
      layout: null,
      rec: key => (sequences[key] ? { s: sequences[key] } : null),
      hosts: () => [],
      places: () => [],
    })
    expect(composer.respelled(['⿵', '咸', '心'])).toEqual(['⿵', '戊', ['⿱', '𠮛', '心']])
    expect(composer.respelled(['⿵', '威', '心'])).toEqual(['⿵', '戊', ['⿱', '一', ['⿱', '女', '心']]])
    expect(composer.respelled(['⿵', '网', '亡'])).toEqual(['⿵', '网', '亡'])
  })
})
