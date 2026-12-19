// @ts-nocheck
import { contourSections, cutContours, derived, fitted, mapped, partInk, partOf, placed, union } from './geometry.js'
import { outlineDigest } from './sha256.js'

// R+07AB (https://rare.glyphatlas.org/ja/entry/1963), Mika-jinja (Misato, Saitama)
// hanging plaque (Taisuke.Kasuya, CC BY-SA 4.0,
// https://commons.wikimedia.org/wiki/File:Mika-jinja(Misato,Saitama)_Hengaku.jpg).
// Assembles ⿱艹⿺夌玉 across all six faces using each face's standard 艹,
// the upper ⿱土儿 of 夌 (圥 in Woodblock, 贊 upper-right 先 minus its top-left 丿 in Zhuque Fangsong),
// the enclosing 夂 from 處 or 麵, and 玉 proportioned after 𦼆 and 𭐨.
// Related encoded forms 𦼆 (⿱艹⿺麦玉) and 𭐨 (⿺夌主) show the same enclosing structure.

const faces = {
  sans: {
    grass: [62, 654, 941, 846],
    top: { host: '夌', contours: [0, 1, 2, 7, 8], digest: 'f907343a170b6a67d7ef46fc57585f262a9d6a0236c9abb6cc7bb507b4e84879', box: [62, 290, 462, 636], weight: [1.20, 0.70] },
    foot: { host: '麵', contours: [1, 2, 4, 5], digest: 'af5e16e86d3cb30d8088f2411d2434ee1a25d3952a9a257e2d00e00c82bad2d3', box: [29, -80, 964, 334], weight: [0, 0.20] },
    jade: [484, 54, 956, 626],
  },
  serif: {
    grass: [44, 656, 957, 844],
    top: { host: '夌', contours: [0, 1, 2, 3, 8], digest: 'e8dc64164e2c4e81cc5a562ec30b34ded61171ad619e8150b0cd944c6c054f27', box: [66, 292, 468, 630], weight: [1.25, 0.80] },
    foot: { host: '麵', contours: [9, 11, 12, 13], digest: '564f2b4c7e488762a3e1e1e476318ce38b3d9a8b24b89a0702511b2b0362aa48', box: [37, -78, 975, 332], weight: [0, 0.20] },
    jade: [488, 52, 958, 632],
  },
  woodblock: {
    grass: [73, 636, 936, 878],
    top: { host: '圥', contours: [0], digest: '7661f3003b59a6e2575594c73b06efe1b0c67ba3ea7f134f48b125997d5e8b87', box: [52, 298, 468, 636], weight: [1.25, 1.35] },
    // In 處, contour 2 encloses the whole 夂 and contour 0 opens its counter.
    foot: { host: '處', contours: [0, 2], digest: '81164592d755deda2e1c38b40f69569b1113fdcb0dbb69d9d135a598aa031f27', box: [46, -96, 954, 300], sweep: [627, 841, 150] },
    jade: [492, 46, 948, 628],
    jadeWeight: [0.95, 0.55],
    fixedWeight: true,
  },
  fangsong: {
    grass: [90, 608, 908, 818],
    top: { host: '贊', sections: [[6, 0, 13], [6, 26, 83]], digest: '82dd76996a640ac0b959268827ee068e01f67c42e6e614d0e785198827d2e6de', box: [66, 294, 482, 608], weight: [0.15, 0.25] },
    // In 處, contour 1 encloses 夂 with 几 fused at commands 35..71, and contour 2 opens its counter.
    foot: { host: '處', sections: [[1, 0, 34], [1, 72, 82]], contours: [2], digest: '79fe093135f6d0fc80a098e88677fe305934c94a8f3dec6262afd771bb5655e9', box: [52, -96, 954, 304], weight: [-0.08, 0.02], sweep: [535, 746, 175] },
    jade: [452, 36, 940, 604],
    jadeWeight: [0.65, 0.30],
    fixedWeight: true,
  },
  regular: {
    grass: [128, 624, 868, 824],
    top: { host: '夌', contours: [2], digest: '34057904ca1565ffe44c4628fc354a77491e659611feecc63b4f2bf4818e892a', box: [84, 284, 464, 614], weight: [1.05, 0.55] },
    foot: { host: '麵', contours: [0, 1], digest: '9e2861f370ef079b3819d0b7fcd2fc9d66fc7f9f70dc9193d83ce6f2134f9b89', box: [56, -70, 960, 314] },
    jade: [496, 74, 946, 610],
    jadeWeight: [0.60, 0.25],
    fixedWeight: true,
  },
  'pen-writing': {
    grass: [108, 612, 890, 830],
    top: { host: '夌', contours: [0], digest: '111a6d65506f8d3cfeee8aed8bef0ccf3db9a20dbfd00bf3c6e90464763acf79', box: [76, 260, 464, 608], weight: [-0.48, -0.28] },
    foot: { host: '麵', contours: [8, 10], digest: '05275ce6d31c91ebdd331bf916e54d01cdf54b2728b32aa61a2e1b61767e83d3', box: [40, -82, 969, 326] },
    jade: [494, 52, 948, 602],
    jadeWeight: [-0.42, -0.20],
    fixedWeight: true,
  },
}

const digests = new WeakMap()

function recordDigest(rec) {
  let d = digests.get(rec)
  if (!d) { d = outlineDigest(rec.p); digests.set(rec, d) }
  return d
}

export function isShrineJade(node) {
  return Array.isArray(node) && !node.note && node[0] === '⿱' && node[1] === '艹' &&
    Array.isArray(node[2]) && !node[2].note && node[2][0] === '⿺' && node[2][1] === '夌' && node[2][2] === '玉'
}

export function shrineJadeSources(style) {
  const spec = faces[style]
  return spec ? [spec.top.host, spec.foot.host, '玉'] : []
}

function pinnedCut(composer, entry) {
  const rec = composer.glyphRecord(entry.host)
  if (rec?.v !== 1 || rec.f || rec.k || recordDigest(rec) !== entry.digest) return null
  const glyph = partOf(rec)
  if (!entry.sections) return cutContours(glyph, entry.contours)
  return derived(glyph, [
    contourSections(glyph.contours, ...entry.sections),
    ...(entry.contours ?? []).map(i => glyph.contours[i]),
  ])
}

function fitContours(part, target, weight = null, sweep = null) {
  if (!target && !weight) return part.contours
  const [sx0, sy0, sx1, sy1] = part.box
  const [tx0, ty0, tx1, ty1] = target ?? part.box
  // Reserve the extra width under 玉 for the outgoing stroke. Between the fork
  // and the terminal, ease the extra advance from zero to its full value.
  const [fork, terminal, advance] = sweep ?? [0, 0, 0]
  const kx = (tx1 - tx0 - advance) / (sx1 - sx0), ky = (ty1 - ty0) / (sy1 - sy0)
  const [wx, wy] = weight ?? [0, 0]
  const mapPoints = (light, heavy) => {
    const out = new Float64Array(light.length)
    for (let i = 0; i < light.length; i += 2) {
      const px = light[i] + wx * (heavy[i] - light[i])
      const py = light[i + 1] + wy * (heavy[i + 1] - light[i + 1])
      out[i] = tx0 + (px - sx0) * kx
      if (sweep) {
        const t = Math.max(0, Math.min(1, (px - fork) / (terminal - fork)))
        out[i] += advance * t * t * (3 - 2 * t)
      }
      out[i + 1] = ty0 + (py - sy0) * ky
    }
    return out
  }
  return part.contours.map(c => ({
    ...c,
    width: c.width && [c.width[0] * kx, c.width[1] * ky],
    light: weight ? mapPoints(c.light, c.heavy) : mapPoints(c.light, c.light),
    heavy: mapPoints(c.heavy, c.heavy),
  }))
}

function grassCap(composer, node, grassBox, capRegion) {
  const declared = composer.declaredParts('艹', capRegion, false)
  if (declared?.length) return declared
  const cut = composer.host('⿱', 0, '艹', [node[2]], grassBox, true)
  if (cut) return [placed(cut.piece, cut.piece.box, capRegion, composer.ink(cut.record.h), `host ${cut.record.h}`)]
  return composer.node('艹', capRegion)
}

export function shrineJadeParts(composer, node, region) {
  const spec = isShrineJade(node) ? faces[composer.fontStyle] : null
  if (!spec) return null
  if (['艹', '夌', '玉', spec.top.host, spec.foot.host].some(c => composer.excluded(c))) return null
  const top = pinnedCut(composer, spec.top)
  const foot = pinnedCut(composer, spec.foot)
  const jadeRec = composer.glyphRecord('玉')
  if (!top || !foot || jadeRec?.v !== 1 || jadeRec.f || jadeRec.k) return null
  const jadeRaw = partOf(jadeRec)
  const jade = spec.jadeWeight ? derived(jadeRaw, fitContours(jadeRaw, null, spec.jadeWeight)) : jadeRaw
  const body = derived(foot, [
    ...fitContours(top, spec.top.box, spec.top.weight),
    ...fitContours(foot, spec.foot.box, spec.foot.weight, spec.foot.sweep),
  ])
  const offset = top.contours.length
  const strokes = [
    ...(top.strokes ?? []).map(([id, cs]) => [id, [...cs]]),
    ...(foot.strokes ?? []).map(([id, cs]) => [id, cs.map(i => i + offset)]),
  ]
  if (strokes.length) body.strokes = strokes
  const bounds = union([spec.grass, body.box, spec.jade])
  const frame = fitted(bounds, region, composer.C.STRETCH)
  const capRegion = mapped(spec.grass, bounds, frame)
  const capParts = grassCap(composer, node, spec.grass, capRegion)
  if (capParts?.length !== 1) return null
  if (spec.fixedWeight) capParts[0].fixed = true
  const fullScale = frame[2] - frame[0] >= 0.85 * (composer.face[2] - composer.face[0]) &&
    frame[3] - frame[1] >= 0.85 * (composer.face[3] - composer.face[1])
  const bodyOrigin = `enclosing 夌 from ${spec.top.host}+${spec.foot.host}`
  const bodyPart = placed(body, body.box, mapped(body.box, bounds, frame), partInk(body), bodyOrigin)
  if (spec.fixedWeight || fullScale) bodyPart.fixed = true
  const jadePart = placed(jade, jade.box, mapped(spec.jade, bounds, frame), composer.ink('玉'), 'glyph 玉')
  if (spec.fixedWeight) jadePart.fixed = true
  return [...capParts, bodyPart, jadePart]
}
