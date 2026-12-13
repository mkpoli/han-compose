// @ts-nocheck
import { contourSections, derived, EM_BOX, mapped, partOf, placed, pointsBox, union } from './geometry.js'
import { hexOf } from './sha256.js'

// Native 井 outlines from the six exports in examples/font-mixer/exports.json.
// Noto Sans/Serif CJK, Zhuque Fangsong and Kureedo: SIL OFL 1.1;
// TW-Kai: Open Government Data License 1.0; Nom Na Tong: MIT.
// Each group follows the original boundary of one upright or crossbar.
const cuts = {
  sans: { digest: 'df88b8cac7c85059ee8a7a81c77e81010a91623b55adca910ab77a6de03088fd' },
  serif: { digest: '13325e3867e1cb3a3c6af172fd8af2199242f9a889ce81804d001fc203e722f5' },
  woodblock: { digest: '699ad733fbba5143e257c043b95789f0554ecf7b43e885585e1b8d20f56b52db', groups: [
    [[1,21,25], [1,31,32], [1,37,40], [1,0,1], [0,2,3]],
    [[1,2,7], [1,11,12], [1,16,20], [0,0,1]],
    [[1,7,11], [0,1,2], [1,32,37], [1,1,2]],
    [[1,12,16], [1,20,21], [1,25,31], [0,3,3], [0,0,0]],
  ] },
  fangsong: { digest: 'a6b9cc95e8284e122516a8c0f793863edadf808c991ed5d8a3148a1906c6b30a', groups: [
    [[0,9,10], [0,16,29], [1,2,4], [0,71,75], [0,0,3]],
    [[0,30,43], [0,51,52], [0,63,70], [1,0,1]],
    [[0,3,9], [1,4,4], [1,0,0], [0,52,63], [0,70,71]],
    [[0,10,16], [0,29,30], [0,43,51], [1,1,2]],
  ] },
  regular: { digest: '735d44a1264eae25c57fd49a7acb674253432901d7d875d5345f929c9b9d6e9c', groups: [
    [[0,0,3], [0,15,30], [1,3,5], [1,0,0], [0,90,107]],
    [[0,31,50], [0,62,63], [0,78,89], [1,1,2]],
    [[0,107,120], [0,0,0], [1,0,1], [0,63,78], [0,89,90]],
    [[0,3,15], [0,30,31], [0,50,62], [1,2,3]],
  ] },
  'pen-writing': { digest: '039d29ea5f9f19233fab353db3fb49ba4d3c388b9ed42c85b2f389e6fdf86dd9', groups: [
    [[0,20,26], [0,35,38], [0,49,53], [1,2,4]],
    [[0,13,19], [1,0,1], [0,54,59], [0,0,0], [0,6,7]],
    [[0,0,6], [1,1,2], [0,38,49], [0,53,54]],
    [[0,7,13], [0,19,20], [0,26,35], [1,4,4], [1,0,0]],
  ] },
}

export function riverWellParts(composer, children, region) {
  if (children.length !== 2 || children[0] !== '川' || children[1] !== '井') return null
  const cut = cuts[composer.fontStyle]
  if (!cut || ['⿻川井', '川', '井'].some(ch => composer.excluded(ch))) return null
  const records = children.map(ch => composer.glyphRecord(ch))
  if (records.some(r => r?.v !== 1) || hexOf(JSON.stringify(records[1].p)) !== cut.digest) return null
  const [river, well] = records.map(r => partOf(r))
  if (river.contours.length !== 3) return null
  const uprights = river.contours.toSorted((a, b) => pointsBox(a.light)[0] - pointsBox(b.light)[0])
  const grid = cut.groups ? cut.groups.map(group => contourSections(well.contours, ...group)) : well.contours
  const frame = union([river.box, well.box]), width = frame[2] - frame[0]
  // Five separate columns leave both falling strokes room down to their tips.
  // Crossbars span all five columns; every stroke retains its height.
  const column = (contour, index) => {
    const box = pointsBox(contour.light), span = box[2] - box[0]
    const scale = Math.min(1, .15 * width / span)
    const center = frame[0] + (.1 + .2 * index) * width
    const move = points => Float64Array.from(points, (v, i) => i % 2 ? v : center + (v - (box[0] + box[2]) / 2) * scale)
    return { ...contour, light: move(contour.light), heavy: move(contour.heavy) }
  }
  const bar = contour => {
    const box = pointsBox(contour.light)
    const move = points => Float64Array.from(points, (v, i) => i % 2 ? v : frame[0] + (v - box[0]) * width / (box[2] - box[0]))
    return { ...contour, light: move(contour.light), heavy: move(contour.heavy) }
  }
  return [derived(river, uprights.map((c, i) => column(c, 2 * i))),
    derived(well, grid.map((c, i) => i < 2 ? column(c, 2 * i + 1) : bar(c)))]
    .map((part, i) => placed(part, part.box, mapped(part.box, EM_BOX, region), composer.ink(children[i]), `${children[i]} interleaved`))
}
