// @ts-nocheck
import { cutContours, derived, fitted, mapped, partInk, partOf, placed, union } from './geometry.js'
import { hexOf } from './sha256.js'

// R+07AB (https://rare.glyphatlas.org/ja/entry/1963), Mika-jinja (Misato, Saitama)
// hanging plaque (Taisuke.Kasuya, CC BY-SA 4.0,
// https://commons.wikimedia.org/wiki/File:Mika-jinja(Misato,Saitama)_Hengaku.jpg).
// Assembles ⿱艹⿺夌玉 across all six faces using each face's standard 艹,
// the upper ⿱土儿 of 夌 (or narrow 土八 of 綾 in Zhuque Fangsong / 夌 in Woodblock),
// the native enclosing 夂 from 麵 (處 in Woodblock, 处 in Zhuque Fangsong), and
// weight-balanced 玉 proportioned after 𦼆 and 𭐨.
// Related encoded forms 𦼆 (⿱艹⿺麦玉) and 𭐨 (⿺夌主) show the same enclosing structure.

const faces = {
  sans: {
    grass: [62, 654, 941, 846],
    top: { host: '夌', contours: [0, 1, 2, 7, 8], digest: '2af35d6a2656cd6734dd76098369a88f1b5668a597c8fa22f452db9f39c4e424', box: [62, 290, 462, 636], weight: [1.20, 0.70] },
    foot: { host: '麵', contours: [1, 2, 4, 5], digest: '06770e5c308b82d94f8b5fe611129bcf0fba8afcb6a5129961adb963fd97afe8', box: [29, -80, 964, 334], weight: [0, 0.20] },
    jade: [484, 54, 956, 626],
  },
  serif: {
    grass: [44, 656, 957, 844],
    top: { host: '夌', contours: [0, 1, 2, 3, 8], digest: '7aaa7594c18c9954eebb712bd3978c012a5f27170b943747394b6011b8c282fc', box: [66, 292, 468, 630], weight: [1.25, 0.80] },
    foot: { host: '麵', contours: [9, 11, 12, 13], digest: 'ff0fbc45535f7b38f2439fa06cd31d639d8f0d6a4fbfc2a2df1fd737fc91f3e3', box: [37, -78, 975, 332], weight: [0, 0.20] },
    jade: [488, 52, 958, 632],
  },
  woodblock: {
    grass: [73, 636, 936, 878],
    top: { host: '夌', contours: [2, 3], digest: 'ec4122ab28ee05f9d872cab24828700d04438c07e67ada1a3c9d93c271ccb2ae', box: [64, 294, 466, 624], weight: [0.55, 0.35] },
    foot: { host: '處', contours: [0, 2], digest: '2a944fb12498cce9ad85a3b460e4893079fe763b3a8776b7442123707da68e8b', box: [46, -112, 948, 358], weight: [0.15, 0.15] },
    jade: [496, 52, 946, 614],
    jadeWeight: [0.65, 0.25],
    fixedWeight: true,
  },
  fangsong: {
    grass: [91, 616, 904, 840],
    top: { host: '綾', contours: [0, 7], digest: 'f8a272f3c7b7dcbedde4eab5da0c6f97dabbc754cbaa38265b1bff32c5e11352', box: [76, 300, 462, 624], weight: [0.55, 0.35] },
    foot: { host: '处', contours: [0, 2], digest: '9f0a3965c175b4ecde5b44b6626b47f2f9241831bc1fbf350e15ba8ce2a3cdd9', box: [36, -92, 955, 384], weight: [0.25, 0.25] },
    jade: [496, 46, 948, 608],
    jadeWeight: [0.45, 0.20],
    fixedWeight: true,
  },
  regular: {
    grass: [128, 624, 868, 824],
    top: { host: '夌', contours: [2], digest: '7f629b89013b0cd88c04391d2094c0a8d89fdb2ab49bc76a2c7692c3e8a8dda8', box: [84, 284, 464, 614], weight: [1.05, 0.55] },
    foot: { host: '麵', contours: [0, 1], digest: 'ed53c4ad4f73b97a25d65ff588dec58dbb4d494673542185ed4861f8cc04f8ed', box: [56, -70, 960, 314] },
    jade: [496, 74, 946, 610],
    jadeWeight: [0.60, 0.25],
    fixedWeight: true,
  },
  'pen-writing': {
    grass: [108, 612, 890, 830],
    top: { host: '夌', contours: [0], digest: '1f6225db987f9a178fc4d8979c113c9bde1850d3360a70b5d84388e6abe98272', box: [76, 260, 464, 608], weight: [-0.48, -0.28] },
    foot: { host: '麵', contours: [8, 10], digest: 'e9730770b34d2f5a33019030e0ba856b9847620cc244e636aabb96c6a5b2890b', box: [40, -82, 969, 326] },
    jade: [494, 52, 948, 602],
    jadeWeight: [-0.42, -0.20],
    fixedWeight: true,
  },
}

const digests = new WeakMap()

function recordDigest(rec) {
  let d = digests.get(rec)
  if (!d) { d = hexOf(JSON.stringify(rec.p)); digests.set(rec, d) }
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
  return cutContours(partOf(rec), entry.contours)
}

function fitContours(part, target, weight = null) {
  if (!target && !weight) return part.contours
  const [sx0, sy0, sx1, sy1] = part.box
  const [tx0, ty0, tx1, ty1] = target ?? part.box
  const kx = (tx1 - tx0) / (sx1 - sx0), ky = (ty1 - ty0) / (sy1 - sy0)
  const [wx, wy] = weight ?? [0, 0]
  const mapPoints = (light, heavy) => {
    const out = new Float64Array(light.length)
    for (let i = 0; i < light.length; i += 2) {
      const px = light[i] + wx * (heavy[i] - light[i])
      const py = light[i + 1] + wy * (heavy[i + 1] - light[i + 1])
      out[i] = tx0 + (px - sx0) * kx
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
    ...fitContours(foot, spec.foot.box, spec.foot.weight),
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
  const bodyPart = placed(body, body.box, mapped(body.box, bounds, frame), partInk(body), `enclosing 夌 from ${spec.top.host}+${spec.foot.host}`)
  if (spec.fixedWeight || fullScale) bodyPart.fixed = true
  const jadePart = placed(jade, jade.box, mapped(spec.jade, bounds, frame), composer.ink('玉'), 'glyph 玉')
  if (spec.fixedWeight) jadePart.fixed = true
  return [...capParts, bodyPart, jadePart]
}
