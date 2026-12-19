import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { Composer } from '../src/compose.js'
import { compose } from '../src/loader.js'
import { partOf, pointsBox, union } from '../src/geometry.js'
import { sourceFor } from '../src/source.js'

for (const style of ['pen-writing', 'fangsong']) {
  it(`keeps the slanted bar of 石 whole under 𡗗 in ${style}, drawing the arch shorter over it`, async () => {
    const sequence = '⿱𡗗石'
    const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
    await source.ready()
    await compose(source, sequence, { fontStyle: style })
    const [arch, held] = new Composer(source.store(), { fontStyle: style }).compose(sequence)
    // The cut's outline reaches its own box: no end of the bar is drawn in.
    const outline = union(held.part.contours.map(c => pointsBox(c.light)))
    expect(outline[0]).toBeCloseTo(held.source[0], 6)
    expect(outline[2]).toBeCloseTo(held.source[2], 6)
    // The arch is drawn shorter than its cut, its feet raised over the bar.
    expect((arch.target[3] - arch.target[1]) / (arch.source[3] - arch.source[1])).toBeLessThan(0.9)
  }, 60000)
}

for (const style of ['sans', 'serif']) {
  it(`keeps every stroke of 石 as its donor draws it under 𡗗 in ${style}, drawing the arch shorter over it`, async () => {
    const sequence = '⿱𡗗石'
    const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
    await source.ready()
    await compose(source, sequence, { fontStyle: style })
    const composer = new Composer(source.store(), { fontStyle: style })
    const [arch, held] = composer.compose(sequence)
    const donor = [...held.origin].at(-1)
    await compose(source, donor, { fontStyle: style })
    const own = partOf(new Composer(source.store(), { fontStyle: style }).glyphRecord(donor)).contours
    const ys = (/** @type {any} */ c) => Array.from(c.light.filter((/** @type {number} */ _, /** @type {number} */ i) => i % 2)).join()
    // Each contour of the cut is one of the donor's own, no end of a bar drawn in.
    for (const contour of held.part.contours) {
      const match = own.find((/** @type {any} */ c) => ys(c) === ys(contour))
      expect(match).toBeDefined()
      expect(Array.from(contour.light)).toEqual(Array.from(match.light))
    }
    expect((arch.target[3] - arch.target[1]) / (arch.source[3] - arch.source[1])).toBeLessThan(0.99)
  }, 60000)
}
