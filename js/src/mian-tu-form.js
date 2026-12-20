// @ts-check
import { contourSections, derived, fitted, partInk, partOf, placed, rings } from './geometry.js'
import { outlineDigest } from './sha256.js'
import cuts from './mian-tu-cuts.json' with { type: 'json' }

/** @param {any} n @returns {boolean} */
const isPlainNode = n => Array.isArray(n) && !/** @type {any} */ (n).note

/** Recognize 𭀠 / 𭀣 and their documented or alternate IDS spellings that replace 免/兔's top ⺈ with 𠂉.
 * @param {any} node @returns {'免' | '兔' | null} */
export function mianTuBase(node) {
  if (node === '𭀠') return '免'
  if (node === '𭀣') return '兔'
  if (!isPlainNode(node) || node.length !== 3) return null
  const [op, a, b] = node
  // The dot may surround the encoded character or any undotted spelling.
  if (op === '⿷' && b === '丶' && mianTuBase(a) === '免') return '兔'
  // 𭀠 = ⿱𠂉⿸⿻口丿乚; 𭀣's recorded spelling associates 乚 outside the stack.
  if (op === '⿱' && a === '𠂉' && mianBody(b)) return '免'
  if (op === '⿸' && b === '乚' && plainPair(a, '⿱', '𠂉') && mouthSweep(a[2])) return '免'
  // ⿻⿸𫡏乚口 also accepts the recorded expansion 𫡏 = ⿱𠂉丿.
  if (op === '⿻') {
    const [other, frame] = a === '口' ? [a, b] : b === '口' ? [b, a] : [null, null]
    if (other === '口' && plainPair(frame, '⿸') && frame[2] === '乚' &&
        (frame[1] === '𫡏' || (plainPair(frame[1], '⿱', '𠂉') && frame[1][2] === '丿'))) {
      return '免'
    }
  }
  if (op === '⿱' && a === '𠂉' && plainPair(b, '⿷') && b[2] === '丶' && mianBody(b[1])) return '兔'
  return null
}

/** @param {any} node @param {string} op @param {string} [first] */
function plainPair(node, op, first) {
  return isPlainNode(node) && node.length === 3 && node[0] === op && (first === undefined || node[1] === first)
}

/** @param {any} node */
function mouthSweep(node) {
  return plainPair(node, '⿻') && ((node[1] === '口' && node[2] === '丿') || (node[1] === '丿' && node[2] === '口'))
}

/** @param {any} node */
function mianBody(node) {
  if (plainPair(node, '⿸') && node[2] === '乚' && mouthSweep(node[1])) return true
  if (!plainPair(node, '⿻')) return false
  const frame = node[1] === '口' ? node[2] : node[2] === '口' ? node[1] : null
  return plainPair(frame, '⿸', '丿') && frame[2] === '乚'
}

/** A recognized spelling can share one layout identity only when this face can draw it whole.
 * @param {any} composer @param {any} node @returns {string | null} */
export function mianTuCanonical(composer, node) {
  const base = mianTuBase(node)
  if (!base) return null
  const canonical = base === '免' ? '𭀠' : '𭀣'
  if (excludedTree(composer, node) || [canonical, '𠂉', '口', '丿', '乚', ...(base === '兔' ? ['丶'] : [])].some(ch => composer.excluded(ch))) return null
  if (composer.glyphRecord(canonical)) return canonical
  if ([base, '矢'].some(ch => composer.excluded(ch))) return null
  const config = styles[composer.fontStyle]
  const record = composer.glyphRecord(base), arrow = composer.glyphRecord('矢')
  return config && record && arrow && outlineDigest(record.p) === config.digests[base] && outlineDigest(arrow.p) === config.digests.矢
    ? canonical : null
}

/** @param {any} node @returns {boolean} */
export const usesMianTuForm = node => mianTuBase(node) !== null

// These cuts name native pen-command boundaries in both masters. Unknown outlines
// fall through to ordinary composition instead of applying coordinates to another font.
/** @type {Record<string, any>} */
const styles = cuts.styles

/** @param {any} contour @param {number} index @param {'light' | 'heavy'} master */
function endpoint(contour, index, master) {
  const offset = contour.ops.slice(0, index + 1).reduce((/** @type {number} */ n, /** @type {any} */ op) => n + 2 * op[1], 0)
  return Array.from(contour[master].slice(offset - 2, offset))
}

/** The middle of the head's horizontal stroke at the central stem.
 * @param {any} head @param {number} x @param {'light' | 'heavy'} master */
function barHeight(head, x, master) {
  const crossings = []
  for (const ring of rings(head.contours, head.contours.map((/** @type {any} */ c) => c[master]), 12)) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      if ((ring[i] <= x && ring[j] > x) || (ring[j] <= x && ring[i] > x)) {
        crossings.push(ring[i + 1] + (ring[j + 1] - ring[i + 1]) * (x - ring[i]) / (ring[j] - ring[i]))
      }
    }
  }
  crossings.sort((a, b) => a - b)
  return crossings.length >= 2 ? (crossings.at(-1) + crossings.at(-2)) / 2 : null
}

/** Smooth an inner brush-entry notch or hourglass bulge on a 口 counter so the central 撇 reads as one continuous stroke.
 * @param {any} contour @param {any} smooth */
function smoothCounterContour(contour, smooth) {
  const { from, to } = smooth
  const startOff = contour.ops.slice(0, from).reduce((/** @type {number} */ n, /** @type {any} */ op) => n + 2 * op[1], 0)
  const endOff = contour.ops.slice(0, to + 1).reduce((/** @type {number} */ n, /** @type {any} */ op) => n + 2 * op[1], 0)
  if (smooth.pts) {
    const ops = [...contour.ops.slice(0, from), ...smooth.ops, ...contour.ops.slice(to + 1)]
    const lightRef = endpoint(contour, smooth.anchorOp, 'light')
    /** @type {any} */
    const out = { ...contour, ops }
    for (const master of /** @type {const} */ (['light', 'heavy'])) {
      const ref = endpoint(contour, smooth.anchorOp, master)
      const dx = ref[0] - lightRef[0], dy = ref[1] - lightRef[1]
      const repl = smooth.pts.map((/** @type {number} */ v, /** @type {number} */ i) => v + (i % 2 === 0 ? dx : dy))
      const pts = contour[master]
      out[master] = Float64Array.from([...pts.slice(0, startOff), ...repl, ...pts.slice(endOff)])
    }
    return out
  }
  const { xOp, yOp } = smooth
  const ops = [...contour.ops.slice(0, from), ['L', 1, false], ...contour.ops.slice(to + 1)]
  /** @type {any} */
  const out = { ...contour, ops }
  for (const master of /** @type {const} */ (['light', 'heavy'])) {
    const cx = endpoint(contour, xOp, master)[0]
    const cy = endpoint(contour, yOp, master)[1]
    const pts = contour[master]
    out[master] = Float64Array.from([...pts.slice(0, startOff), cx, cy, ...pts.slice(endOff)])
  }
  return out
}

/** Build the body at its original scale and seat one connected head relative to 口.
 * @param {any} donor @param {any} arrow @param {any} spec @param {number[][]} headRuns */
function replaceHead(donor, arrow, spec, headRuns) {
  const head = derived(arrow, [contourSections(arrow.contours, ...headRuns)])
  const [left, right, top] = spec.mouth
  const [x0, y0, x1, y1] = donor.box, w = x1 - x0, h = y1 - y0
  // The slash reaches below 口's upper-left corner; the horizontal ends just past
  // its right wall. Fit the pair together so their shared join cannot open.
  const target = [Math.max(x0, left - 0.16 * w), top - 0.09 * h, right + 0.025 * w, y1]
  const move = (/** @type {Float64Array} */ points) => Float64Array.from(points, (v, i) => {
    const axis = i % 2
    return target[axis] + (v - head.box[axis]) * (target[axis + 2] - target[axis]) / (head.box[axis + 2] - head.box[axis])
  })
  const seated = derived(head, head.contours.map(c => ({ ...c, light: move(c.light), heavy: move(c.heavy) })))
  const body = contourSections(donor.contours, ...spec.runs)
  if (spec.bridge) {
    const preceding = /** @type {number[][]} */ (spec.runs.slice(0, spec.bridge))
    const command = preceding.reduce((n, [, start, end]) => n + end - start + 1, 0)
    const offset = body.ops.slice(0, command).reduce((/** @type {number} */ n, /** @type {any} */ op) => n + 2 * op[1], 0)
    const lightA = body.light.slice(offset - 2, offset), lightB = body.light.slice(offset, offset + 2)
    for (const master of /** @type {const} */ (['light', 'heavy'])) {
      const points = body[master], a = points.slice(offset - 2, offset), b = points.slice(offset, offset + 2)
      let ax = a[0], nx = spec.neck ? endpoint(donor.contours[spec.neck[0]], spec.neck[1], master)[0] : b[0]
      let topAx = ax, topNx = nx
      const headPoints = Float64Array.from(points)
      if (spec.stem) {
        ax = spec.stem[0] + (a[0] - lightA[0])
        nx = spec.stem[1] + (b[0] - lightB[0])
        topAx = (spec.stemTop ? spec.stemTop[0] : spec.stem[0]) + (a[0] - lightA[0])
        topNx = (spec.stemTop ? spec.stemTop[1] : spec.stem[1]) + (b[0] - lightB[0])
        headPoints[offset - 2] = ax
        headPoints[offset] = nx
      }
      const y = barHeight(seated, (topAx + topNx) / 2, master)
      if (y === null) return null
      if (spec.stemCtrl) {
        const leftCtrlX = spec.stemCtrl[0] + (a[0] - lightA[0])
        const rightCtrlX = spec.stemCtrl[1] + (b[0] - lightB[0])
        const midYLeft = (a[1] + y) / 2, midYRight = (b[1] + y) / 2
        // Replace the straight L into b with a Q curve from topNx down into b.
        const bridge = [leftCtrlX, midYLeft, topAx, y, topNx, y, rightCtrlX, midYRight]
        body[master] = Float64Array.from([...headPoints.slice(0, offset), ...bridge, ...headPoints.slice(offset)])
      } else {
        const bridge = [topAx, y, topNx, y, ...(spec.neck ? [nx, a[1]] : [])]
        body[master] = Float64Array.from([...headPoints.slice(0, offset), ...bridge, ...headPoints.slice(offset)])
      }
    }
    if (spec.stemCtrl) {
      body.ops[command] = ['Q', 2, false]
      body.ops.splice(command, 0, ['Q', 2, false], ['L', 1, false])
    } else {
      body.ops.splice(command, 0, ...Array.from({ length: spec.neck ? 3 : 2 }, () => ['L', 1, false]))
    }
  }
  const smoothList = spec.smoothCounters ?? (spec.smoothCounter ? [spec.smoothCounter] : [])
  const kept = spec.keep.map((/** @type {number} */ i) => {
    const smooth = smoothList.find((/** @type {any} */ s) => s.index === i)
    return smooth ? smoothCounterContour(donor.contours[i], smooth) : donor.contours[i]
  })
  return derived(donor, [...seated.contours, body, ...kept], donor.box)
}

/** Respect exclusions on every explicitly written subtree before replacing its spelling.
 * @param {any} composer @param {any} node @returns {boolean} */
function excludedTree(composer, node) {
  const key = typeof node === 'string' ? node : node.flat(Infinity).join('')
  return composer.excluded(key) || (Array.isArray(node) && node.slice(1).some(child => excludedTree(composer, child)))
}

/** Draw a recognized family spelling with a whole available glyph, or verified native cuts.
 * @param {any} composer @param {any} node @param {number[]} region @param {boolean} [atRoot] */
export function mianTuParts(composer, node, region, atRoot = false) {
  const canonical = mianTuCanonical(composer, node)
  if (!canonical) return null
  if (composer.glyphRecord(canonical)) {
    return typeof node === 'string' ? null : composer.node(canonical, region, atRoot)
  }
  const base = canonical === '𭀠' ? '免' : '兔'
  const config = styles[composer.fontStyle]
  const record = composer.glyphRecord(base), arrow = composer.glyphRecord('矢')
  const part = replaceHead(partOf(record), partOf(arrow), config[base], config.head)
  if (!part) return null
  const target = fitted(part.box, region, atRoot ? composer.C.STRETCH : Math.max(composer.C.STRETCH, 1.85))
  // One part keeps the head, counters, legs and dot on the same weight interpolation
  // through the composer's ordinary balancing, including narrow compound slots.
  return [placed(part, part.box, target, partInk(part), `${canonical} from ${base} and 矢`)]
}
