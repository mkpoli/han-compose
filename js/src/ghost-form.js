// @ts-nocheck
import { contourSections as outline, derived, fitted, mapped, partInk, partOf, placed, raster } from './geometry.js'
import { outlineDigest } from './sha256.js'

const shapes = {
  sans: '07d71184809452c72c1d7d80f08b6c1cbfc6924796d8e05e9686d247181d1f87',
  serif: 'fda4724c426f133d57a9c35ca5f3ac275b0f9fa4b0222e9a9dec47276d0e3ee5',
  fangsong: 'd39dd61a30e82f71d7402168fdfacfad844b26f8d0e66365330d7a73ba0ae178',
  regular: '5411a88991f43d7429dc7632154ca0dfe225cab16ae74404e7c8b3e5a8fce58a',
  'pen-writing': '38b1dc3352cbb98e7ad0cf6520d378681036fca610f6c3c236804f8b4eb7c5a8',
  woodblock: 'f6fc1b19884c2bb14510cb7d2fe398cba6761e3030791394f639f2c94361bbcf',
}

const GHOST_HEADS = new Set(['田', '由', '甶', '𦥓'])
const GHOST_TAILS = new Set(['厶', '丶'])

export const usesGhostForm = (node, style) => Object.hasOwn(shapes, style) &&
  node[0] === '⿷' && node[1]?.[0] === '⿱' && GHOST_HEADS.has(node[1][1]) &&
  node[1][2] === '儿' && GHOST_TAILS.has(node[2]) && !node.note && !node[1].note

function operandContours(c, style) {
  if (style === 'sans') {
    // Contour 1 is the short stroke above 田. Contours 2, 6, 7 form 厶.
    return [[c[3], c[4], c[5], c[8]], [c[0], c[9]], [c[2], c[6], c[7]]]
  }
  if (style === 'serif') {
    // Contour 8 is the short stroke above 田. Contour 7 is the dot in 厶.
    return [[c[0], c[1], c[2], c[3], c[5]], [c[9], c[10]], [c[4], c[6], c[7]]]
  }
  if (style === 'regular') {
    // 田 and both legs share an outline. Bridge the top stroke (commands 21–40)
    // and keep the four counters with 田. 厶 already has its own contour.
    return [
      [outline(c, [0, 0, 21], [0, 40, 65], [0, 116, 117]), ...c.slice(1, 5)],
      [outline(c, [0, 117, 142], [0, 0, 0]), outline(c, [0, 65, 116])],
      [c[5]],
    ]
  }
  if (style === 'woodblock') {
    // Bridge the top tick on c0 (commands 8–12) and split 厶 (commands 11–22) from the right leg c5.
    return [
      [outline(c, [0, 0, 8], [0, 12, 15]), ...c.slice(1, 5)],
      [c[6], outline(c, [5, 0, 11], [5, 22, 30])],
      [outline(c, [5, 11, 22])],
    ]
  }
  if (style === 'pen-writing') {
    // 田 and both legs share contour 0. Bridge the top stroke (commands 16–20)
    // and separate the left and right legs below 田. 厶 is already contour 5.
    return [
      [outline(c, [0, 8, 16], [0, 20, 34], [0, 39, 40]), ...c.slice(1, 5)],
      [outline(c, [0, 34, 39]), outline(c, [0, 40, 45], [0, 0, 8])],
      [c[5]],
    ]
  }
  // FangSong joins all three operands. The inner edge of the hook and the
  // upper edge of 厶 share counter 1. Cut both at the same endpoints.
  return [
    [outline(c, [0, 5, 19], [0, 30, 45], [1, 3, 7], [0, 90, 91]), c[2], c[3]],
    [outline(c, [0, 91, 95], [0, 0, 5]), outline(c, [0, 63, 90], [1, 7, 11])],
    [outline(c, [0, 45, 63], [1, 11, 13], [1, 0, 3])],
  ]
}

const STATIC_WEIGHT = 0.75

export function ghostParts(composer, node, region, atRoot = false) {
  const style = composer.fontStyle
  if (!usesGhostForm(node, style)) return null
  const head = node[1][1], tail = node[2]
  if (['鬼', '儿', head, tail].some(ch => composer.excluded(ch))) return null
  const record = composer.glyphRecord('鬼')
  if (!record || outlineDigest(record.p) !== shapes[style]) return null
  const donor = partOf(record)
  const pieces = operandContours(donor.contours, style).map(contours => derived(donor, contours))
  const headless = head === '田'
  // Standalone keeps donor's full frame (removing only the top stroke for headless 田). Nested inside
  // a compound, fit the headless body's actual ink box so the deleted top stroke leaves no empty gap.
  const body = (!headless || atRoot) ? donor : derived(donor, pieces.flatMap(p => p.contours))
  const target = atRoot
    ? fitted(body.box, region, composer.C.STRETCH)
    : fitted(body.box, region, Math.max(composer.C.STRETCH, 1.85))
  const whole = placed(body, body.box, target, composer.ink('鬼'), 'glyph 鬼')
  // Keep one balanced weight across all three cuts in both variable and static faces.
  if (composer.weighted && !composer.partial) {
    // Nested inside a compound, approximate full-character density so balance() does not
    // over-embolden the right-hand component as if it stood alone.
    if (!atRoot) {
      const [fl, fb, fr, ft] = composer.C.face
      const fillRatio = ((target[2] - target[0]) * (target[3] - target[1])) / Math.max((fr - fl) * (ft - fb), 1)
      if (fillRatio > 0.15 && fillRatio < 0.85) whole.inkLength = partInk(body) / Math.sqrt(fillRatio)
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
    const ink = w => {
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
  const legs = {
    ...placed(pieces[1], pieces[1].box, mapped(pieces[1].box, body.box, whole.target), partInk(pieces[1]), '儿 from 鬼', whole.weight),
    fixed: true,
  }
  // Alternate heads (由, 甶, 𦥓) have bottom side-stroke overhangs below their bottom bar, so extend
  // their box slightly past 田's bottom so the bottom horizontal bar seats cleanly onto 儿's stems.
  const headDrop = Math.round((pieces[0].box[3] - pieces[0].box[1]) * 0.11)
  const headParts = headless
    ? [{
        ...placed(pieces[0], pieces[0].box, mapped(pieces[0].box, body.box, whole.target), partInk(pieces[0]), '田 from 鬼', whole.weight),
        fixed: true,
      }]
    : composer.node(head, mapped([pieces[0].box[0], pieces[0].box[1] - headDrop, pieces[0].box[2], donor.box[3]], body.box, whole.target))
  let tailParts
  if (tail === '厶') {
    tailParts = [{
      ...placed(pieces[2], pieces[2].box, mapped(pieces[2].box, body.box, whole.target), partInk(pieces[2]), '厶 from 鬼', whole.weight),
      fixed: true,
    }]
  } else {
    // Dot (丶) inside 鬼's 厶 cavity: keep a compact dot proportion so it does not bloat to fill 厶's box.
    const [x0, y0, x1, y1] = pieces[2].box
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    const dw = (x1 - x0) * 0.45, dh = (y1 - y0) * 0.55
    tailParts = composer.node(tail, mapped([cx - dw / 2, cy - dh / 2, cx + dw / 2, cy + dh / 2], body.box, whole.target))
  }
  return [...headParts, legs, ...tailParts]
}
