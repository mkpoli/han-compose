// A drawing whose strokes grow over the edge of the picture is brought back inside it as a whole.
import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

for (const [style, sequence] of [['woodblock', '⿰亻东'], ['woodblock', '⿰亻车'], ['woodblock', '⿱冂夕']])
  it(`keeps ${sequence} in ${style} inside the picture`, async () => {
    const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
    await source.ready()
    const { d } = await compose(source, sequence, { fontStyle: style })
    const at = [...d.matchAll(/-?[\d.]+/g)].map(match => Number(match[0]))
    expect(Math.min(...at)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...at)).toBeLessThanOrEqual(1000)
  })

it('leaves a mark beside the drawing where it stands', async () => {
  const draw = async (/** @type {string} */ sequence) => {
    const source = sourceFor(sequence, { base: exports.woodblock, fontStyle: 'woodblock' })
    await source.ready()
    return (await compose(source, sequence, { fontStyle: 'woodblock' })).parts.find(part => part.origin?.startsWith('mark '))?.d
  }
  const beside = await draw('⿰亻东〪')
  expect(beside).toBeDefined()
  expect(beside).toBe(await draw('⿰亻文〪'))
})

it('keeps the drawing out of the margin of a mark that stands outside it', async () => {
  const source = sourceFor('⿰亻东゛', { base: exports.woodblock, fontStyle: 'woodblock' })
  await source.ready()
  const { parts } = await compose(source, '⿰亻东゛', { fontStyle: 'woodblock' })
  const ys = parts.filter(part => !part.origin?.startsWith('mark ')).flatMap(part => [...part.d.matchAll(/-?[\d.]+[ ,](-?[\d.]+)/g)].map(match => Number(match[1])))
  expect(parts.some(part => part.origin?.startsWith('mark '))).toBe(true)
  expect(Math.min(...ys)).toBeGreaterThan(0)
  expect(Math.max(...ys)).toBeLessThan(1000)
})
