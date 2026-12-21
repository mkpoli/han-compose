import { expect, test } from 'bun:test'
import clipper from 'clipper-lib'
import { alignedYaoGroups, classifyDetachedYao5, collapseYaoHost, collectYaoHosts, decomposedYaoGroups, findYaoGroups, matchedYaoForTarget, replaceYaoInPart } from '../src/yao-surgical.js'
import decomposeCuts from '../src/yao-decompose-cuts.json' with { type: 'json' }
import { selectYao, yaoOccurrences } from '../src/yao-occurrences.js'
import { Composer } from '../src/compose.js'
import { fill, fitted, placed, pointsBox, rings, svgPath } from '../src/geometry.js'
import { yaoPart } from '../src/u26201-part.js'
import { constants, records } from './fixtures/small-export.js'
import sansHosts from './fixtures/sans-yao-hosts.json' with { type: 'json' }

test('Sans native folds bury the upper bar end inside the middle diagonal in every host', () => {
  for (const [host, source] of Object.entries(sansHosts.glyphs)) {
    const glyph = { ...source, contours: source.contours.map(c => ({ ...c, heavy: c.light })) }
    const paths = yaoOccurrences(host).map(s => s.path)
    const groups = alignedYaoGroups(glyph, host, paths.length, 'sans')
    expect(groups).not.toBeNull()
    for (const [index, group] of groups.entries()) {
      const cls = classifyDetachedYao5(glyph, group.indices, group.box)
      expect(cls).not.toBeNull()
      const mid = rings([cls.midDiag.c], [cls.midDiag.c.light], 32)[0]
      for (const formId of ['folded', 'folded-returning']) {
        const result = replaceYaoInPart(glyph, host, paths, [{ index, path: paths[index], formId }], glyph.box, false, { fontStyle: 'sans' })
        const contours = result[0].part.contours
        const upperBar = contours.at(formId === 'folded' ? -1 : -2)
        const flat = rings([upperBar], [upperBar.light], 32)[0]
        // At every sampled height, the copied bar must end within the diagonal.
        for (let i = 0; i < flat.length; i += 2) {
          const x = flat[i], y = flat[i + 1]
          const hits = []
          for (let j = 0; j < mid.length; j += 2) {
            const k = (j + 2) % mid.length
            if ((mid[j + 1] > y) === (mid[k + 1] > y)) continue
            hits.push(mid[j] + (y - mid[j + 1]) / (mid[k + 1] - mid[j + 1]) * (mid[k] - mid[j]))
          }
          expect(hits.length).toBeGreaterThanOrEqual(2)
          expect(x).toBeLessThanOrEqual(Math.max(...hits) - 1)
        }
      }
    }
  }
})

test('Sans returning hooks have consistent stroke-relative proportions, clearance and native bounds', () => {
  for (const [host, source] of Object.entries(sansHosts.glyphs)) {
    const glyph = { ...source, contours: source.contours.map(c => ({ ...c, heavy: c.light })) }
    const paths = yaoOccurrences(host).map(s => s.path)
    const groups = alignedYaoGroups(glyph, host, paths.length, 'sans')
    for (const [index, group] of groups.entries()) {
      const cls = classifyDetachedYao5(glyph, group.indices, group.box)
      const cap = cls.midDiag.c.light.slice(0, 4)
      const capWidth = Math.hypot(cap[2] - cap[0], cap[3] - cap[1])
      for (const formId of ['returning', 'folded-returning']) {
        const result = replaceYaoInPart(glyph, host, paths, [{ index, path: paths[index], formId }], glyph.box, false, { fontStyle: 'sans' })
        const contours = result[0].part.contours
        const hook = contours.at(-1)
        expect(hook.ops.map(op => op[0])).toEqual(['M', 'L', 'L', 'L'])
        const pts = Array.from({ length: 4 }, (_, i) => hook.light.slice(i * 2, i * 2 + 2))
        expect(pts).toContainEqual(cap.slice(2))
        expect(Math.max(...pts.map(p => p[0]))).toBe(cap[2])
        const lengths = pts.map((p, i) => Math.hypot(p[0] - pts[(i + 1) % 4][0], p[1] - pts[(i + 1) % 4][1]))
        const length = Math.max(...lengths)
        const area = Math.abs(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % 4][1] - p[1] * pts[(i + 1) % 4][0], 0)) / 2
        expect(length / capWidth).toBeGreaterThan(1.5)
        expect(length / capWidth).toBeLessThanOrEqual(1.951)
        expect(area / length / capWidth).toBeCloseTo(0.85, 5)
        const topMask = fill(rings([cls.topDiag.c], [cls.topDiag.c.light], 16), 256, group.box)
        const hookMask = fill(rings([hook], [hook.light], 16), 256, group.box)
        expect(topMask.some((v, i) => v && hookMask[i])).toBe(false)
        // The export may contain native TrueType quadratics; only the new hook
        // is polygonal, and no extra quadratic segments may be introduced.
        const quadratics = cs => cs.reduce((n, c) => n + c.ops.filter(op => op[0] === 'Q').length, 0)
        expect(quadratics(contours)).toBeLessThanOrEqual(quadratics(glyph.contours))
        const bounds = cs => {
          const boxes = cs.map(c => pointsBox(c.light))
          return [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]
        }
        expect(bounds(contours)).toEqual(bounds(glyph.contours))
        const kept = glyph.contours.filter((_, i) => !group.indices.includes(i))
        for (const c of [...kept, cls.bar.c, cls.dot.c, cls.midDiag.c]) expect(contours).toContain(c)
      }
    }
  }
})

test('collapseYaoHost recovers single-site, multi-site, and numbered-ancestor hosts', () => {
  for (const ch of ['紅', '幼', '玄', '繁', '絲', '幽', '機', '慈', '樂', '繼', '斷', '牽', '後']) {
    const sites = yaoOccurrences(ch)
    for (const [idx, site] of sites.entries()) {
      const edited = selectYao(ch, site.path, 'returning')
      const collapsed = collapseYaoHost(edited)
      expect(collapsed).not.toBeNull()
      expect(collapsed.host).toBe(ch)
      expect(collapsed.edits).toEqual([{ index: idx, path: site.path, formId: 'returning' }])
      expect(collectYaoHosts(edited)).toContain(ch)
    }
  }
  // Entity-spelled numbered operands (&X-00086;) collapse identically to {86}.
  const silk = selectYao('紅', yaoOccurrences('紅')[0].path, 'folded').replace('{86}', '&X-00086;')
  expect(collapseYaoHost(silk)?.host).toBe('紅')
  // Plain unedited characters and IDS without 幺 variants return null.
  expect(collapseYaoHost('紅')).toBeNull()
  expect(collapseYaoHost('⿰木口')).toBeNull()
})

test('surgical replacement preserves surrounding host strokes and edits only the selected 幺', () => {
  // Build a synthetic two-幺 host glyph (two copies of folded 幺 placed side by side plus a frame stroke).
  const yao = yaoPart('folded')
  const shifted = (part, dx, sx) => part.contours.map(c => {
    const light = c.light.map((v, i) => i % 2 === 0 ? dx + (v - part.box[0]) * sx : v)
    return { ops: c.ops, light, heavy: light }
  })
  const frame = [{ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: [50, -60, 950, -60, 950, -20, 50, -20], heavy: [50, -60, 950, -60, 950, -20, 50, -20] }]
  const synthetic = { contours: [...frame, ...shifted(yao, 80, 0.45), ...shifted(yao, 520, 0.45)], box: [50, -60, 950, 840] }
  const groups = findYaoGroups(synthetic, 2)
  expect(groups).toHaveLength(2)
  const paths = [[0, 0], [1, 0]]
  const leftOnly = replaceYaoInPart(synthetic, '絲', paths, [{ index: 0, path: paths[0], formId: 'returning' }], constants.face, true)
  const rightOnly = replaceYaoInPart(synthetic, '絲', paths, [{ index: 1, path: paths[1], formId: 'returning' }], constants.face, true)
  const detachedLeft = replaceYaoInPart(synthetic, '絲', paths, [{ index: 0, path: paths[0], formId: 'detached' }], constants.face, true)
  expect(leftOnly).toHaveLength(1)
  expect(rightOnly).toHaveLength(1)
  expect(svgPath(leftOnly)).not.toBe(svgPath(rightOnly))
  expect(svgPath(leftOnly)).not.toBe(svgPath(detachedLeft))
  // Composer uses surgical replacement on a host glyph when available, and falls back cleanly without it.
  const store = { manifest: { constants, spelled: [] }, rec: key => records[key], hosts: () => [], places: () => [], layout: null }
  const composer = new Composer(store)
  expect(composer.surgicalYao(selectYao('紅', yaoOccurrences('紅')[0].path, 'returning'))).toBeNull()
  // A fused glyph that leaves no lower sibling ink beneath a stacked 幺 (e.g. 糹 with fused dots) is rejected.
  const fusedSilk = { contours: shifted(yao, 60, 0.45), box: [60, -60, 440, 840] }
  expect(alignedYaoGroups(fusedSilk, '糹', 1)).toBeNull()
})

test('selecting detached on a native 5-contour detached 幺 preserves the original outline verbatim', () => {
  // Synthetic 5-contour detached 幺 (bar, dot, midDiag, topDiag, downward-sloping shortDot) matching Noto Serif CJK JP.
  const rect = (x0, y0, x1, y1) => ({
    ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
    light: [x0, y0, x1, y0, x1, y1, x0, y1],
    heavy: [x0, y0, x1, y0, x1, y1, x0, y1],
  })
  const quad = pts => ({
    ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
    light: pts, heavy: pts,
  })
  const native5 = {
    contours: [
      rect(80, 0, 820, 110),                       // bar
      quad([640, 290, 720, 310, 910, 20, 840, 0]), // dot
      quad([700, 660, 760, 620, 260, 40, 200, 80]),// midDiag
      quad([440, 830, 520, 790, 310, 470, 240, 510]), // topDiag
      quad([100, 560, 150, 590, 350, 380, 290, 340]), // shortDot (down-right)
    ],
    box: [80, 0, 910, 830],
  }
  const classified = classifyDetachedYao5(native5, [0, 1, 2, 3, 4], native5.box)
  expect(classified).not.toBeNull()
  const original = svgPath([placed(native5, native5.box, native5.box, 0, '')])
  const detached = replaceYaoInPart(native5, '幺', [[]], [{ index: 0, path: [], formId: 'detached' }], constants.face, true)
  const folded = replaceYaoInPart(native5, '幺', [[]], [{ index: 0, path: [], formId: 'folded' }], constants.face, true)
  const returning = replaceYaoInPart(native5, '幺', [[]], [{ index: 0, path: [], formId: 'returning' }], constants.face, true)
  expect(detached).not.toBeNull()
  expect(folded).not.toBeNull()
  expect(returning).not.toBeNull()
  // Native detached stays bit-for-bit identical in outline and placement; folded and returning each differ.
  expect(detached[0].part).toBe(native5)
  expect(svgPath(detached)).toBe(svgPath([placed(native5, native5.box, fitted(native5.box, constants.face, constants.STRETCH), 0, '')]))
  expect(svgPath(folded)).not.toBe(svgPath(detached))
  expect(svgPath(returning)).not.toBe(svgPath(detached))
  expect(svgPath(returning)).not.toBe(svgPath(folded))
  expect(original.length).toBeGreaterThan(20)
})

test('decomposedYaoGroups consumes han-decompose verified cuts on primary serif glyphs', () => {
  expect(decomposeCuts.source).toBe('han-decompose')
  expect(decomposeCuts.font).toBe('noto-serif-cjk-jp@2.003')
  expect(Object.keys(decomposeCuts.cuts).length).toBeGreaterThan(800)
  for (const ch of ['紅', '絲', '繁', '玄', '幼', '慈', '變', '牽', '後', '系', '緣']) {
    const entry = decomposeCuts.cuts[ch]
    expect(entry).toBeDefined()
    expect(entry[1].every(g => g.length === 5)).toBe(true)
  }
  const [n, groups] = decomposeCuts.cuts['牽']
  const dummy = {
    contours: Array.from({ length: n }, (_, i) => ({
      ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
      light: [i * 20, 0, i * 20 + 10, 0, i * 20 + 10, 10, i * 20, 10],
      heavy: [i * 20, 0, i * 20 + 10, 0, i * 20 + 10, 10, i * 20, 10],
    })),
    box: [0, 0, 1000, 1000],
  }
  const got = decomposedYaoGroups(dummy, '牽', 1, 'serif', true)
  expect(got).toHaveLength(1)
  expect(got[0].indices).toEqual(groups[0])
  // Never applied to non-serif or fallback (v=0) glyphs, or contour count mismatches.
  expect(decomposedYaoGroups(dummy, '牽', 1, 'sans', true)).toBeNull()
  expect(decomposedYaoGroups(dummy, '牽', 1, 'serif', false)).toBeNull()
  expect(decomposedYaoGroups({ contours: dummy.contours.slice(0, -1), box: dummy.box }, '牽', 1, 'serif', true)).toBeNull()
})

test('matchedYaoForTarget keeps pen-writing returning 幺 separate from serif in both output and cache', () => {
  const folded = yaoPart('folded')
  const box = [100, 0, 500, 600]
  const serifRet = matchedYaoForTarget('returning', folded, box, 'serif')
  const penRet = matchedYaoForTarget('returning', folded, box, 'pen-writing')
  expect(penRet).not.toBe(serifRet)
  expect(svgPath([placed(penRet, penRet.box, box, 0, '')])).not.toBe(svgPath([placed(serifRet, serifRet.box, box, 0, '')]))
})

test('findYaoGroups ignores inner counter holes while keeping enclosed islands and rejecting off-site matches', () => {
  const rect = (x0, y0, x1, y1, reverse = false) => {
    const pts = reverse
      ? [x0, y0, x0, y1, x1, y1, x1, y0]
      : [x0, y0, x1, y0, x1, y1, x0, y1]
    return { ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light: pts, heavy: pts }
  }
  // Outer rectangle (CCW) enclosing an opposite-winding inner counter hole (CW): neither is a 幺.
  const mouthOnly = { contours: [rect(500, 0, 900, 420, false), rect(580, 70, 820, 350, true)], box: [0, 0, 1000, 900] }
  expect(findYaoGroups(mouthOnly, 1)).toEqual([])
  // A real 幺 island nested inside a 囗 enclosure (depth 2, even) must still be detected.
  const yao = yaoPart('folded')
  const scaled = yao.contours.map(c => {
    const light = c.light.map((v, i) => i % 2 === 0
      ? 260 + (v - yao.box[0]) * 0.48
      : 160 + (v - yao.box[1]) * 0.58)
    return { ops: c.ops, light, heavy: light }
  })
  const enclosedYao = {
    contours: [rect(40, 20, 960, 880, false), rect(120, 90, 880, 810, true), ...scaled],
    box: [40, 20, 960, 880],
  }
  expect(findYaoGroups(enclosedYao, 1)).toHaveLength(1)
  // A 幺 placed on the far right of a glyph must be rejected for a left-radical host like 結.
  const wrongSide = {
    contours: [
      ...yao.contours.map(c => {
        const light = c.light.map((v, i) => i % 2 === 0
          ? 620 + (v - yao.box[0]) * 0.35
          : 280 + (v - yao.box[1]) * 0.60)
        return { ops: c.ops, light, heavy: light }
      }),
      rect(620, 40, 920, 180, false),
    ],
    box: [40, 20, 960, 880],
  }
  expect(findYaoGroups(wrongSide, 1)).toHaveLength(1)
  expect(alignedYaoGroups(wrongSide, '結', 1, 'pen-writing', false)).toBeNull()
})

test('alignedYaoGroups detects stem-fused 糸 contours, preserves lower stem and right side, and guards hasAbove', () => {
  const rect = (x0, y0, x1, y1) => ({
    ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
    light: [x0, y0, x1, y0, x1, y1, x0, y1],
    heavy: [x0, y0, x1, y0, x1, y1, x0, y1],
  })
  // Build a synthetic stem-fused 糸 contour (幺 fused onto a centered vertical 丨 stem) beside 工.
  const yao = yaoPart('folded')
  const yaoInSlot = yao.contours.map(c => {
    const light = c.light.map((v, i) => i % 2 === 0
      ? 60 + (v - yao.box[0]) / (yao.box[2] - yao.box[0]) * 360
      : 260 + (v - yao.box[1]) / (yao.box[3] - yao.box[1]) * 520)
    return { ops: c.ops, light, heavy: light }
  })
  // Merge the flattened 幺 body with a vertical stem [215, -80, 265, 340] into one single contour via Clipper union.
  const allPts = [...rings(yaoInSlot, yaoInSlot.map(c => c.light), 6), rect(215, -80, 265, 340).light]
  const S = 64
  const engine = new clipper.Clipper()
  for (const flat of allPts) {
    const path = []
    for (let i = 0; i < flat.length; i += 2) path.push({ X: Math.round(flat[i] * S), Y: Math.round(flat[i + 1] * S) })
    engine.AddPath(path, clipper.PolyType.ptSubject, true)
  }
  const outPaths = []
  engine.Execute(clipper.ClipType.ctUnion, outPaths, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  const fusedContours = outPaths.map(p => {
    const flat = []
    for (const pt of p) flat.push(pt.X / S, pt.Y / S)
    const ops = [['M', 1, false], ...Array.from({ length: flat.length / 2 - 1 }, () => ['L', 1, false])]
    return { ops, light: flat, heavy: flat }
  })
  const rightGong = rect(500, 10, 940, 580)
  const leftDot = rect(50, -30, 170, 200)
  const rightDot = rect(310, 10, 420, 210)
  const syntheticHong = {
    contours: [...fusedContours, leftDot, rightDot, rightGong],
    box: [50, -80, 940, 780],
  }
  const groups = alignedYaoGroups(syntheticHong, '紅', 1, 'pen-writing', false)
  expect(groups).not.toBeNull()
  expect(groups).toHaveLength(1)
  expect(groups[0].stemCut).toBeDefined()
  expect(groups[0].stemCut.yCut).toBeGreaterThan(180)
  expect(groups[0].stemCut.yCut).toBeLessThan(340)
  const ret = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [{ index: 0, path: [0, 0], formId: 'returning' }], constants.face, true, { fontStyle: 'pen-writing', isPrimary: false })
  const fld = replaceYaoInPart(syntheticHong, '紅', [[0, 0]], [{ index: 0, path: [0, 0], formId: 'folded' }], constants.face, true, { fontStyle: 'pen-writing', isPrimary: false })
  expect(ret).not.toBeNull()
  expect(fld).not.toBeNull()
  expect(svgPath(ret)).not.toBe(svgPath(fld))
  // Lower stem ink below yCut and right-side 工 remain preserved in the surgically edited part,
  // with consistent winding across the overlapping stem-to-幺 junction (nonzero fill stays solid)
  // and no stray detached 幺 sliver left below yCut outside the stem column.
  const outContours = ret[0].part.contours
  expect(outContours.some(c => {
    const b = pointsBox(c.light)
    return b[0] >= 180 && b[2] <= 300 && b[1] < 0
  })).toBe(true)
  expect(outContours.some(c => {
    const b = pointsBox(c.light)
    return b[3] < groups[0].stemCut.yCut && (b[2] - b[0]) < 40 && (b[3] - b[1]) < 40
  })).toBe(false)
  // Verify the combined nonzero mask has solid ink along the stem-to-幺 junction around x=240.
  const junctionBox = [225, groups[0].stemCut.yCut - 20, 255, groups[0].stemCut.yCut + 45]
  const junctionMask = fill(rings(outContours, outContours.map(c => c.light), 4), 16, junctionBox)
  const filledCount = junctionMask.reduce((n, v) => n + (v ? 1 : 0), 0)
  expect(filledCount).toBeGreaterThan(120)
  // hasAbove guard: a single contour swallowing 亠 in 玄 (no untouched contour above) must be rejected.
  const fusedXuan = { contours: yaoInSlot, box: [60, 260, 420, 780] }
  expect(alignedYaoGroups(fusedXuan, '玄', 1, 'pen-writing', false)).toBeNull()
  // Adding a separate 亠 contour above lets 玄 pass surgical alignment.
  const separatedXuan = { contours: [...yaoInSlot, rect(80, 790, 400, 860)], box: [60, 260, 420, 860] }
  expect(alignedYaoGroups(separatedXuan, '玄', 1, 'pen-writing', false)).toHaveLength(1)
})
