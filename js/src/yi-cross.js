// @ts-nocheck
import { derived, mapped, partInk, partOf, placed } from './geometry.js'
import { outlineDigest } from './sha256.js'

// The unencoded 弋 form uses the same 十 and hook as ⿽戈十 (𢦏).
// FangSong draws 𢦏 as the frame of 戴. Its inner 異 is outside the selection.
const forms = {
  sans: { digest: '288ba324a0ea985a918e09abd9947e698dac750c01cc2b457831ffc6bd961454', outer: [0, 1, 2], ge: [0, 1, 2, 5], ten: [3, 4] },
  serif: { digest: 'fa062e5643837b35a651f5abd7ceaf9080696a927c8277825e1efafd71befd4d', outer: [0, 2, 3], ge: [0, 2, 3, 4], ten: [1, 5] },
  fangsong: { digest: '5773c16482963c82cbab6dbfca1c973a03a991a704f1da033ee169c12b82b9e9', dot: 7,
    hook: [[0, 3], [6, 14], [32, 59], [70, 80]], cross: [[14, 32]] },
  regular: { digest: 'dd9234e2890a4a04ae1775bfa9fb353d1fa07bdc5062b59dd744926e3ff1bc15', dot: 1,
    hook: [[0, 7], [30, 48], [57, 70], [77, 80]], cross: [[7, 30]] },
  'pen-writing': { digest: '423934c9b0a7cabd662efa1c5889ebc16db6e523107f6265d45d84942646ba14', dot: 1,
    hook: [[13, 31], [42, 60], [100, 133]], cross: [[60, 100]] },
  woodblock: { digest: '8d56b51b0ba5e004705499667652788364cc916c8cdfe49a85a663e99612b203', dot: 1,
    hook: [[0, 8], [13, 24], [38, 45], [48, 50]], cross: [[24, 38]] },
}

// 哉 has its own 十 and 口 proportions. Cut the complete enclosing form here
// so a separately fitted 口 cannot move away from its place under the bar.
const mouthForms = {
  sans: { digest: 'f62d491b2d56af0b5ddcbbc42d8b10899a06abdd5b78e38172113d4bd29f2216', outer: [0, 1, 2], ten: [3, 4], mouth: [5, 6] },
  serif: { digest: '849660d4e2cdb8a0ea2f3b54d5fa3cdafa334a3a827a6e4670c82774aa774b97', outer: [0, 2, 3], ten: [1, 8], mouth: [5, 6, 7] },
  fangsong: { digest: 'cbfce3964da36b6835971cdfb9366db3e8e1577507adc1dc23ba890b89954213', dot: 3, mouth: [1, 2],
    hook: [[0, 5], [9, 23], [52, 78], [86, 95]], cross: [[23, 52]] },
  regular: { digest: 'c93f94fd2a3550e200437b2fe1177db59fdfc27244f48ca896bf54e7e035b367', dot: 3, mouth: [1, 2],
    hook: [[34, 73], [91, 121], [132, 152]], cross: [[0, 34], [152, 152]] },
  'pen-writing': { digest: '38b47be4b31c3ed96de2546e03122a6e57c5118f95396e1d64be9821f6915aaa', dot: 1, mouth: [2, 3],
    hook: [[0, 13], [36, 46], [50, 60], [66, 67]], cross: [[13, 36]] },
  woodblock: { digest: '0de3540b4bbb5717ac08d37a6369a82de1741812fa80491acfb4c0333bb6d8d9', body: 2, dot: 3, mouth: [0, 1],
    hook: [[0, 10], [14, 28], [43, 49]], cross: [[28, 43]] },
}

const isYiCross = node => node?.[0] === '⿽' && node[1] === '弋' && node[2] === '十' && !node.note

export function yiCrossDonor(node, style) {
  if (!forms[style]) return null
  if (node[0] === '⿹' && node[2] === '口' && !node.note && isYiCross(node[1])) return '哉'
  return isYiCross(node) ? (style === 'fangsong' ? '戴' : '𢦏') : null
}

// In the joined outlines, reconnect the boundaries of the hook on either side
// of the omitted slash. Each range runs between two on-curve command endpoints.
function cutContour(contour, ranges) {
  const ops = [], light = [], heavy = []
  let offset = 0, section = 0
  for (const [i, command] of contour.ops.entries()) {
    const next = offset + 2 * command[1]
    const [start, end] = ranges[section]
    if (i >= start) {
      const from = i === start ? next - 2 : offset
      ops.push(i === start ? [section ? 'L' : 'M', 1, false] : command)
      light.push(...contour.light.subarray(from, next))
      heavy.push(...contour.heavy.subarray(from, next))
    }
    if (i === end && ++section === ranges.length) break
    offset = next
  }
  return { ops, light: Float64Array.from(light), heavy: Float64Array.from(heavy), width: contour.width }
}

export function yiCrossParts(composer, node, region) {
  const style = composer.fontStyle, host = yiCrossDonor(node, style)
  if (!host || [host, '弋', '十'].some(ch => composer.excluded(ch)) || (host === '哉' && composer.excluded('口'))) return null
  const record = composer.glyphRecord(host), form = (host === '哉' ? mouthForms : forms)[style]
  if (!record || outlineDigest(record.p) !== form.digest) return null
  const donor = partOf(record), c = donor.contours, main = c[form.body ?? 0]
  const groups = form.outer
    ? [form.outer.map(i => c[i]), form.ten.map(i => c[i])]
    : [[cutContour(main, form.hook), c[form.dot]], [cutContour(main, form.cross)]]
  if (form.mouth) groups.push(form.mouth.map(i => c[i]))
  // The FangSong reference stretches the 戴 frame to its cell. The four whole
  // glyphs are fitted and weighted by the normal native-glyph path.
  const whole = host === '戴' ? placed(donor, donor.box, region, composer.ink(host), 'instance 戴')
    : composer.place(donor, region, composer.ink(host), 'glyph ' + host)
  if (composer.weighted && !composer.partial) {
    const stroke = composer.stroke
    composer.balance([whole])
    composer.stroke = stroke
  }
  composer.nativeEnclosures.add('⿽弋十')
  return groups.map((group, index) => {
    const part = derived(donor, group)
    const target = mapped(part.box, donor.box, whole.target)
    return { ...placed(part, part.box, target, partInk(part), '弋十口'[index] + ' from ' + host, whole.weight), fixed: true }
  })
}

// Designed lowered-crossbar, right-shifted ⿽ outer frame for 弋 (all six faces) and 戈 (sans/serif),
// cut from 𢦏 (or 戴 in FangSong) so arbitrary ⿽弋X / ⿽戈X get the same generous upper-left opening as 𢦏.
export function yiLowerRightDonor(node, style) {
  const form = forms[style]
  if (!form || node?.[0] !== '⿽' || node.note) return null
  if (node[1] !== '弋' && !(node[1] === '戈' && form.ge)) return null
  return style === 'fangsong' ? '戴' : '𢦏'
}

export function yiLowerRightFrame(composer, ch, region) {
  if (ch !== '弋' && ch !== '戈') return null
  const style = composer.fontStyle, form = forms[style]
  if (!form || (ch === '戈' && !form.ge)) return null
  const host = style === 'fangsong' ? '戴' : '𢦏'
  if ([host, ch].some(c => composer.excluded(c))) return null
  const record = composer.glyphRecord(host)
  if (!record || outlineDigest(record.p) !== form.digest) return null
  const donor = partOf(record), c = donor.contours, main = c[form.body ?? 0]
  const contours = ch === '戈'
    ? form.ge.map(i => c[i])
    : form.outer
      ? form.outer.map(i => c[i])
      : [cutContour(main, form.hook), c[form.dot]]
  const part = derived(donor, contours)
  const target = mapped(part.box, donor.box, region)
  return [placed(part, part.box, target, composer.ink(host), `${ch} from ${host}`)]
}
