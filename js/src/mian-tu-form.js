// @ts-check
import clipper from 'clipper-lib'
import { fitted, mapped, partInk, partOf, placed, pointsBox, raster, rings, wound } from './geometry.js'

const CLIP_SCALE = 10

/** @param {any} n @returns {boolean} */
const isPlainNode = n => Array.isArray(n) && !/** @type {any} */ (n).note

/** Recognize 𭀠 / 𭀣 and their documented or alternate IDS spellings that replace 免/兔's top ⺈ with 𠂉.
 * @param {any} node @returns {'免' | '兔' | null} */
export function mianTuBase(node) {
  if (node === '𭀠') return '免'
  if (node === '𭀣') return '兔'
  if (!isPlainNode(node)) return null
  const [op, a, b] = node
  // 𭀠 = ⿱𠂉⿸⿻口丿乚
  if (op === '⿱' && a === '𠂉' && isPlainNode(b) && b[0] === '⿸' && b[2] === '乚' &&
      isPlainNode(b[1]) && b[1][0] === '⿻' &&
      ((b[1][1] === '口' && b[1][2] === '丿') || (b[1][1] === '丿' && b[1][2] === '口'))) {
    return '免'
  }
  // Alternate spelling of 𭀠: ⿻⿸𫡏乚口 (and symmetric ⿻口⿸𫡏乚), where 𫡏 = ⿱𠂉丿
  if (op === '⿻') {
    const [other, frame] = a === '口' ? [a, b] : b === '口' ? [b, a] : [null, null]
    if (other === '口' && isPlainNode(frame) && frame[0] === '⿸' && frame[1] === '𫡏' && frame[2] === '乚') {
      return '免'
    }
  }
  // 𭀣 = ⿷⿸⿱𠂉⿻口丿乚丶
  if (op === '⿷' && b === '丶' && isPlainNode(a) && a[0] === '⿸' && a[2] === '乚' &&
      isPlainNode(a[1]) && a[1][0] === '⿱' && a[1][1] === '𠂉' &&
      isPlainNode(a[1][2]) && a[1][2][0] === '⿻' &&
      ((a[1][2][1] === '口' && a[1][2][2] === '丿') || (a[1][2][1] === '丿' && a[1][2][2] === '口'))) {
    return '兔'
  }
  return null
}

/** @param {any} node @returns {boolean} */
export const usesMianTuForm = node => mianTuBase(node) !== null

/** @param {Float64Array[]} ringList @param {number} sx */
function verticalCrossings(ringList, sx) {
  const ys = []
  for (const r of ringList) {
    const n = r.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const x0 = r[2 * i], y0 = r[2 * i + 1], x1 = r[2 * j], y1 = r[2 * j + 1]
      if ((x0 <= sx && x1 > sx) || (x1 <= sx && x0 > sx)) {
        ys.push(y0 + (y1 - y0) * (sx - x0) / (x1 - x0))
      }
    }
  }
  return ys.sort((a, b) => a - b)
}

/** @param {Float64Array[]} ringList @param {number} sy */
function horizontalCrossings(ringList, sy) {
  const xs = []
  for (const r of ringList) {
    const n = r.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const x0 = r[2 * i], y0 = r[2 * i + 1], x1 = r[2 * j], y1 = r[2 * j + 1]
      if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) {
        xs.push(x0 + (x1 - x0) * (sy - y0) / (y1 - y0))
      }
    }
  }
  return xs.sort((a, b) => a - b)
}

/** Locate the top edge of 口's upper bar (`yCut`) and left edge of 口's left wall (`mouthLeft`)
 *  from the native 免/兔 outlines.
 * @param {Float64Array[]} ringList @param {number[]} box */
function measureMouthCut(ringList, box) {
  const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0
  const bandLo = y0 + 0.50 * h, bandHi = y0 + 0.78 * h
  const tops = []
  for (const frac of [0.34, 0.62]) {
    const ys = verticalCrossings(ringList, x0 + frac * w)
    // Walk ink intervals [ys[2k], ys[2k+1]] and take the lowest interval whose top sits in 口's upper-bar band.
    for (let k = 0; k + 1 < ys.length; k += 2) {
      const top = ys[k + 1]
      if (top >= bandLo && top <= bandHi) { tops.push(top); break }
    }
  }
  if (!tops.length) return null
  const yCut = Math.max(...tops) + 2
  const midY = yCut - 0.14 * h
  const xs = horizontalCrossings(ringList, midY)
  const mouthLeft = xs.length ? xs[0] : x0 + 0.14 * w
  return { yCut, mouthLeft }
}

/** Subtract `rects` (each [x0, y0, x1, y1]) from polygon rings via ClipperLib.
 * @param {Float64Array[]} ringList @param {number[][]} rects @returns {Float64Array[]} */
function clipSubtract(ringList, rects) {
  const toPath = (/** @type {Float64Array} */ r) => {
    const out = []
    for (let i = 0; i < r.length; i += 2) out.push({ X: Math.round(r[i] * CLIP_SCALE), Y: Math.round(r[i + 1] * CLIP_SCALE) })
    return out
  }
  const rectPath = (/** @type {number[]} */ [rx0, ry0, rx1, ry1]) => [
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
  ]
  const subj = ringList.filter(r => r.length >= 6).map(toPath)
  const clip = rects.map(rectPath)
  const cpr = new clipper.Clipper()
  cpr.AddPaths(subj, clipper.PolyType.ptSubject, true)
  cpr.AddPaths(clip, clipper.PolyType.ptClip, true)
  /** @type {{ X: number, Y: number }[][]} */
  const sol = []
  cpr.Execute(clipper.ClipType.ctDifference, sol, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  return sol.filter(p => p.length >= 3).map(p => {
    const arr = new Float64Array(p.length * 2)
    for (let i = 0; i < p.length; i++) {
      arr[2 * i] = p[i].X / CLIP_SCALE
      arr[2 * i + 1] = p[i].Y / CLIP_SCALE
    }
    return arr
  })
}

/** Build a polyline Contour from a flat Float64Array ring (preserving winding).
 * @param {Float64Array} ring */
function ringToContour(ring) {
  const n = ring.length / 2
  const ops = [['M', 1, false]]
  for (let i = 1; i < n; i++) ops.push(['L', 1, false])
  return { ops, light: ring, heavy: ring }
}

/** Interpolate one contour's master coordinates at `weight = [wx, wy]`.
 * @param {any} contour @param {number[]} weight @returns {Float64Array} */
function weightedPoints(contour, [wx, wy]) {
  const { light, heavy } = contour
  if ((!wx && !wy) || !heavy) return light
  const out = new Float64Array(light.length)
  for (let i = 0; i < light.length; i += 2) {
    out[i] = light[i] + wx * (heavy[i] - light[i])
    out[i + 1] = light[i + 1] + wy * (heavy[i + 1] - light[i + 1])
  }
  return out
}

/** Remove the top ⺈ from a native 免 or 兔 part at `weight` while keeping 口 + 丿 + 乚 (+ 丶) intact.
 * @param {any} donor @param {number[]} weight */
function stripTopRoof(donor, weight) {
  const weightedRings = rings(donor.contours, donor.contours.map((/** @type {any} */ c) => weightedPoints(c, weight)), 12)
  const cut = measureMouthCut(weightedRings, donor.box)
  if (!cut) return null
  const [x0, y0, x1, y1] = donor.box, h = y1 - y0
  const rects = [
    [x0 - 50, cut.yCut, x1 + 50, y1 + 50],
    [x0 - 50, cut.yCut - 0.20 * h, cut.mouthLeft - 6, y1 + 50],
  ]
  const clipped = clipSubtract(weightedRings, rects)
  if (!clipped.length) return null
  const contours = clipped.map(ringToContour)
  const boxes = contours.map(c => pointsBox(c.light))
  const box = [
    Math.min(...boxes.map(b => b[0])),
    Math.min(...boxes.map(b => b[1])),
    Math.max(...boxes.map(b => b[2])),
    Math.max(...boxes.map(b => b[3])),
  ]
  return { part: wound({ contours, box, ink: donor.ink, weight: donor.weight }), yCut: cut.yCut }
}

const STATIC_WEIGHT = 0.75

/** Draw 𭀠 / 𭀣 / ⿻⿸𫡏乚口 from native 免 / 兔 with ⺈ cleanly replaced by face-native 𠂉.
 * @param {any} composer @param {any} node @param {number[]} region @param {boolean} [atRoot] */
export function mianTuParts(composer, node, region, atRoot = false) {
  const base = mianTuBase(node)
  if (!base) return null
  if (typeof node === 'string' && !composer.excluded(node) && composer.glyphRecord(node)) return null
  if ([base, '𠂉'].some(ch => composer.excluded(ch))) return null
  const record = composer.glyphRecord(base)
  if (!record) return null
  const donor = partOf(record)
  const target = atRoot
    ? fitted(donor.box, region, composer.C.STRETCH)
    : fitted(donor.box, region, Math.max(composer.C.STRETCH, 1.85))
  /** @type {any} */
  const whole = placed(donor, donor.box, target, composer.ink(base), `glyph ${base}`)
  if (composer.weighted && !composer.partial) {
    if (!atRoot) {
      const [fl, fb, fr, ft] = composer.C.face
      const fillRatio = ((target[2] - target[0]) * (target[3] - target[1])) / Math.max((fr - fl) * (ft - fb), 1)
      if (fillRatio > 0.15 && fillRatio < 0.85) whole.inkLength = partInk(donor) / Math.sqrt(fillRatio)
    }
    const stroke = composer.stroke
    composer.balance([whole])
    composer.stroke = stroke
  } else if (composer.staticFace && !composer.partial) {
    const stem = composer.stem0
    const ratio = [0, 1].map(axis => stem[axis][1] / stem[axis][0] - 1)
    const scale = [
      (whole.target[2] - whole.target[0]) / Math.max(whole.source[2] - whole.source[0], 1e-6),
      (whole.target[3] - whole.target[1]) / Math.max(whole.source[3] - whole.source[1], 1e-6),
    ]
    const ink = (/** @type {number} */ w) => {
      whole.weight = [w, w]
      return raster([whole], 32).reduce((sum, value) => sum + value, 0)
    }
    const dir = ink(1) >= ink(0) ? 1 : -1
    const limit = dir > 0 ? STATIC_WEIGHT : STATIC_WEIGHT / 2
    whole.weight = [0, 1].map(axis => {
      if (scale[axis] >= 0.98 || ratio[axis] <= 0) return 0
      return dir * Math.min(limit, (1 / scale[axis] - 1) / ratio[axis])
    })
  }
  const stripped = stripTopRoof(donor, whole.weight)
  if (!stripped) return null
  const bodyPart = {
    ...placed(stripped.part, stripped.part.box, mapped(stripped.part.box, donor.box, whole.target), partInk(stripped.part), `body from ${base}`, [0, 0]),
    fixed: true,
  }
  const [dx0, dy0, dx1, dy1] = donor.box, dh = dy1 - dy0
  const topBox = mapped([dx0, stripped.yCut - 0.04 * dh, dx1, dy1], donor.box, whole.target)
  const headParts = composer.node('𠂉', topBox)
  return [...headParts, bodyPart]
}
