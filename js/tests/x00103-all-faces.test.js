import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { constants, records } from './fixtures/small-export.js'

const box = (x0, y0, x1, y1) => [x0, y0, x1, y1]
const rect = (x0, y0, x1, y1) => {
  const pts = new Int16Array([x0 * 4, y0 * 4, x1 * 4, y0 * 4, x1 * 4, y1 * 4, x0 * 4, y1 * 4])
  const b64 = Buffer.from(pts.buffer).toString('base64')
  const zero = Buffer.alloc(pts.byteLength).toString('base64')
  return ['MLLL', b64, zero]
}

const fakeComposer = (fontStyle = 'regular', exclude = []) => {
  const custom = {
    桀: {
      G: {
        b: box(50, -60, 950, 820),
        p: [
          rect(100, 300, 470, 770), // top-left 夕
          rect(480, 300, 920, 770), // top-right 㐄
          rect(80, -60, 920, 280),  // bottom 木
        ],
        v: 1,
      },
      ink: 75000,
    },
    癸: {
      G: {
        b: box(40, -40, 960, 790),
        p: [
          rect(470, 300, 960, 790), // right half ⿺乀𰀪
          rect(40, 240, 465, 720),  // left half
          rect(190, -20, 750, 430), // bottom 天
        ],
        v: 1,
      },
      ink: 70000,
    },
  }
  const store = {
    manifest: { constants, spelled: [] },
    layout: null,
    missing: new Set(),
    rec: key => custom[key] ?? records[key] ?? null,
    hosts: () => [],
    places: () => [],
  }
  return new Composer(store, { fontStyle, exclude })
}

it('preloads 桀 and 癸 for X-00103 in non-Sans faces', () => {
  for (const key of ['\uECF9', '&X-00103;', '{104}']) {
    const reg = designedSources(key, 'regular')
    expect(reg).toContain('桀')
    expect(reg).toContain('癸')
    expect(reg).toContain('癶')
    const sans = designedSources(key, 'sans')
    expect(sans).not.toContain('桀')
    expect(sans).not.toContain('癸')
  }
})

it('builds X-00103 from native 桀 top-left 夕 and 癸 right half in non-Sans faces', () => {
  const composer = fakeComposer('regular')
  const parts = composer.x00103Parts([40, 300, 960, 820], false)
  expect(parts).not.toBeNull()
  expect(parts).toHaveLength(2)
  expect(parts[0].origin).toBe('cut 桀')
  expect(parts[1].origin).toBe('cut 癸')
  // Left 夕 sits to the left of right 癸 cut.
  expect(parts[0].target[2]).toBeLessThanOrEqual(parts[1].target[0] + 20)

  // Standalone keeps natural 癶-like wide aspect instead of stretching to full square height.
  const standalone = composer.x00103Parts([40, -80, 960, 840], true)
  const sh = Math.max(standalone[0].target[3], standalone[1].target[3]) - Math.min(standalone[0].target[1], standalone[1].target[1])
  expect(sh).toBeLessThan(700)
})

it('returns null when 桀 or 癸 is excluded', () => {
  expect(fakeComposer('regular', ['桀']).x00103Parts([40, 300, 960, 820])).toBeNull()
  expect(fakeComposer('regular', ['癸']).x00103Parts([40, 300, 960, 820])).toBeNull()
})
