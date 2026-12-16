import { describe, expect, it } from 'bun:test'
import { Composer } from 'han-compose/compose'
import { drawnContours, makePart, placed } from 'han-compose/geometry'
import { componentParts, isGroupedForm, isComponentForm } from 'han-compose/component-forms'

const contour = (x0, y0, x1, y1) => {
  const light = new Float64Array([x0, y0, x1, y0, x1, y1, x0, y1])
  return { ops: [], light, heavy: light.slice(), width: null }
}
const part = (...contours) => makePart(contours)
const at = (p, box) => placed(p, box, box, 0, 'test')

const lonely = () => {
  const c = Object.create(Composer.prototype)
  Object.defineProperty(c, 'partial', { value: false, configurable: true })
  c.coverCache = new Map()
  c.exclude = new Set()
  c.rec = () => null
  return c
}

describe('a cover', () => {
  it('is derived from the sequence, not only the four roots', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '龸' ? '⿱⺌冖' : null
    c.parse = () => ['⿱', '⺌', '冖']
    expect(c.isCover('龸')).toBe(true)
    c.parse = () => ['⿱', '木', '木']
    c.coverCache.clear()
    expect(c.isCover('林')).toBe(false)
  })

  it('narrows a bar under a derived cover', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '龸' ? '⿱⺌冖' : null
    c.parse = () => ['⿱', '⺌', '冖']
    const cover = [at(part(contour(100, 500, 800, 700)), [100, 500, 800, 700])]
    const bar = at(part(contour(0, 250, 900, 300)), [0, 250, 900, 300])
    const body = at(part(contour(0, 0, 900, 250)), [0, 0, 900, 250])
    const lower = [bar, body]
    c.fitUnderCover('⿱', ['龸', '木'], [cover, lower])
    const xs = bar.part.contours[0].light.filter((_, i) => i % 2 === 0)
    const width = Math.max(...xs) - Math.min(...xs)
    expect(width).toBeGreaterThan(0.6 * 700)
    expect(width).toBeLessThan(0.75 * 700)
  })

  it('leaves a middle 冖 open over a narrow part', () => {
    const c = lonely()
    const top = [at(part(contour(350, 500, 650, 800)), [350, 500, 650, 800])]
    const cover = [at(part(contour(0, 350, 900, 450)), [0, 350, 900, 450])]
    const lower = [at(part(contour(0, -50, 900, 300)), [0, -50, 900, 300])]
    c.fitUnderCover('⿳', ['卜', '冖', '人'], [top, cover, lower])
    // The top spans a third of the cover's width: the bar stays where the share put it.
    expect(cover[0].target[1]).toBe(350)
    // The part below still closes on the cover from underneath.
    expect(lower[0].target[1]).toBeGreaterThan(-50)
  })

  it('closes a middle 冖 on the part above and the part below', () => {
    const c = lonely()
    const top = [at(part(contour(0, 500, 900, 800)), [0, 500, 900, 800])]
    const cover = [at(part(contour(0, 350, 900, 450)), [0, 350, 900, 450])]
    const lower = [at(part(contour(0, -50, 900, 300)), [0, -50, 900, 300])]
    c.fitUnderCover('⿳', ['大', '冖', '牛'], [top, cover, lower])
    expect(cover[0].target[1]).toBeGreaterThan(350)
    expect(lower[0].target[1]).toBeGreaterThan(-50)
  })

  it('keeps the separate contours of a box head apart', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '昗' ? '⿱日六' : null
    c.parse = text => text === '⿱日六' ? ['⿱', '日', '六'] : text
    const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
    const left = contour(100, 300, 140, 580), right = contour(860, 300, 900, 580), legs = contour(100, 0, 900, 200)
    const lower = [at(part(left, right, legs), [100, 0, 900, 580])]
    c.fitUnderCover('⿱', ['冖', '昗'], [cover, lower])
    const xs = contour => contour.light.filter((_, i) => i % 2 === 0)
    const [drawnLeft, drawnRight] = lower[0].part.contours
    expect(Math.min(...xs(drawnLeft))).toBeCloseTo(500 - 0.72 * 400, 3)
    expect(Math.max(...xs(drawnRight))).toBeCloseTo(500 + 0.72 * 400, 3)
    expect(Math.max(...xs(drawnLeft))).toBeLessThan(Math.min(...xs(drawnRight)))
  })

  it('leaves a counter with the contour below that holds it', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '買' ? '⿱罒貝' : null
    c.parse = text => text === '⿱罒貝' ? ['⿱', '罒', '貝'] : text
    const cover = [at(part(contour(100, 800, 900, 900)), [100, 800, 900, 900])]
    // The body's outline reaches below the line; its upper counter sits above it.
    const box = contour(100, 600, 900, 780), body = contour(100, 0, 900, 520), counter = contour(200, 440, 800, 500)
    const lower = [at(part(box, body, counter), [100, 0, 900, 780])]
    c.fitUnderCover('⿱', ['冖', '買'], [cover, lower])
    const xs = contour => contour.light.filter((_, i) => i % 2 === 0)
    const [drawnBox, drawnBody, drawnCounter] = lower[0].part.contours
    expect(Math.max(...xs(drawnBox)) - Math.min(...xs(drawnBox))).toBeCloseTo(0.72 * 800, 3)
    expect(Math.max(...xs(drawnBody)) - Math.min(...xs(drawnBody))).toBeCloseTo(0.85 * 800, 3)
    expect(Math.max(...xs(drawnCounter)) - Math.min(...xs(drawnCounter))).toBeCloseTo(0.85 * 600, 3)
  })

  it('never narrows a hollow box head contour alone as a horizontal bar', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '羅' ? '⿱罒維' : null
    c.parse = text => text === '⿱罒維' ? ['⿱', '罒', '維'] : text
    const cover = [at(part(contour(76, 500, 924, 807)), [76, 500, 924, 807])]
    // Vertically compressed 罒 outer contour (h = 134 <= 0.2 * 916) enclosing 3 counters, above 維.
    const outer = contour(107, 333, 895, 467)
    const c0 = contour(179, 368, 342, 431)
    const c1 = contour(411, 368, 580, 431)
    const c2 = contour(649, 368, 820, 431)
    const body = contour(42, -79, 958, 320)
    const lower = [at(part(c2, c1, c0, outer, body), [42, -79, 958, 467])]
    c.fitUnderCover('⿱', ['冖', '羅'], [cover, lower])
    const boxes = lower[0].part.contours.map(ct => {
      const xs = ct.light.filter((_, i) => i % 2 === 0)
      return [Math.min(...xs), Math.max(...xs)]
    })
    const [b2, b1, b0, bOuter] = boxes
    // Every counter stays strictly inside the outer box of 罒.
    for (const [cx0, cx1] of [b0, b1, b2]) {
      expect(cx0).toBeGreaterThan(bOuter[0])
      expect(cx1).toBeLessThan(bOuter[1])
    }
    // Outer box is narrowed once by BOX_HEAD (0.72 * coverWidth), not twice.
    expect(bOuter[1] - bOuter[0]).toBeCloseTo(0.72 * (924 - 76), 1)
  })

  it('keeps upper body strokes below a hollow box head with the body, not the head', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '羅' ? '⿱罒維' : null
    c.parse = text => text === '⿱罒維' ? ['⿱', '罒', '維'] : text
    const cover = [at(part(contour(100, 820, 900, 960)), [100, 820, 900, 960])]
    // 罒 frame (y = 585..800) with a counter, plus upper 糹 stroke (y = 409..592, cy = 500.5 > 45% split 404)
    // and lower 維 body (y = -81..451). Upper 糹 must share the body map (0.85), not the head map (0.72).
    const outer = contour(107, 585, 895, 800)
    const counter = contour(179, 642, 342, 743)
    const upperSilk = contour(125, 409, 291, 592)
    const lowerBody = contour(40, -81, 960, 451)
    const lower = [at(part(outer, counter, upperSilk, lowerBody), [40, -81, 960, 800])]
    c.fitUnderCover('⿱', ['宀', '羅'], [cover, lower])
    const span = ct => {
      const xs = ct.light.filter((_, i) => i % 2 === 0)
      return [Math.min(...xs), Math.max(...xs)]
    }
    const [bOuter, , bSilk, bBody] = lower[0].part.contours.map(span)
    expect(bOuter[1] - bOuter[0]).toBeCloseTo(0.72 * 800, 1)
    expect(bBody[1] - bBody[0]).toBeCloseTo(0.85 * 800, 1)
    // Upper 糹 scales by the exact same bodyFactor (0.85 * 800 / 920) as lowerBody.
    const bodyFactor = (0.85 * 800) / (960 - 40)
    expect(bSilk[1] - bSilk[0]).toBeCloseTo((291 - 125) * bodyFactor, 1)
  })

  it('falls back to the height split when an open brush bracket has a sibling stroke beside it', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '昗' ? '⿱日六' : null
    c.parse = text => text === '⿱日六' ? ['⿱', '日', '六'] : text
    const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
    // Open brush 日: separate left vertical beside a 𠃍 bracket whose bbox encloses the inner bar.
    const left = contour(100, 320, 150, 580)
    const bracket = contour(160, 320, 900, 580)
    const inner = contour(220, 430, 840, 470)
    const legs = contour(100, 0, 900, 200)
    const lower = [at(part(left, bracket, inner, legs), [100, 0, 900, 580])]
    c.fitUnderCover('⿱', ['冖', '昗'], [cover, lower])
    const span = ct => {
      const xs = ct.light.filter((_, i) => i % 2 === 0)
      return [Math.min(...xs), Math.max(...xs)]
    }
    const [bLeft, bBracket] = lower[0].part.contours.map(span)
    // Both left stroke and bracket stay together on the head map (total width 0.72 * 800).
    expect(bBracket[1] - bLeft[0]).toBeCloseTo(0.72 * 800, 1)
  })

  it('leaves a box-headed lower part full width under 雨 and derived 雨 covers', () => {
    for (const top of ['雨', 'X']) {
      const c = lonely()
      c.sequenceOf = ch => ch === 'X' ? '⿱木雨' : ch === '羅' ? '⿱罒維' : null
      c.parse = text => text === '⿱木雨' ? ['⿱', '木', '雨'] : text === '⿱罒維' ? ['⿱', '罒', '維'] : text
      const cover = [at(part(contour(76, 500, 924, 807)), [76, 500, 924, 807])]
      const outer = contour(107, 333, 895, 467)
      const c0 = contour(179, 368, 342, 431)
      const c1 = contour(411, 368, 580, 431)
      const c2 = contour(649, 368, 820, 431)
      const body = contour(42, -79, 958, 320)
      const lower = [at(part(c2, c1, c0, outer, body), [42, -79, 958, 467])]
      c.fitUnderCover('⿱', [top, '羅'], [cover, lower])
      const boxes = lower[0].part.contours.map(ct => {
        const xs = ct.light.filter((_, i) => i % 2 === 0)
        return [Math.min(...xs), Math.max(...xs)]
      })
      const [b2, b1, b0, bOuter, bBody] = boxes
      for (const [cx0, cx1] of [b0, b1, b2]) {
        expect(cx0).toBeGreaterThan(bOuter[0])
        expect(cx1).toBeLessThan(bOuter[1])
      }
      expect(bOuter[1] - bOuter[0]).toBeCloseTo(895 - 107, 1)
      expect(bBody[1] - bBody[0]).toBeCloseTo(958 - 42, 1)
    }
  })

  it('leaves a top horizontal bar full width under 雨 and derived 雨 covers', () => {
    for (const top of ['雨', 'X']) {
      const c = lonely()
      c.sequenceOf = ch => ch === 'X' ? '⿱木雨' : null
      c.parse = text => text === '⿱木雨' ? ['⿱', '木', '雨'] : text
      const cover = [at(part(contour(76, 500, 924, 807)), [76, 500, 924, 807])]
      const bar = contour(50, 400, 950, 460)
      const body = contour(50, 0, 950, 380)
      const lower = [at(part(bar, body), [50, 0, 950, 460])]
      c.fitUnderCover('⿱', [top, '亞'], [cover, lower])
      const xs = lower[0].part.contours[0].light.filter((_, i) => i % 2 === 0)
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(900, 1)
    }
  })

  it('leaves a three-band stack under 雨 unoverlapped and full width', () => {
    const c = lonely()
    c.face = [0, -100, 1000, 900]
    const cover = [at(part(contour(76, 600, 924, 880)), [76, 600, 924, 880])]
    const middle = [at(part(contour(60, 280, 940, 560)), [60, 280, 940, 560])]
    const bottom = [at(part(contour(50, -80, 950, 240)), [50, -80, 950, 240])]
    c.fitUnderCover('⿳', ['雨', '木', '木'], [cover, middle, bottom])
    expect(middle[0].target[3]).toBe(560)
    expect(bottom[0].target[2] - bottom[0].target[0]).toBe(900)
  })

  it('never narrows a wide counter of a hollow box head as the bar', () => {
    const c = lonely()
    const cover = [at(part(contour(100, 500, 900, 700)), [100, 500, 900, 700])]
    const outer = contour(50, 400, 950, 480), counter = contour(100, 410, 900, 470), body = contour(50, 0, 950, 300)
    const lower = [at(part(outer, counter, body), [50, 0, 950, 480])]
    c.fitUnderCover('⿱', ['冖', '羅'], [cover, lower])
    const span = ct => {
      const xs = ct.light.filter((_, i) => i % 2 === 0)
      return [Math.min(...xs), Math.max(...xs)]
    }
    const [o, n] = lower[0].part.contours.map(span)
    expect(n[0]).toBeGreaterThan(o[0])
    expect(n[1]).toBeLessThan(o[1])
    expect((n[1] - n[0]) / (o[1] - o[0])).toBeCloseTo(800 / 900, 3)
  })

  it('measures a head by its own width, and never widens it', () => {
    const drawn = (x0, x1) => {
      const c = lonely()
      c.sequenceOf = ch => ch === '昗' ? '⿱日六' : null
      c.parse = text => text === '⿱日六' ? ['⿱', '日', '六'] : text
      const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
      const lower = [at(part(contour(x0, 300, x1, 580), contour(100, 0, 900, 200)), [100, 0, 900, 580])]
      c.fitUnderCover('⿱', ['冖', '昗'], [cover, lower])
      const xs = lower[0].part.contours[0].light.filter((_, i) => i % 2 === 0)
      return Math.max(...xs) - Math.min(...xs)
    }
    expect(drawn(150, 850)).toBeCloseTo(0.72 * 800, 3)
    expect(drawn(300, 700)).toBe(400)
  })

  it('centres a mirrored head on the cover as drawn', () => {
    const c = lonely()
    c.sequenceOf = ch => ch === '昗' ? '⿱日六' : null
    c.parse = text => text === '⿱日六' ? ['⿱', '日', '六'] : text
    const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
    const lower = at(part(contour(100, 300, 700, 580), contour(100, 0, 900, 200)), [100, 0, 900, 580])
    lower.flips = [{ x: true, y: false, about: [500, 290] }]
    c.fitUnderCover('⿱', ['冖', '昗'], [cover, [lower]])
    const xs = drawnContours(lower)[0].filter((_, i) => i % 2 === 0)
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(500, 3)
  })

  it('narrows the same head when the lower part is written out', () => {
    const c = lonely()
    const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
    const lower = [at(part(contour(100, 300, 900, 580)), [100, 300, 900, 580]), at(part(contour(100, 0, 900, 200)), [100, 0, 900, 200])]
    c.fitUnderCover('⿱', ['冖', ['⿱', '日', '六']], [cover, lower])
    const xs = lower[0].part.contours[0].light.filter((_, i) => i % 2 === 0)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.72 * 800, 3)
    expect(lower[1].part.contours[0].light[2] - lower[1].part.contours[0].light[0]).toBeCloseTo(0.85 * 800, 3)
  })

  it('leaves a written lower part drawn as one whole glyph', () => {
    const c = lonely()
    const cover = [at(part(contour(100, 600, 900, 800)), [100, 600, 900, 800])]
    const whole = part(contour(100, 300, 900, 580), contour(100, 0, 900, 200))
    const lower = [at(whole, [100, 0, 900, 580])]
    c.fitUnderCover('⿱', ['冖', ['⿱', '日', '六']], [cover, lower])
    expect(lower[0].part).toBe(whole)
  })
})

describe('a cover over two parts', () => {
  it('splits the bands and narrows the bottom', () => {
    const c = lonely()
    c.face = [0, -100, 1000, 900]
    const cover = [at(part(contour(50, 600, 950, 880)), [50, 600, 950, 880])]
    const middle = [at(part(contour(60, 300, 940, 580)), [60, 300, 940, 580])]
    const bottom = [at(part(contour(50, -80, 950, 280)), [50, -80, 950, 280])]
    c.fitUnderCover('⿳', ['宀', '龶', '口'], [cover, middle, bottom])
    expect(cover[0].target[1]).toBeCloseTo(580, 0)
    expect(middle[0].target[3]).toBeCloseTo(690, 0)
    expect(bottom[0].target[2] - bottom[0].target[0]).toBeCloseTo(0.66 * 900, 0)
  })

  it('fits the base into the roof opening while retaining its foot', () => {
    const c = lonely()
    c.face = [0, -100, 1000, 900]
    const cover = [at(part(contour(50, 600, 950, 880)), [50, 600, 950, 880])]
    const middle = [at(part(contour(60, 300, 940, 580)), [60, 300, 940, 580])]
    const bottom = [at(part(contour(50, -80, 950, 280)), [50, -80, 950, 280])]
    c.fitUnderCover('⿳', ['穴', '𠆢', '又'], [cover, middle, bottom])
    expect(bottom[0].target[0]).toBeGreaterThan(middle[0].target[0])
    expect(bottom[0].target[2]).toBeLessThan(middle[0].target[2])
    expect(bottom[0].target[3]).toBeGreaterThan(middle[0].target[1])
    expect(bottom[0].target[3]).toBeLessThan(middle[0].target[3])
    expect(bottom[0].target[1]).toBeCloseTo(-100, 0)
  })
})

describe('the KRM ⿱⺊冖 top', () => {
  it('is one prepared component in a flat stack, and only where a form exists', () => {
    const c = lonely()
    c.fontStyle = 'sans'
    c.spelled = new Map()
    expect(c.groupedStack(['⿳', '⺊', '冖', '人'])).toEqual(['⿱', ['⿱', '⺊', '冖'], '人'])
    expect(c.groupedStack(['⿳', '卜', '冖', '人'])).toEqual(['⿱', ['⿱', '⺊', '冖'], '人'])
    expect(isComponentForm('⿱⺊冖', 'sans')).toBe(true)
    expect(isComponentForm('⿱⺊冖', 'pen-writing')).toBe(true)
    c.fontStyle = 'pen-writing'
    expect(c.groupedStack(['⿳', '⺊', '冖', '人'])).toEqual(['⿱', ['⿱', '⺊', '冖'], '人'])
  })
})

for (const style of ['sans', 'serif', 'pen-writing']) {
  it(`keeps the ${style} manuscript top joined with a rightward bar in separate view`, () => {
    expect(isGroupedForm('⿱⺊冖', style)).toBe(true)
    const [top, roof] = componentParts('⿱⺊冖', undefined, style)
    const points = top.part.contours[0].light
    const xs = Array.from(points).filter((_, i) => i % 2 === 0)
    // The bar projects to the right; the centred stem reaches the roof seam.
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(450)
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(900)
    expect(top.part.box[1]).toBe({ sans: 562, serif: 543, 'pen-writing': 460 }[style])
    expect(roof.part.box[3]).toBeGreaterThanOrEqual(top.part.box[1])
    expect(top.origin).toContain(style === 'pen-writing' ? 'Kureedo' : `Noto ${style === 'sans' ? 'Sans' : 'Serif'} CJK`)
  })
}
