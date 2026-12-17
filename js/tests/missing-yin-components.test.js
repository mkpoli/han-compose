import { expect, it } from 'bun:test'
import { designedSources, parseTree } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const source = () => {
  // Two-contour 印: left half (&X-00070;) at x 80..460, right half (卩) at x 540..920.
  const yinStamp = character('印', [
    [80, 100, 460, 820],
    [540, 0, 920, 720],
  ])
  const ji = character('彐', [
    [160, 120, 840, 780],
  ])
  const silk = character('糹', [
    [120, 80, 420, 820],
  ])
  const yinHook = character('乚', [
    [180, 0, 260, 820],
    [180, 0, 860, 80],
  ])
  const data = {
    ...files,
    ...shards('g', Object.entries({ ...records, 印: yinStamp, 彐: ji, 糹: silk, 乚: yinHook })),
  }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

for (const entity of ['&X-00070;', '&CDP-8CAC;']) {
  it(`cuts ${entity} from the left half of 印 when no pre-cut form exists`, async () => {
    const src = source()
    const { d, parts } = await compose(src, entity, { fontStyle: 'woodblock', separate: true })
    expect(d.length).toBeGreaterThan(0)
    expect(parts).toHaveLength(1)
    expect(parts[0].box[2]).toBeGreaterThan(0)
    expect(parts[0].box[3]).toBeGreaterThan(0)
    expect(designedSources(parseTree(entity, () => 0), 'woodblock')).toContain('印')
    await expect(compose(source(), entity, { fontStyle: 'woodblock', exclude: ['印'] })).rejects.toThrow()
  })
}

it('falls back from missing 𫜹 to native 彐 and honors exclude', async () => {
  const src = source()
  const cold = await sketch(src, '𫜹', { fontStyle: 'regular' })
  const { d, parts } = await compose(src, '𫜹', { fontStyle: 'regular', separate: true })
  expect(d.length).toBeGreaterThan(0)
  expect(parts).toHaveLength(1)
  expect(cold).toHaveLength(1)
  expect(designedSources(parseTree('𫜹', () => 0), 'regular')).toContain('彐')
  await expect(compose(source(), '𫜹', { fontStyle: 'regular', exclude: ['彐'] })).rejects.toThrow()
})

it('composes missing 𥾴 via its fallback description ⿰糹⿻口乚', async () => {
  const src = source()
  const { d, parts } = await compose(src, '𥾴', { fontStyle: 'woodblock', separate: true })
  expect(d.length).toBeGreaterThan(0)
  expect(parts.length).toBeGreaterThanOrEqual(3)
})
