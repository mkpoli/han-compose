import { expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fill, partOf, pointsBox, rings } from '../src/geometry.js'

const X_00103 = '\uECF9'

it('draws X-00103 ({104} / U+ECF9) in Sans as two clean halves with no stray horizontal bar', () => {
  const numbered = JSON.parse(readFileSync(new URL('../data/numbered-forms.json', import.meta.url), 'utf8'))
  const sansOutlines = JSON.parse(gunzipSync(readFileSync(new URL('../data/numbered-sans-outlines.json.gz', import.meta.url))).toString('utf8'))

  const formGroups = numbered.forms.sans[X_00103]
  expect(formGroups).toHaveLength(1)
  expect(formGroups[0]).toHaveLength(2)

  const record = sansOutlines.records[X_00103]
  expect(record?.G?.p).toHaveLength(2)

  const part = partOf(record.G)
  const boxes = part.contours.map(c => pointsBox(c.light))
  // Left 夕 and right ⿺乀𰀪 stay separated in X without a bridge across the center.
  const [left, right] = boxes.sort((a, b) => a[0] - b[0])
  expect(left[2]).toBeLessThan(520)
  expect(right[0]).toBeGreaterThan(490)

  // Rasterize into the glyph box and confirm the lower-middle bridge zone (y in 380..450, x in 420..580) is empty.
  const size = 100
  const mask = fill(rings(part.contours, part.contours.map(c => c.light)), size, [0, 0, 1000, 1000])
  let bridgeInk = 0
  for (let y = 385; y <= 445; y += 10) {
    const row = Math.min(size - 1, Math.max(0, Math.floor((1000 - y) / 10)))
    for (let x = 425; x <= 575; x += 10) {
      const col = Math.min(size - 1, Math.max(0, Math.floor(x / 10)))
      bridgeInk += mask[row * size + col]
    }
  }
  expect(bridgeInk).toBe(0)
})
