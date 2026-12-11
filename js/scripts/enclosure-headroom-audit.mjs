#!/usr/bin/env bun
/**
 * Automated excessive-clearance (headroom) detector for enclosure compositions.
 *
 * Uses `fitInside`'s exact rasterization and `ROOM_MARGIN / 2` dilation as the collision oracle
 * to compute the largest uniform (`maxU`) and per-axis (`maxX`, `maxY`) scale at which the drawn
 * inner group still fits collision-free inside the enclosure's ink bounds.
 *
 * Usage:
 *   bun js/scripts/enclosure-headroom-audit.mjs [--exports-dir <dir>] [--frames ⿺電,⿺木,...]
 */
import fs from 'node:fs'
import path from 'node:path'
import { Composer } from '../src/compose.js'
import { createSource } from '../src/loader.js'
import { fill, grown, groupRings, pointsBox, union } from '../src/geometry.js'

const DEFAULT_FRAMES = [
  ['⿴', '囗'], ['⿴', '口'],
  ['⿵', '冂'], ['⿵', '门'], ['⿵', '門'], ['⿵', '鬥'], ['⿵', '几'], ['⿵', '風'], ['⿵', '风'], ['⿵', '戊'],
  ['⿶', '凵'], ['⿶', '凶'], ['⿶', 'む'],
  ['⿷', '匚'], ['⿷', '匸'], ['⿷', '臣'], ['⿷', '巨'],
  ['⿸', '厂'], ['⿸', '广'], ['⿸', '尸'], ['⿸', '戶'], ['⿸', '戸'], ['⿸', '户'], ['⿸', '疒'], ['⿸', '虍'], ['⿸', '辰'], ['⿸', '麻'], ['⿸', '鹿'], ['⿸', '髟'], ['⿸', '鬼'],
  ['⿹', '勹'], ['⿹', '弋'], ['⿹', '戈'], ['⿹', '气'], ['⿹', '习'], ['⿹', '司'], ['⿹', '刁'],
  ['⿺', '辶'], ['⿺', '廴'], ['⿺', '走'], ['⿺', '鬼'], ['⿺', '毛'], ['⿺', '尢'], ['⿺', '九'], ['⿺', '電'], ['⿺', '木'], ['⿺', '尺'], ['⿺', '爪'], ['⿺', '克'], ['⿺', '米'], ['⿺', '麥'], ['⿺', '足'], ['⿺', '风'], ['⿺', '風'], ['⿺', '是'], ['⿺', '乙'], ['⿺', '几'],
]
const DEFAULT_INNERS = ['充', '尚', '木', '日', '口']

function loadFsSource(dir) {
  return createSource(async (name) => {
    const p = path.join(dir, name)
    if (!fs.existsSync(p)) return null
    const buf = fs.readFileSync(p)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })
}

async function composeParts(src, ids, fontStyle) {
  await src.ready()
  let last = null
  for (let pass = 0; pass < 32; pass++) {
    const data = src.store()
    const c = new Composer(data, { fontStyle })
    try {
      const parts = c.compose(ids)
      last = { c, parts }
    } catch (e) {
      if (!data.missing?.size) throw e
    }
    if (!data.missing?.size) break
    await src.load(data.missing)
  }
  return last
}

export function buildOuterBits(outer, region, stem, C, size = 64) {
  const w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
  const margin = Math.max(1, Math.round(C.ROOM_MARGIN * stem / Math.max(w, h) / 2))
  const ink = grown(fill(groupRings(outer), size, region), size, margin)
  const words = (size + 31) >> 5
  const inkBits = new Uint32Array(size * words)
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (ink[r * size + c]) inkBits[r * words + (c >> 5)] |= 1 << (c & 31)
  return { inkBits, w, h, size, words }
}

function canFitAt(outerGrid, inner, region, bounds, sx, sy) {
  const { inkBits, w, h, size, words } = outerGrid
  const x0 = Math.min(...inner.map(p => p.target[0])), y0 = Math.min(...inner.map(p => p.target[1]))
  const x1 = Math.max(...inner.map(p => p.target[2])), y1 = Math.max(...inner.map(p => p.target[3]))
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  const hw = (x1 - x0) * sx / 2, hh = (y1 - y0) * sy / 2
  if (hw * 2 > bounds[2] - bounds[0] + w || hh * 2 > bounds[3] - bounds[1] + h) return false
  const box = [cx - hw, cy - hh, cx + hw, cy + hh]
  const moved = inner.map(p => ({
    ...p,
    target: [
      cx + (p.target[0] - cx) * sx,
      cy + (p.target[1] - cy) * sy,
      cx + (p.target[2] - cx) * sx,
      cy + (p.target[3] - cy) * sy,
    ],
  }))
  const mask = fill(groupRings(moved), size, [box[0], box[3] - size * h, box[0] + size * w, box[3]])
  let r0 = size, r1 = -1, c0 = size, c1 = -1
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mask[r * size + c]) {
    if (r < r0) r0 = r; if (r > r1) r1 = r; if (c < c0) c0 = c; if (c > c1) c1 = c
  }
  if (r1 < 0) return false
  const mh = r1 - r0 + 1, mw = c1 - c0 + 1
  if (mh > size || mw > size) return false
  const minC = Math.max(0, Math.ceil((bounds[0] - region[0]) / w - 1e-6))
  const maxC = Math.min(size - mw, Math.floor((bounds[2] - region[0]) / w - mw + 1e-6))
  const minR = Math.max(0, Math.ceil((region[3] - bounds[3]) / h - 1e-6))
  const maxR = Math.min(size - mh, Math.floor((region[3] - bounds[1]) / h - mh + 1e-6))
  if (minC > maxC || minR > maxR) return false
  for (let C0 = minC; C0 <= maxC; C0++) {
    const bits = new Uint32Array(mh * words)
    for (let i = 0; i < mh; i++) for (let j = 0; j < mw; j++) if (mask[(r0 + i) * size + c0 + j]) {
      const col = C0 + j
      bits[i * words + (col >> 5)] |= 1 << (col & 31)
    }
    for (let R = minR; R <= maxR; R++) {
      let hit = false
      for (let i = 0; i < mh && !hit; i++)
        for (let k = 0; k < words; k++)
          if (bits[i * words + k] & inkBits[(R + i) * words + k]) { hit = true; break }
      if (!hit) return true
    }
  }
  return false
}

export function measureHeadroom(composer, outerParts, innerParts) {
  const region = composer.face
  const outerRings = groupRings(outerParts, 32)
  const innerRings = groupRings(innerParts, 32)
  if (!outerRings.length || !innerRings.length) return null
  const outerInk = union(outerRings.map(pointsBox))
  const innerInk = union(innerRings.map(pointsBox))
  const outerGrid = buildOuterBits(outerParts, region, composer.stem0[0][0], composer.C, 64)
  const bounds = [
    Math.max(region[0], Math.min(outerInk[0], innerInk[0])),
    Math.max(region[1], Math.min(outerInk[1], innerInk[1])),
    Math.min(region[2], Math.max(outerInk[2], innerInk[2])),
    Math.min(region[3], Math.max(outerInk[3], innerInk[3])),
  ]
  const find = mode => {
    let lo = 1.0, hi = 2.6
    const test = s => mode === 'u' ? canFitAt(outerGrid, innerParts, region, bounds, s, s)
      : mode === 'x' ? canFitAt(outerGrid, innerParts, region, bounds, s, 1)
      : canFitAt(outerGrid, innerParts, region, bounds, 1, s)
    if (!test(1.05)) return 1.0
    for (let it = 0; it < 7; it++) {
      const mid = (lo + hi) / 2
      if (test(mid)) lo = mid
      else hi = mid
    }
    return Math.round(lo * 100) / 100
  }
  return { maxU: find('u'), maxX: find('x'), maxY: find('y'), outerInk, innerInk }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const arg = flag => {
    const i = args.indexOf(flag)
    return i >= 0 ? args[i + 1] : null
  }
  const exportsRoot = arg('--exports-dir') ?? path.resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7')
  const faces = [
    ['sans', 'sans-6290a89'],
    ['serif', 'serif-6290a89'],
    ['woodblock', 'woodblock-7719093'],
    ['fangsong', 'fangsong-b53713c'],
    ['pen-writing', 'kaisho-b53713c'],
  ].map(([style, dir]) => [style, path.join(exportsRoot, dir)]).filter(([, d]) => fs.existsSync(path.join(d, 'manifest.json')))

  const frameArg = arg('--frames')
  const frames = frameArg
    ? frameArg.split(',').map(s => [...s]).filter(a => a.length === 2)
    : DEFAULT_FRAMES

  const summary = new Map()
  for (const [faceName, dir] of faces) {
    const src = loadFsSource(dir)
    for (const [op, outerCh] of frames) {
      const inners = (op === '⿺' && outerCh === '電') ? [...DEFAULT_INNERS, '羽']
        : (op === '⿸' && outerCh === '髟') ? [...DEFAULT_INNERS, '龰']
        : DEFAULT_INNERS
      for (const innerCh of inners) {
        const ids = op + outerCh + innerCh
        let res
        try { res = await composeParts(src, ids, faceName) } catch { continue }
        const { c, parts } = res ?? {}
        if (!parts || parts.length < 2) continue
        let splitIdx = 1
        if (parts[0]?.origin?.startsWith('swept ') && parts[1]?.origin?.startsWith('swept ')) splitIdx = 2
        else if (parts[0]?.origin?.startsWith('kin ') && parts[1]?.origin?.startsWith('kin ')) splitIdx = 2
        const measured = measureHeadroom(c, parts.slice(0, splitIdx), parts.slice(splitIdx))
        if (!measured) continue
        const { maxU, maxX, maxY, outerInk, innerInk } = measured
        const share = c.rooms?.[`${op}\t${outerCh}`]
        let shareW = null, shareH = null
        if (share) {
          const ow = outerInk[2] - outerInk[0], oh = outerInk[3] - outerInk[1]
          shareW = Math.round(((innerInk[2] - innerInk[0]) / Math.max((share[2] - share[0]) * ow, 1)) * 100) / 100
          shareH = Math.round(((innerInk[3] - innerInk[1]) / Math.max((share[3] - share[1]) * oh, 1)) * 100) / 100
        }
        if (maxU > 1.15 || maxX > 1.25 || maxY > 1.25 || (shareW !== null && (shareW < 0.80 || shareH < 0.80))) {
          const k = op + outerCh
          if (!summary.has(k)) summary.set(k, [])
          summary.get(k).push({
            face: faceName, ids, maxU, maxX, maxY, shareW, shareH,
            iw: Math.round(innerInk[2] - innerInk[0]), ih: Math.round(innerInk[3] - innerInk[1]),
            origins: parts.map(p => p.origin).join('+'),
          })
        }
      }
    }
  }
  const sorted = [...summary.entries()].sort((a, b) => b[1].length - a[1].length)
  let total = 0
  for (const [k, items] of sorted) {
    total += items.length
    const worstU = Math.max(...items.map(x => x.maxU))
    const worstX = Math.max(...items.map(x => x.maxX))
    const worstY = Math.max(...items.map(x => x.maxY))
    console.log(`${k} (${items.length} flagged | worst U=${worstU} X=${worstX} Y=${worstY})`)
    for (const s of items.sort((a, b) => Math.max(b.maxU, b.maxX, b.maxY) - Math.max(a.maxU, a.maxX, a.maxY)).slice(0, 3)) {
      const sh = s.shareW !== null ? ` share=${s.shareW}/${s.shareH}` : ''
      console.log(`  ${s.face.padEnd(11)} ${s.ids} U=${s.maxU} X=${s.maxX} Y=${s.maxY}${sh} size=${s.iw}x${s.ih} [${s.origins}]`)
    }
  }
  console.log(`TOTAL FLAGGED: ${total} across ${sorted.length} frames`)
}
