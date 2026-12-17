import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

function rectGlyph(boxes, v = 1) {
  const b = [
    Math.min(...boxes.map(x => x[0])),
    Math.min(...boxes.map(x => x[1])),
    Math.max(...boxes.map(x => x[2])),
    Math.max(...boxes.map(x => x[3])),
  ]
  const p = boxes.map(([x0, y0, x1, y1]) => {
    const pts = Int16Array.from([x0, y0, x1, y0, x1, y1, x0, y1].map(n => Math.round(n * 4)))
    const light = Buffer.from(pts.buffer).toString('base64')
    const zero = Buffer.from(new Int16Array(8).buffer).toString('base64')
    return ['MLLL', light, zero]
  })
  return { b, p, v }
}

function makeStore(records, hostsByKey) {
  return {
    manifest: { constants, style: 'sans', face: constants.face, stem: constants.stem, rooms: {} },
    missing: new Set(),
    layout: null,
    rec: key => records[key] ?? null,
    hosts: (key, place) => hostsByKey[`${key}:${place}`] ?? [],
    places: key => Object.keys(hostsByKey).filter(k => k.startsWith(`${key}:`)).map(k => k.split(':')[1]),
    identity: key => records[key] ?? null,
    kin: () => null,
  }
}

describe('nativeShapes fallback cut completeness', () => {
  const yiRoofAndBody = [
    [450, 740, 550, 820], // top dot of 宀
    [100, 620, 900, 700], // roof bar of 宀
    [100, 480, 170, 660], // left eave of 宀
    [830, 480, 900, 660], // right eave of 宀
    [220, 120, 300, 520], // left wall of 且
    [700, 120, 780, 520], // right wall of 且
    [220, 440, 780, 520], // top bar of 且
    [220, 280, 780, 360], // middle bar of 且
    [80, 20, 920, 100], // base bar of 且
  ]
  const qieOnly = yiRoofAndBody.slice(4)

  it('rejects a truncated fallback cut missing an outer subcomponent (宀) when a native cut exists', () => {
    const records = {
      '宜': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 4000 },
      '便': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 11000 },
      '𦈅': { G: rectGlyph(qieOnly, 0), o: qieOnly.length, ink: 14000 },
      '𱻅': { G: rectGlyph(yiRoofAndBody, 0), o: yiRoofAndBody.length, ink: 6000 },
      '萓': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 3600 },
    }
    const hostsB = [
      { h: '𦈅', op: '⿱', r: 0, k: qieOnly.map((_, i) => i), b: records['𦈅'].G.b, v: 0, j: 0, d: 1, wh: 0, si: 11500, ok: ['畾'] },
      { h: '𱻅', op: '⿱', r: 0, k: yiRoofAndBody.map((_, i) => i), b: records['𱻅'].G.b, v: 0, j: 0, d: 0, wh: 1, si: 6000, ok: ['罒'] },
      { h: '萓', op: '⿱', r: 1, k: yiRoofAndBody.map((_, i) => i), b: records['萓'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 3600, ok: ['艹'] },
    ]
    const composer = new Composer(makeStore(records, { '宜:B': hostsB }), { fontStyle: 'sans' })
    const ranked = composer.ranked('⿱', 1, '宜', ['便'], [50, -60, 950, 370], true)
    const names = ranked.map(([, chosen]) => chosen.record.h)
    expect(names).not.toContain('𦈅')
    expect(names).toContain('𱻅')
    expect(names).toContain('萓')
  })

  it('keeps an intact fallback cut whose strokes are merged into fewer contours', () => {
    // 4 adjacent vertical strips vs 1 merged rectangle covering the exact same ink region
    const fourStrips = [
      [100, 100, 300, 800],
      [300, 100, 500, 800],
      [500, 100, 700, 800],
      [700, 100, 900, 800],
    ]
    const mergedOne = [[100, 100, 900, 800]]
    const records = {
      '頁': { G: rectGlyph(fourStrips, 1), o: 4, ink: 4000 },
      '人': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 4000 },
      '鿓': { G: rectGlyph(fourStrips, 1), o: 4, ink: 4000 },
      '𩔒': { G: rectGlyph(mergedOne, 0), o: 1, ink: 4000 },
    }
    const hostsB = [
      { h: '𩔒', op: '⿱', r: 0, k: [0], b: records['𩔒'].G.b, v: 0, j: 0, d: 0, wh: 1, si: 4000, ok: ['人'] },
      { h: '鿓', op: '⿱', r: 1, k: [0, 1, 2, 3], b: records['鿓'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['人'] },
    ]
    const composer = new Composer(makeStore(records, { '頁:B': hostsB }), { fontStyle: 'sans' })
    const ranked = composer.ranked('⿱', 1, '頁', ['人'], [50, -60, 950, 400], true)
    expect(ranked.map(([, chosen]) => chosen.record.h)).toContain('𩔒')
    expect(ranked.map(([, chosen]) => chosen.record.h)).toContain('鿓')
  })

  it('rejects truncated fallback cuts identically for compound operands and their encoded glyph', () => {
    const records = {
      '林': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 4000 },
      '木': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 4000 },
      '⿰木木': { e: '林' },
      '森': { G: rectGlyph(qieOnly, 0), o: qieOnly.length, ink: 4000 },
      '彬': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 4000 },
    }
    const hostsB = [
      { h: '森', op: '⿱', r: 0, k: qieOnly.map((_, i) => i), b: records['森'].G.b, v: 0, j: 0, d: 0, wh: 1, si: 4000, ok: ['木'] },
      { h: '彬', op: '⿱', r: 1, k: yiRoofAndBody.map((_, i) => i), b: records['彬'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['木'] },
    ]
    const store = makeStore(records, { '林:B': hostsB, '⿰木木:B': hostsB })
    const composer = new Composer(store, { fontStyle: 'sans' })
    const single = composer.ranked('⿱', 1, '林', ['木'], [50, -60, 950, 400], true).map(([, c]) => c.record.h)
    const compound = composer.ranked('⿱', 1, ['⿰', '木', '木'], ['木'], [50, -60, 950, 400], true).map(([, c]) => c.record.h)
    expect(single).toEqual(['彬'])
    expect(compound).toEqual(['彬'])
  })

  it('rejects a fallback cut missing interior strokes inside the same bounding box', () => {
    // Keep only outer perimeter (first & last bars), drop all interior bars
    const shellOnly = [yiRoofAndBody[0], yiRoofAndBody[1], yiRoofAndBody[8]]
    const records = {
      '宜': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 4000 },
      '便': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 4000 },
      '𦈅': { G: rectGlyph(shellOnly, 0), o: shellOnly.length, ink: 4000 },
      '萓': { G: rectGlyph(yiRoofAndBody, 1), o: yiRoofAndBody.length, ink: 4000 },
    }
    const hostsB = [
      { h: '𦈅', op: '⿱', r: 0, k: [0, 1, 2], b: records['𦈅'].G.b, v: 0, j: 0, d: 0, wh: 1, si: 4000, ok: ['便'] },
      { h: '萓', op: '⿱', r: 1, k: yiRoofAndBody.map((_, i) => i), b: records['萓'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['便'] },
    ]
    const composer = new Composer(makeStore(records, { '宜:B': hostsB }), { fontStyle: 'sans' })
    const ranked = composer.ranked('⿱', 1, '宜', ['便'], [50, -60, 950, 400], true)
    expect(ranked.map(([, chosen]) => chosen.record.h)).toEqual(['萓'])
  })

  it('rejects an isolated truncated native cut missing the top stroke of 乎 (雽) in favor of intact cuts', () => {
    const huFull = [
      [100, 720, 880, 840], // top 丿
      [200, 440, 300, 580], // left dot
      [680, 440, 780, 580], // right dot
      [60, 300, 940, 380], // crossbar
      [460, 20, 540, 620], // vertical hook
    ]
    const huNoTopPie = huFull.slice(1)
    const records = {
      '乎': { G: rectGlyph(huFull, 1), o: huFull.length, ink: 4000 },
      '好': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 4000 },
      '雽': { G: rectGlyph(huNoTopPie, 1), o: huNoTopPie.length, ink: 3200 },
      '𥬏': { G: rectGlyph(huFull, 0), o: huFull.length, ink: 4000 },
    }
    const hostsB = [
      { h: '雽', op: '⿱', r: 0, k: huNoTopPie.map((_, i) => i), b: records['雽'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['雨'] },
      { h: '𥬏', op: '⿱', r: 1, k: huFull.map((_, i) => i), b: records['𥬏'].G.b, v: 0, j: 0, d: 0, wh: 1, si: 4000, ok: ['𥫗'] },
    ]
    const composer = new Composer(makeStore(records, { '乎:B': hostsB }), { fontStyle: 'sans' })
    const ranked = composer.ranked('⿱', 1, '乎', ['好'], [50, -60, 950, 400], true)
    expect(ranked.map(([, chosen]) => chosen.record.h)).toEqual(['𥬏'])
  })

  it('rejects a native cut missing interior strokes and continues to fallback places when none remain', () => {
    const full = [
      [100, 500, 880, 580], // top bar
      [200, 380, 800, 440], // upper interior bar
      [200, 260, 800, 320], // middle interior bar
      [200, 140, 800, 200], // lower interior bar
      [100, 20, 880, 100], // bottom bar
    ]
    const hollow = [full[0], full[4]]
    const records = {
      '乎': { G: rectGlyph(full, 1), o: full.length, ink: 4000 },
      '好': { G: rectGlyph([[100, 100, 900, 800]], 1), o: 1, ink: 4000 },
      '雽': { G: rectGlyph(hollow, 1), o: hollow.length, ink: 1600 },
      '苸': { G: rectGlyph(full, 1), o: full.length, ink: 4000 },
    }
    const hostsT = [
      { h: '雽', op: '⿱', r: 0, k: [0, 1], b: records['雽'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['好'] },
    ]
    const hostsB = [
      { h: '苸', op: '⿱', r: 0, k: full.map((_, i) => i), b: records['苸'].G.b, v: 1, j: 1, d: 0, wh: 1, si: 4000, ok: ['艹'] },
    ]
    const composer = new Composer(makeStore(records, { '乎:T': hostsT, '乎:B': hostsB }), { fontStyle: 'sans' })
    const ranked = composer.ranked('⿱', 0, '乎', ['好'], [50, 400, 950, 840], true)
    expect(ranked.map(([, chosen]) => chosen.record.h)).toEqual(['苸'])
  })
})
