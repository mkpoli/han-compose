import { describe, expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

const numbers = (d) =>
  [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])])

/** The left and right edges of 乚's stem and of the body's contours, over the rows of the body's middle. */
async function edges(style, body) {
  const sequence = `⿻乚${body}`
  const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
  await source.ready()
  const { parts } = await compose(source, sequence, { fontStyle: style })
  const spans = (d, y) =>
    d
      .split('Z')
      .filter(Boolean)
      .map((contour) => {
        const points = numbers(contour)
        const xs = points.flatMap(([x0, y0], i) => {
          const [x1, y1] = points[(i + 1) % points.length]
          return y0 <= y !== y1 <= y ? [x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)] : []
        })
        return xs.length ? [Math.min(...xs), Math.max(...xs)] : null
      })
      .filter(Boolean)
  const ys = numbers(parts[1].d).map((point) => point[1])
  const top = Math.min(...ys)
  const height = Math.max(...ys) - top
  return [0.3, 0.45, 0.6].map((share) => ({
    hook: spans(parts[0].d, top + share * height)[0],
    body: spans(parts[1].d, top + share * height)
  }))
}

describe('乚 through the gap of a body in two halves', () => {
  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'])
    for (const body of ['比', '北'])
      it(`clears both halves of ${body} in ${style}`, async () => {
        for (const row of await edges(style, body)) {
          expect(row.body.some(([, right]) => right < row.hook[0])).toBe(true)
          for (const [left, right] of row.body) expect(right < row.hook[0] || left > row.hook[1]).toBe(true)
        }
      })

  it('keeps the strokes of a body it sets apart', async () => {
    const drawn = async (sequence) => {
      const source = sourceFor(sequence, { base: exports.sans, fontStyle: 'sans' })
      await source.ready()
      return (await compose(source, sequence, { fontStyle: 'sans' })).parts
    }
    const [alone] = await drawn('比')
    expect(alone.strokes).toHaveLength(4)
    expect((await drawn('⿻乚比'))[1].strokes).toEqual(alone.strokes)
  })

  it('still follows a stem that strokes cross', async () => {
    const [row] = await edges('sans', '木')
    expect(row.body.some(([left, right]) => left <= row.hook[0] + 5 && right >= row.hook[1] - 5)).toBe(true)
  })
})
