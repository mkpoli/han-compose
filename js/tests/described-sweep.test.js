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

  it('keeps native static feet unbroken and VF diagonals grafted into the sweep', async () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const parts = componentParts('⿽𬼂丶', [40, -80, 960, 420], style)
      expect(parts).toBeDefined()
      expect(parts?.length).toBe(2)
      // Static 赱 feet remain one closed contour. VF feet retain the native heel
      // beside the sweep contour containing the tangent-matched diagonal graft.
      expect(parts?.[0].part.contours.length).toBe(style === 'sans' || style === 'serif' ? 2 : 1)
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
      expect(componentParts('⿽𬼂丶', undefined, style, true, new Set(['赱']))).toBeNull()
      expect(componentParts('⿽𬼂丶', undefined, style, true, new Set(['之', '走', '丿', '辶', '分', '題']))?.length).toBe(2)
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

  it('leaves no enclosed pinholes at the graft or mapped bends', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of (['sans', 'serif'].includes(style) ? [0, .5, 1] : [0])) {
        const size = 1024, mask = pathMask(svgPath([{ ...foot, weight: [weight, weight] }]), size)
        const queue = new Uint32Array(mask.length)
        let head = 0, tail = 1
        mask[0] = 1
        while (head < tail) {
          const pixel = queue[head++], x = pixel % size, y = Math.floor(pixel / size)
          for (const next of [x ? pixel - 1 : -1, x < size - 1 ? pixel + 1 : -1, y ? pixel - size : -1, y < size - 1 ? pixel + size : -1]) {
            if (next >= 0 && !mask[next]) { mask[next] = 1; queue[tail++] = next }
          }
        }
        expect(mask.every(Boolean)).toBe(true)
      }
    }
  })

  it('matches the exposed heel-to-diagonal tangent at 400, 650, and 900', () => {
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const unit = (a, b) => {
      const length = distance(a, b)
      return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    }
    const edges = points => {
      const result = []
      for (let i = 2; i < points.length; i += 6) {
        result.push([points.slice(i - 2, i), points.slice(i, i + 2), points.slice(i + 2, i + 4), points.slice(i + 4, i + 6)])
      }
      return result
    }
    for (const style of ['sans', 'serif']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of [0, .5, 1]) {
        const [heel, sweep] = foot.part.contours.map(c => edges(interpolate(c, weight)))
        const joins = heel.flatMap(h => sweep.filter(s => distance(h[3], s[0]) < .00001).map(s => [h, s]))
        expect(joins.length).toBe(1)
        for (const [h, s] of joins) {
          // Compare unit tangents at a 1000-unit scale: error below 0.01 units.
          expect(distance(unit(h[2], h[3]), unit(s[0], s[1])) * 1000).toBeLessThan(.01)
        }
      }
    }
  })

  it('keeps a diagonal rhythm instead of the vertical 丿 donor', () => {
    for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
      const [foot] = componentParts('⿽𬼂丶', undefined, style)
      for (const weight of [0, .5, 1]) {
        const polygons = rings(foot.part.contours, foot.part.contours.map(c => interpolate(c, weight)), 64)
        // Sample the body below the brush entry, above the low sweep junction.
        const centres = [160, 290].map(y => {
          const xs = []
          for (const p of polygons) for (let i = 0; i < p.length; i += 2) {
            const j = (i + 2) % p.length
            if ((p[i + 1] > y) !== (p[j + 1] > y)) xs.push(p[i] + (y - p[i + 1]) * (p[j] - p[i]) / (p[j + 1] - p[i + 1]))
          }
          return (Math.min(...xs) + Math.max(...xs)) / 2
        })
        const angle = Math.atan2(130, centres[1] - centres[0]) * 180 / Math.PI
        const calligraphic = ['fangsong', 'regular', 'pen-writing'].includes(style)
        expect(angle).toBeGreaterThanOrEqual(calligraphic ? 52 : 45)
        expect(angle).toBeLessThanOrEqual(calligraphic ? 58 : 70)
      }
    }
  })
})
