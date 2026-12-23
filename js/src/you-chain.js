import { derived, fitted, mapped, partInk, partOf, placed, union } from './geometry.js'
import { nativeStroke, strokeDonor } from './stroke-donors.js'
import { outlineDigest } from './sha256.js'
import { drawingChain } from './chain-corrections.js'

const key = '#(-㇝x1㇇)'

/** Whether `node` is the Korean hooked `又` chain (`#(-㇝x1㇇)` or its legacy spelling).
 * @param {any} node */
export const isYouChain = node => typeof node === 'string' && (node === key || drawingChain(node) === key)

// The Korean form joins a short rising entry to the top bar of 又.
// GlyphWiki u53c8-k: (33,65)–(47,51)–(57,31) in a glyph spanning
// x=14..177, y=31..183. The fourth stroke is absent from neutral 又.
// https://glyphwiki.org/wiki/u53c8-k
// The join is measured on the top bar of each pinned font. In faces that
// leave the descending stroke open, lift its cap to meet the rising entry.
/** @typedef {{ range: number[], bottom: number, top: number, offset: number[] }} Lift */
/** @typedef {{ digest: string, join: number[], lift?: Lift, normal?: number, dx?: number, dy?: number }} FaceSpec */
/** @type {Record<string, FaceSpec>} */
const faces = {
  sans: { digest: '8b123e3ca5d0eb7924c9a14d7dcf5982f52ebc79c329347738e59c37343e6aac', join: [238, 700], normal: 0.90, dx: 26 / 163, dy: 33 / 152, lift: { range: [0, 12], bottom: 350, top: 643, offset: [8, 39] } },
  serif: { digest: '86a008042f8ebd2d74e7ff3778dd4f0e24de475601fe8ec5a8b44fce9b0397b3', join: [265, 717] },
  fangsong: { digest: 'e36142f5efedd52ad519f1267258909d84257af84dad8dc407496bd0a2c48b3a', join: [359, 606], lift: { range: [0, 17], bottom: 305, top: 457, offset: [12, 132] } },
  regular: { digest: '8fb4ee9e664e6ce36092ce2f519383667f998f4a1fdfca0d4a19806667ce534d', join: [268, 603] },
  'pen-writing': { digest: '398d3e4fb7d885c4b1bf299f9fb91bb022324392c47158fd61b89e5c9437dbe2', join: [313, 638], lift: { range: [4, 18], bottom: 320, top: 578, offset: [10, 41] } },
  woodblock: { digest: 'ebf3d82b16c38be7d8247590416c12493f10aaae6d34c41ae212dca27a294601', join: [285, 819] },
}

/** @param {string} chain @param {string} style */
export function youChainDonors(chain, style) {
  if (chain !== key || !Object.hasOwn(faces, style)) return []
  const donor = strokeDonor('㇀', style)
  return donor ? ['又', '㇀', donor] : ['又', '㇀']
}

/** @param {any} body @param {Lift} spec */
function raisedCap(body, spec) {
  const { range: [first, last], bottom, top, offset: [dx, dy] } = spec
  const c = body.contours[0]
  /** @param {Float64Array} points */
  const move = points => {
    const result = points.slice()
    for (let k = 2 * first; k < points.length && k <= 2 * last; k += 2) {
      const weight = Math.max(0, Math.min(1, (c.light[k + 1] - bottom) / (top - bottom)))
      result[k] += dx * weight
      result[k + 1] += dy * weight
    }
    return result
  }
  return derived(body, [{ ...c, light: move(c.light), heavy: move(c.heavy) }, ...body.contours.slice(1)])
}

/** @param {any} stroke @param {number[]} body @param {FaceSpec} face @param {{ xBoost?: number, yBoost?: number, wBoost?: number, lenBoost?: number }} [comp] */
function risingEntry(stroke, body, face, { xBoost = 1, yBoost = 1, wBoost = 1, lenBoost = 1 } = {}) {
  const tip = face.join
  const [left, bottom, right, top] = stroke.box
  const w = right - left, h = top - bottom, source = Math.hypot(w, h)
  const dx = (face.dx ?? 24 / 163) * (body[2] - body[0]) * xBoost * lenBoost
  const dy = (face.dy ?? 34 / 152) * (body[3] - body[1]) * yBoost * lenBoost
  const length = Math.hypot(dx, dy)
  if (!(w > 0 && h > 0 && length > 0)) return null
  const normal = (face.normal ?? Math.sqrt(length / source)) * wBoost
  /** @param {Float64Array} points */
  const fit = points => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] - right, y = points[i + 1] - top
      const along = (x * w + y * h) / (source * source)
      const across = (y * w - x * h) / source * normal / length
      out[i] = tip[0] + dx * along - dy * across
      out[i + 1] = tip[1] + dy * along + dx * across
    }
    return out
  }
  return derived(stroke, stroke.contours.map((/** @type {any} */ c) => ({ ...c, light: fit(c.light), heavy: fit(c.heavy) })))
}

/** Summarize a contour's bounding box and top/bottom X centroids.
 * @param {any} c */
function contourMetrics(c) {
  const pts = c.light
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const h = maxY - minY
  const eps = Math.max(8, 0.08 * h)
  let topSum = 0, topN = 0, botSum = 0, botN = 0
  let midSumX = 0, midSumY = 0, midN = 0
  const midLo = minY + 0.40 * h, midHi = minY + 0.72 * h
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1]
    if (y >= maxY - eps) { topSum += x; topN++ }
    if (y <= minY + eps) { botSum += x; botN++ }
    if (y >= midLo && y <= midHi) { midSumX += x; midSumY += y; midN++ }
  }
  return {
    minX, maxX, minY, maxY, w: maxX - minX, h,
    topX: topN ? topSum / topN : (minX + maxX) / 2,
    botX: botN ? botSum / botN : (minX + maxX) / 2,
    midX: midN ? midSumX / midN : (minX + maxX) / 2,
    midY: midN ? midSumY / midN : (minY + maxY) / 2,
  }
}

/** Attach the face's rising entry hook onto an existing native positional cut of `又`
 *  (e.g. an R cut from 叹/汉, a B cut from 受/友, or an L cut from 欢/双) in its own
 *  uncompressed coordinate space. When the cut has a separate descending `乀`/`丶` contour
 *  whose cap sits below the top bar (as in left-hand `欢`/`双`), extend its upper cap along
 *  its stroke tangent into the top bar and join the rising-entry hook directly at that vertex.
 *  @param {import('./compose.js').Composer} composer @param {any} piece */
export function youHookPiece(composer, piece) {
  if (!piece?.contours?.length || [key, '又', '㇀', '㇝', '㇇'].some(char => composer.excluded(char))) return null
  const face = faces[composer.fontStyle]
  if (!face) return null
  const direct = composer.glyphRecord('㇀'), donor = strokeDonor('㇀', composer.fontStyle)
  const stroke = direct?.v === 1 ? partOf(direct) : donor && !composer.excluded(donor)
    ? nativeStroke('㇀', composer.fontStyle, char => composer.glyphRecord(char)) : null
  if (!stroke) return null
  const [x0, y0, x1, y1] = piece.box
  const bw = x1 - x0, bh = y1 - y0
  if (!(bw > 0 && bh > 0)) return null
  // Map the face's calibrated join onto the positional cut's own box using standalone 又's relative join.
  const solo = composer.glyphRecord('又')
  const [sx0, sy0, sx1, sy1] = solo?.b ?? [35.6, -83.8, 963.8, 744.7]
  const sw = sx1 - sx0, sh = sy1 - sy0
  const rx = sw > 0 ? (face.join[0] - sx0) / sw : 0.22
  const ry = sh > 0 ? (face.join[1] - sy0) / sh : 0.94

  const stats = piece.contours.map((/** @type {any} */ c, /** @type {number} */ idx) => ({ idx, ...contourMetrics(c) }))
  const bar = stats.find((/** @type {any} */ s) => s.maxY >= y1 - 0.18 * bh && s.h <= 0.28 * bh && s.w >= 0.42 * bw) ?? null
  // Descending 乀/丶 contour: tall enough, starts on the left half and ends further right.
  const descCandidates = stats.filter((/** @type {any} */ s) =>
    s !== bar && s.h >= 0.28 * bh && s.botX > s.topX + 0.05 * bw && s.topX < x0 + 0.65 * bw)
  const desc = descCandidates.length
    ? descCandidates.reduce((/** @type {any} */ a, /** @type {any} */ b) => (b.botX - b.topX > a.botX - a.topX ? b : a))
    : null

  const barY = bar ? bar.minY + 0.45 * bar.h : y0 + ry * bh
  const barMinX = bar ? bar.minX : x0 + 0.06 * bw
  const barMaxX = bar ? bar.maxX : x1 - 0.06 * bw
  const barW = Math.max(1, barMaxX - barMinX)

  let contours = piece.contours
  let tip = [x0 + rx * bw, barY]

  if (desc) {
    const capX = desc.topX, capY = desc.maxY
    if (capY < barY) {
      const liftY = barY - capY
      const slopeX = capY > desc.midY ? Math.max(-0.85, Math.min(0.1, (capX - desc.midX) / (capY - desc.midY))) : -0.35
      const rawJoinX = capX + liftY * slopeX
      const joinX = Math.max(barMinX + 0.10 * barW, Math.min(barMaxX - 0.35 * barW, rawJoinX))
      const liftX = joinX - capX
      const pivotY = desc.minY + 0.35 * desc.h
      const spanY = Math.max(1, capY - pivotY)
      const c = piece.contours[desc.idx]
      /** @param {Float64Array} points */
      const liftPoints = points => {
        const out = points.slice()
        for (let i = 0; i < points.length; i += 2) {
          const w = Math.max(0, Math.min(1, (c.light[i + 1] - pivotY) / spanY))
          out[i] += liftX * w
          out[i + 1] += liftY * w
        }
        return out
      }
      contours = piece.contours.map((/** @type {any} */ ct, /** @type {number} */ idx) =>
        idx === desc.idx ? { ...ct, light: liftPoints(ct.light), heavy: liftPoints(ct.heavy) } : ct)
      tip = [joinX, barY]
    } else {
      const joinX = Math.max(barMinX + 0.10 * barW, Math.min(barMaxX - 0.30 * barW, capX))
      tip = [joinX, Math.min(capY, barY + 0.02 * bh)]
    }
  }

  const scale = Math.min(1, Math.max(0.75, Math.hypot(bw, bh) / Math.hypot(sw || 928, sh || 828)))
  const dx = Math.max(0.14 * bw, Math.min(tip[0] - x0 + 0.08 * bw, (face.dx ?? 24 / 163) * (sw || 928) * scale))
  const dy = (face.dy ?? 34 / 152) * (sh || 828) * scale
  const [left, bottom, right, top] = stroke.box
  const w = right - left, h = top - bottom, source = Math.hypot(w, h)
  const length = Math.hypot(dx, dy)
  if (!(w > 0 && h > 0 && length > 0)) return null
  const normal = (face.normal ?? Math.sqrt(length / source)) * (0.85 + 0.15 * scale)
  /** @param {Float64Array} points */
  const fit = points => {
    const out = new Float64Array(points.length)
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] - right, y = points[i + 1] - top
      const along = (x * w + y * h) / (source * source)
      const across = (y * w - x * h) / source * normal / length
      out[i] = tip[0] + dx * along - dy * across
      out[i + 1] = tip[1] + dy * along + dx * across
    }
    return out
  }
  /** @param {Float64Array} pts */
  const area = pts => {
    let sum = 0
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length
      sum += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]
    }
    return sum
  }
  /** @param {Float64Array} pts */
  const reverse = pts => {
    const out = new Float64Array(pts.length)
    for (let i = 0; i < pts.length; i += 2) {
      const j = pts.length - 2 - i
      out[i] = pts[j]
      out[i + 1] = pts[j + 1]
    }
    return out
  }
  const bodySign = Math.sign(area(piece.contours[0].light)) || 1
  const entry = stroke.contours.map((/** @type {any} */ c) => {
    let light = fit(c.light), heavy = fit(c.heavy), tags = c.tags
    if (Math.sign(area(light)) === -bodySign) {
      light = reverse(light)
      heavy = reverse(heavy)
      if (tags) tags = tags.slice().reverse()
    }
    return { ...c, light, heavy, tags }
  })
  return derived(piece, [...contours, ...entry])
}

/** @param {import('./compose.js').Composer} composer @param {string} chain @param {number[]} region @param {boolean} atRoot */
export function youChainParts(composer, chain, region, atRoot) {
  if (chain !== key || [key, '又', '㇀', '㇝', '㇇'].some(char => composer.excluded(char))) return null
  const face = faces[composer.fontStyle], record = composer.glyphRecord('又')
  if (!face || record?.v !== 1 || outlineDigest(record.p) !== face.digest) return null
  const direct = composer.glyphRecord('㇀'), donor = strokeDonor('㇀', composer.fontStyle)
  const stroke = direct?.v === 1 ? partOf(direct) : donor && !composer.excluded(donor)
    ? nativeStroke('㇀', composer.fontStyle, char => composer.glyphRecord(char)) : null
  if (!stroke) return null
  const glyph = partOf(record)
  const body = face.lift ? raisedCap(glyph, face.lift) : glyph
  let comp
  if (!atRoot) {
    const bw = body.box[2] - body.box[0], bh = body.box[3] - body.box[1]
    const fitBox = fitted(body.box, region, composer.C.STRETCH)
    const sx = bw > 0 ? (fitBox[2] - fitBox[0]) / bw : 1
    const sy = bh > 0 ? (fitBox[3] - fitBox[1]) / bh : 1
    const aspect = sy > 0 ? sx / sy : 1
    comp = {
      xBoost: aspect < 1 ? Math.min(1.85, Math.pow(1 / aspect, 0.90)) : 1,
      yBoost: aspect > 1 ? Math.min(1.5, Math.pow(aspect, 0.5)) : 1,
      wBoost: aspect < 1 ? Math.min(1.45, Math.pow(1 / aspect, 0.45)) : 1,
      lenBoost: 1.05,
    }
  }
  const entry = risingEntry(stroke, glyph.box, face, comp)
  if (!entry) return null
  const frame = union([body.box, entry.box]), target = atRoot ? mapped(frame, composer.C.face, region) : fitted(frame, region, composer.C.STRETCH)
  return [body, entry].map(part => ({
    ...placed(part, part.box, mapped(part.box, frame, target), partInk(part), 'chain ' + key + ', native 又 and 提, GlyphWiki u53c8-k (又 K)'),
    fixed: atRoot,
  }))
}
