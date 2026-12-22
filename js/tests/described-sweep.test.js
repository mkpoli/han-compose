// A described lower-left enclosing part that no kin character draws (⿱日⿽𬼂丶 round 頁, R+1C14):
// its upper part stands left of the enclosed part, which stands over the foot.
import { describe, expect, it } from 'bun:test'
import { compose } from '../src/loader.js'
import { componentParts } from '../src/component-forms.js'
import { rings, svgPath, pathMask } from '../src/geometry.js'
import { character, files, layout, ops, records, shards } from './fixtures/small-export.js'
import { sourceOver } from './support.js'

/** A float as IEEE half precision, for the layout's weights. */
function half(value) {
  const f = new Float32Array([value]), u = new Uint32Array(f.buffer)[0]
  const sign = (u >>> 16) & 0x8000, exp = ((u >>> 23) & 0xff) - 127 + 15, mant = (u >>> 13) & 0x3ff
  return value === 0 ? 0 : sign | (exp << 10) | mant
}
/** A layout whose network gives each operator fixed boxes, in thousandths: the weights from the
 *  operator's one-hot feature are the boxes, every other weight and every bias is zero. */
function seats(byOp) {
  const layoutOps = [...ops, '⿽']
  const rows = layoutOps.length + 2 * 81, w = new Uint16Array(rows * 8)
  for (const [op, boxes] of Object.entries(byOp)) boxes.forEach((v, j) => { w[layoutOps.indexOf(op) * 8 + j] = half(v / 1000) })
  const defaults = { ...layout.defaults, '⿽0': [0, 0, 1000, 1000], '⿽1': [0, 0, 1000, 1000] }
  return { ...layout, ops: layoutOps, defaults, seeds: [[{ shape: [rows, 8], data: Buffer.from(w.buffer).toString('base64') }, Buffer.alloc(32).toString('base64')]] }
}
const glyphs = {
  ...records,
  日: character('日', [[150, 0, 850, 60], [150, 380, 850, 440], [150, 740, 850, 800], [150, 0, 220, 800], [780, 0, 850, 800]]),
  // A stem with its foot and the hook rising from the foot's end.
  𬼂: character('𬼂', [[120, 0, 200, 800], [120, 0, 880, 80], [800, 0, 880, 260]]),
  丶: character('丶', [[380, 260, 620, 540]]),
  頁: character('頁', [[200, 120, 800, 180], [200, 740, 800, 800], [200, 120, 260, 800], [740, 120, 800, 800], [260, 430, 740, 490]]),
}
const source = () => sourceOver({
  ...files,
  'layout.json': JSON.stringify(seats({
    '⿽': [40, -80, 480, 840, 520, -80, 960, 840],
    '⿱': [40, 420, 960, 840, 40, -80, 960, 380],
    '⿺': [40, -80, 960, 840, 500, 40, 960, 840],
  })),
  'manifest.json': JSON.stringify({ ...JSON.parse(files['manifest.json']), files: { ...JSON.parse(files['manifest.json']).files, hosts: { bytes: 1 } } }),
  ...shards('g', Object.entries(glyphs)),
})
const right = box => box[0] + box[2], bottom = box => box[1] + box[3]

const interpolate = (contour, weight) => contour.light.map((v, i) => v + (contour.heavy[i] - v) * weight)
const signedArea = points => points.reduce((sum, x, i) => i % 2 ? sum :
  sum + x * points[(i + 3) % points.length] - points[(i + 2) % points.length] * points[i + 1], 0) / 2

describe('a described lower-left enclosure with no kin', () => {
  it('sets the enclosed part beside the upper part, over the foot', async () => {
    const { parts } = await compose(source(), '⿺⿱日⿽𬼂丶頁', { separate: true, exclude: ['赱'] })
    const box = ch => parts.find(p => p.origin.endsWith(` ${ch}`))?.box
    const [sun, sweep, dot, page] = ['日', '𬼂', '丶', '頁'].map(box)
    for (const b of [sun, sweep, dot, page]) expect(b).toBeDefined()
    // 日 keeps to the column left of the box the layout gives 頁, and 頁 has that box's width,
    // level with 日 and not squeezed into a corner or the cup of the sweeping foot below it.
    expect(right(sun)).toBeLessThan(500)
    expect(page[0]).toBeGreaterThan(right(sun))
    expect(page[2]).toBeGreaterThan(300)
    expect(page[1]).toBeLessThan(bottom(sun))
    // It stays above the dot that rises at the foot's right.
    expect(bottom(page)).toBeLessThanOrEqual(dot[1])
    // The sweeping foot sits under the enclosed part.
    expect(sweep[1]).toBeGreaterThanOrEqual(bottom(page))
  })

  it('tucks a right-leaning sweep upper stroke into the left column and clears an overlapping stack', async () => {
    const leaningGlyphs = {
      ...glyphs,
      // Upper stroke leans right to 720 at the top (as in serif/regular 𬼂), tapering left down to the sweeping foot.
      𬼂: character('𬼂', [[640, 650, 720, 800], [320, 320, 420, 650], [100, 0, 920, 80]]),
    }
    const leaningSource = sourceOver({
      ...files,
      'layout.json': JSON.stringify(seats({
        '⿽': [40, -80, 960, 840, 80, 300, 380, 800],
        // Learned stack overlaps vertically (low top 460 > top bottom 420).
        '⿱': [40, 420, 960, 840, 40, -80, 960, 460],
        '⿺': [40, -80, 960, 840, 450, 40, 960, 840],
      })),
      'manifest.json': JSON.stringify({ ...JSON.parse(files['manifest.json']), files: { ...JSON.parse(files['manifest.json']).files, hosts: { bytes: 1 } } }),
      ...shards('g', Object.entries(leaningGlyphs)),
    })
    const { parts } = await compose(leaningSource, '⿺⿱日⿽𬼂丶頁', { separate: true, exclude: ['赱'] })
    const box = ch => parts.find(p => p.origin.endsWith(` ${ch}`))?.box
    const [sun, sweep, dot, page] = ['日', '𬼂', '丶', '頁'].map(box)
    for (const b of [sun, sweep, dot, page]) expect(b).toBeDefined()
    // 頁 keeps full height beside 日 instead of being squashed above the foot.
    expect(page[3]).toBeGreaterThan(600)
    expect(page[0]).toBeGreaterThan(right(sun))
    // The foot stays below 日's underside and still sweeps under 頁.
    expect(sweep[1]).toBeGreaterThan(bottom(sun))
    expect(right(sweep)).toBeGreaterThan(page[0] + page[2] * 0.5)
  })

  it('uses the native 2-part stroke-assembled ⿽𬼂丶 form across all six faces', async () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const parts = componentParts('⿽𬼂丶', [40, -80, 960, 420], style)
      expect(parts).toBeDefined()
      expect(parts?.length).toBe(2)
      // One native diagonal and one rightward sweep, with no separate heel.
      expect(parts?.[0].part.contours.length).toBe(2)
      expect(parts?.[1].part.contours.length).toBe(1)
    }
    const { parts } = await compose(source(), '⿺⿱日⿽𬼂丶頁', { separate: true })
    const footParts = parts.filter(p => p.origin.includes('⿽𬼂丶'))
    const sun = parts.find(p => p.origin.endsWith(' 日'))?.box
    const page = parts.find(p => p.origin.endsWith(' 頁'))?.box
    expect(footParts.length).toBe(2)
    expect(sun).toBeDefined()
    expect(page).toBeDefined()
    expect(page[0]).toBeGreaterThan(right(sun))
    expect(page[3]).toBeGreaterThan(600)
  })

  it('excludes every native donor used by each face', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const calligraphic = ['fangsong', 'regular', 'pen-writing'].includes(style)
      const donors = ['赱', ...(calligraphic ? ['分'] : []), ...(style === 'regular' ? ['題'] : [])]
      for (const donor of donors) expect(componentParts('⿽𬼂丶', undefined, style, true, new Set([donor]))).toBeNull()
      const unused = ['之', '走', '丿', '辶', ...(calligraphic ? [] : ['分']), ...(style === 'regular' ? [] : ['題'])]
      expect(componentParts('⿽𬼂丶', undefined, style, true, new Set(unused))?.length).toBe(2)
    }
  })

  it('branches at the low bend and preserves headroom in the enclosure seat', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', [40, -80, 960, 420], style, false)
      // Lowering the native head must not stretch it back up to the seat's crown.
      expect(foot.target[3]).toBeLessThan(400)
      for (const weight of [0, .5, 1]) {
        const [sweep, diagonal] = rings(foot.part.contours, foot.part.contours.map(c => interpolate(c, weight)), 128)
        const ys = polygon => polygon.filter((_, i) => i % 2)
        const tip = Math.min(...ys(diagonal)), head = Math.max(...ys(diagonal))
        const heel = (Math.max(...ys(sweep)) - tip) / (head - tip)
        const calligraphic = ['fangsong', 'regular', 'pen-writing'].includes(style)
        expect(heel).toBeGreaterThan(0)
        expect(heel).toBeLessThan(calligraphic ? .15 : .3)
      }
    }
  })

  it('keeps the sweep right of the continuous diagonal at 400, 650 and 900', () => {
    const span = (polygon, y) => {
      const xs = []
      for (let i = 0; i < polygon.length; i += 2) {
        const j = (i + 2) % polygon.length
        if ((polygon[i + 1] > y) !== (polygon[j + 1] > y)) {
          xs.push(polygon[i] + (y - polygon[i + 1]) * (polygon[j] - polygon[i]) / (polygon[j + 1] - polygon[i + 1]))
        }
      }
      return xs.length ? [Math.min(...xs), Math.max(...xs)] : null
    }
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of [0, .5, 1]) {
        const points = foot.part.contours.map(c => interpolate(c, weight))
        const [sweep, diagonal] = rings(foot.part.contours, points, 256)
        // The extraction's straight closing edge must be wholly inside native
        // diagonal ink; overlap alone can leave a little spike below the join.
        const first = points[0].slice(0, 2), last = points[0].slice(-2)
        for (let step = 0; step <= 100; step++) {
          const t = step / 100
          const x = first[0] + (last[0] - first[0]) * t, y = first[1] + (last[1] - first[1]) * t
          const section = span(diagonal, y)
          expect(section).not.toBeNull()
          expect(x).toBeGreaterThanOrEqual(section[0])
          expect(x).toBeLessThanOrEqual(section[1])
        }
        let joinedRows = 0
        for (let y = -100; y <= 200; y += .25) {
          const base = span(sweep, y), stem = span(diagonal, y)
          if (!base || !stem) continue
          // No shelf or heel is permitted beyond the uninterrupted left edge.
          expect(base[0]).toBeGreaterThanOrEqual(stem[0])
          if (base[0] < stem[1]) joinedRows++
        }
        // Positive-area overlap welds the joint, even at the light VF master.
        expect(joinedRows).toBeGreaterThan(20)
      }
    }
  })

  it('keeps one connected foot with matching winding at both masters and intermediate weights', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of [0, .25, .5, .75, 1]) {
        const polygons = rings(foot.part.contours, foot.part.contours.map(c => interpolate(c, weight)), 64)
        expect(new Set(polygons.map(p => Math.sign(signedArea(p)))).size).toBe(1)
        // A detached tip or a cut across the heel must not create another ink island.
        const size = 512, mask = pathMask(svgPath([{ ...foot, weight: [weight, weight] }]), size)
        const seed = mask.findIndex(Boolean), todo = [seed]
        expect(seed).toBeGreaterThanOrEqual(0)
        mask[seed] = 0
        while (todo.length) {
          const pixel = todo.pop(), x = pixel % size, y = Math.floor(pixel / size)
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy, next = yy * size + xx
            if (xx >= 0 && xx < size && yy >= 0 && yy < size && mask[next]) {
              mask[next] = 0
              todo.push(next)
            }
          }
        }
        expect(mask.some(Boolean)).toBe(false)
      }
      if (style === 'sans' || style === 'serif') {
        expect(foot.part.contours.every(c => c.light.length === c.heavy.length && c.light.some((v, i) => v !== c.heavy[i]))).toBe(true)
      }
    }
  })

  it('keeps the diagonal rhythm between 48 and 56 degrees', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of [0, .5, 1]) {
        const polygons = rings(foot.part.contours, foot.part.contours.map(c => interpolate(c, weight)), 64)
        // Sample the body below the brush entry, above the low sweep junction.
        const centres = [140, 270].map(y => {
          const xs = []
          for (const p of polygons) for (let i = 0; i < p.length; i += 2) {
            const j = (i + 2) % p.length
            if ((p[i + 1] > y) !== (p[j + 1] > y)) xs.push(p[i] + (y - p[i + 1]) * (p[j] - p[i]) / (p[j + 1] - p[i + 1]))
          }
          return (Math.min(...xs) + Math.max(...xs)) / 2
        })
        const angle = Math.atan2(130, centres[1] - centres[0]) * 180 / Math.PI
        expect(angle).toBeGreaterThanOrEqual(48)
        expect(angle).toBeLessThanOrEqual(56)
      }
    }
  })
})
