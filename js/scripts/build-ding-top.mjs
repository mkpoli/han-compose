// Builds `src/ding-top-forms.json`: ⿱丆X for the parts X whose top is a level bar, each as one
// component. 丆 is cut from the face's own 百, where its sweep is short and stands on the bar below;
// X is the face's own drawing, set between that joint and the foot of 百. `box` is where the component
// stands alone in the em, as 百 does.
//   echo '{"sans":{}}' > src/ding-top-forms.json; bun scripts/build-ding-top.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fromUrl, compose } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { mapped } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

const exports = JSON.parse(readFileSync(new URL('../examples/font-mixer/exports.json', import.meta.url), 'utf8'))
const PARTS = [...'皿回巳且旦罒𥃬𦉷日囬貝𦉫']
/** Contours of 百 that draw 丆. A run [contour, from, to] is the sweep where one outline draws it
 *  together with the frame: the points between its two joints with the frame's upper edge. */
const CAPS = {
  sans: [[0], [3]], serif: [[0], [5]], woodblock: [[3], [2, 4, 15]],
  fangsong: [[0, 22, 52]], regular: [[0, 113, 19]], 'pen-writing': [[0, 14, 56]],
}
/** The character that is such a component, by its lower part. */
const NAMES = { 皿: '𮕜', 回: '靣', 𥃬: '𠚑', 日: '百', 囬: '面', 貝: '頁', 𦉫: '而' }
/** 罒 where the face's own is tall and open at the foot: the contours of 買 that draw it, and how far
 *  they are drawn out across and up. */
const NET = { fangsong: [1.08, 1.2], regular: [1.12, 1.25] }
/** How far the joint reaches into the bar of the part below. */
const SINK = 8

let composer, drawn
const compositions = Composer.prototype.compose
Composer.prototype.compose = function (...args) { composer = this; return drawn = compositions.apply(this, args) }

const round = v => Math.round(v * 10) / 10
const letters = ops => ops.map(([kind, points]) => ({ kind, points }))
/** The points `from`…`to` of a contour, running past its start where `to` is less, closed by a line. */
function run({ ops, light, heavy }, from, to) {
  const segments = []
  let at = 0
  for (const { kind, points } of letters(ops)) { segments.push({ kind, points, end: at + points - 1 }); at += points }
  const start = segments.findIndex(s => s.end === from), stop = segments.findIndex(s => s.end === to)
  if (start < 0 || stop < 0) throw new Error(`no on-curve point at ${from} or ${to}`)
  const kept = [['M', 1]], index = [from]
  for (let i = (start + 1) % segments.length; ; i = (i + 1) % segments.length) {
    const s = segments[i]
    kept.push([s.kind === 'M' ? 'L' : s.kind, s.points])
    for (let k = s.end - s.points + 1; k <= s.end; k++) index.push(k)
    if (i === stop) break
  }
  const take = points => index.flatMap(k => [points[2 * k], points[2 * k + 1]])
  return { ops: kept, light: take(light), heavy: take(heavy) }
}
const boxOf = contours => contours.reduce((b, { light }) => {
  for (let i = 0; i < light.length; i += 2) {
    b[0] = Math.min(b[0], light[i]); b[2] = Math.max(b[2], light[i])
    b[1] = Math.min(b[1], light[i + 1]); b[3] = Math.max(b[3], light[i + 1])
  }
  return b
}, [Infinity, Infinity, -Infinity, -Infinity])
const moved = (contours, fx, fy) => contours.map(c => ({ ...c,
  light: [...c.light].map((v, i) => (i % 2 ? fy : fx)(v)), heavy: [...c.heavy].map((v, i) => (i % 2 ? fy : fx)(v)) }))
/** The height of the topmost ink of `contours` at `x`, read off the straight or curved edges. */
function topAt(contours, x) {
  let top = -Infinity
  for (const { light } of contours) for (let i = 0; i < light.length; i += 2) {
    const j = (i + 2) % light.length, [x0, y0, x1, y1] = [light[i], light[i + 1], light[j], light[j + 1]]
    if (x0 !== x1 && Math.min(x0, x1) <= x && x <= Math.max(x0, x1)) top = Math.max(top, y0 + (y1 - y0) * (x - x0) / (x1 - x0))
  }
  return top
}
const spell = contours => contours.map(({ ops, light, heavy }) => {
  const text = ops.map(([kind, points]) => kind + (kind === 'Q' ? points : '')).join('')
  const a = [...light].map(round), b = [...heavy].map(round)
  return a.every((v, i) => v === b[i]) ? [text, a] : [text, a, b]
})

const out = {}
for (const [style, cuts] of Object.entries(CAPS)) {
  const source = fromUrl(exports[style])
  await source.ready()
  const outlines = async text => {
    await compose(source, text, { fontStyle: style })
    const whole = composer.glyph(text)
    if (whole) return whole.contours
    return drawn.flatMap(part => moved(part.part.contours, ...[0, 1].map(axis => {
      const [a, b] = [part.source[axis], part.source[axis + 2]], [c, d] = [part.target[axis], part.target[axis + 2]]
      return v => c + (v - a) * (d - c) / (b - a)
    })))
  }
  const hundred = await outlines('百'), whole = boxOf(hundred), foot = whole[1], stands = mapped(drawn[0].target, composer.face, constants.face)
  const cap = cuts.map(([i, from, to]) => from === undefined ? hundred[i] : run(hundred[i], from, to))
  // The sweep ends in the last contour's lowest point or closing line; its middle is the joint.
  const sweep = cap.at(-1).light, n = sweep.length
  const low = boxOf([cap.at(-1)])[1]
  const ends = cuts.at(-1).length > 1 ? [[sweep[0], sweep[1]], [sweep[n - 2], sweep[n - 1]]]
    : [...Array(n / 2).keys()].map(i => [sweep[2 * i], sweep[2 * i + 1]]).filter(([, y]) => y < low + 30)
  const joint = [0, 1].map(axis => ends.reduce((s, p) => s + p[axis], 0) / ends.length)
  out[style] = {}
  for (const part of PARTS) {
    const net = part === '罒' && NET[style]
    const below = net ? moved((await outlines('買')).slice(4, 8), v => 500 + (v - 500) * net[0], v => v * net[1]) : await outlines(part), box = boxOf(below), top = topAt(below, joint[0])
    // A low part (罒) keeps its height; a tall one is shortened to end where it ends by itself, or
    // where 百 does.
    const room = joint[1] + SINK, height = top - box[1]
    const bottom = height <= room - foot ? room - height : Math.max(box[1], foot)
    const scale = (room - bottom) / height
    const set = moved(below, v => v, y => bottom + (y - box[1]) * scale), frame = boxOf([...cap, ...set])
    // Set in the common face as 百 is in the face's own, and in the middle of its height where it is lower; no wider or taller than the face.
    const at = mapped(frame, whole, stands).map((v, i) => i < 2 ? Math.max(v, constants.face[i]) : Math.min(v, constants.face[i]))
    const drop = Math.max(0, (at[1] - stands[1]) / 2)
    out[style]['⿱丆' + part] = { box: [at[0], at[1] - drop, at[2], at[3] - drop].map(round), donors: ['百', net ? '買' : part], parts: [spell(cap), spell(set)] }
    const name = NAMES[part]
    if (!name) continue
    await compose(source, name, { fontStyle: style })
    // The character is drawn so where the face has no glyph of it; where it has one, `glyph` says so.
    out[style]['⿱丆' + part][composer.own(name) || composer.glyphRecord(name)?.G || composer.glyph(name) ? 'glyph' : 'name'] = name
  }
  console.log(style, 'joint', joint.map(Math.round).join(','), 'foot', Math.round(foot))
}
writeFileSync(new URL('../src/ding-top-forms.json', import.meta.url), JSON.stringify(out) + '\n')
process.exit()
