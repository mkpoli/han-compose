import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { oneDotWalk, seatOneDot, twoDotWalk, walkDots, wholeGlyph } from '../src/one-dot-walk.js'

const rect = (x0, y0, x1, y1) => ({ ops: [], light: [x0, y0, x1, y0, x1, y1, x0, y1], heavy: [x0, y0, x1, y0, x1, y1, x0, y1] })
const sweep = rect(0, 0, 1000, 400), upper = rect(40, 800, 200, 900), lower = rect(0, 600, 160, 700), held = rect(400, 200, 900, 950)

test('the two dots of a walk are found, the upper one first, beside whatever it holds', () => {
  expect(walkDots([sweep, lower, held, upper].map(c => [c.light[0], c.light[1], c.light[2], c.light[5]]))).toEqual([3, 1, []])
})

test('one dot is left halfway between the two, and the box of the part stays', () => {
  const part = oneDotWalk({ contours: [sweep, upper, lower], box: [0, 0, 1000, 900] })
  expect(part.contours).toHaveLength(2)
  expect(part.contours[1].light.slice(0, 2)).toEqual([20, 700])
  expect(part.contours[1].heavy.slice(0, 2)).toEqual([20, 700])
  expect(part.box).toEqual([0, 0, 1000, 900])
})

test('a walk with one dot, and a drawing without a sweep, are left as they are', () => {
  expect(oneDotWalk({ contours: [sweep, upper, held], box: [0, 0, 1000, 950] })).toBeNull()
  expect(walkDots([[0, 0, 100, 900], [900, 0, 1000, 900]])).toBeNull()
})

test('a scrap beside the dots is no dot, and goes with them', () => {
  const scrap = rect(200, 890, 210, 897), box = [0, 0, 1000, 900]
  expect(oneDotWalk({ contours: [sweep, upper, lower, scrap], box }).contours).toHaveLength(2)
  expect(oneDotWalk({ contours: [sweep, upper, scrap], box })).toBeNull()
})

test('the strokes of the held part are never taken for the dots of the walk', () => {
  const water = { part: { contours: [sweep, upper, lower], box: [0, 0, 1000, 900] } }
  const single = [{ part: { contours: [sweep, upper], box: [0, 0, 1000, 900] } }, water]
  seatOneDot(single)
  expect(single[1]).toBe(water)
  expect(single[1].part.contours).toHaveLength(3)
  const double = [water, water]
  seatOneDot(double)
  expect(double.map(p => p.part.contours.length)).toEqual([2, 3])
})

test('one dot is set twice, the upper one to the right, clear of the body and of each other', () => {
  const box = [0, 0, 1000, 900], dot = { ...upper, width: [80, 60], heavy: upper.heavy.map(v => v + 10) }
  const part = twoDotWalk({ contours: [dot, sweep, held], box })
  const [first, second] = part.contours.slice(2).map(c => [c.light[0], c.light[1], c.light[2], c.light[5]])
  expect(part.contours).toHaveLength(4)
  // A part is weighted by its first contour, which has to be one of full size.
  expect(part.contours.slice(0, 2)).toEqual([sweep, held])
  expect(first[0]).toBeGreaterThan(second[0])
  expect(first[1]).toBeGreaterThan(second[3])
  expect(second[1]).toBeGreaterThan(400)
  expect(part.box).toEqual(box)
  const scale = (first[2] - first[0]) / 160
  for (const c of part.contours.slice(2)) {
    expect(c.scaled).toEqual([scale, scale].map(v => expect.closeTo(v, 6)))
    expect(c.width).toEqual([expect.closeTo(80 * scale, 6), expect.closeTo(60 * scale, 6)])
    expect(c.heavy[0] - c.light[0]).toBeCloseTo(10 * scale, 6)
  }
})

test('only a single own glyph counts as a whole character', () => {
  expect(wholeGlyph([{ origin: 'glyph 近' }])).toBe('近')
  expect(wholeGlyph([{ origin: 'learned 道' }])).toBeNull()
  expect(wholeGlyph([{ origin: 'glyph ⻍' }, { origin: 'glyph 斤' }])).toBeNull()
})

test('a walk with two dots, dots without a walk, and a dot without room stay as they are', () => {
  const box = [0, 0, 1000, 900]
  expect(twoDotWalk({ contours: [sweep, upper, lower], box })).toBeNull()
  expect(twoDotWalk({ contours: [upper, lower], box })).toBeNull()
  expect(twoDotWalk({ contours: [rect(0, 0, 1000, 810), upper], box })).toBeNull()
})

const fangsong = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/fangsong-bb67056')
test.if(existsSync(join(fangsong, 'manifest.json')))('近, whose Fangsong glyph joins the walk to 斤, is drawn from its parts for ⻍', async () => {
  const source = createSource(async file => {
    if (!existsSync(join(fangsong, file))) return null
    const bytes = readFileSync(join(fangsong, file))
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await source.ready()
  const plain = await compose(source, '⿺辶斤', { fontStyle: 'fangsong' })
  expect(plain.origins).toEqual(['glyph 近'])
  for (const text of ['⿺⻍斤', '⿰木⿺⻍斤']) {
    const { origins } = await compose(source, text, { fontStyle: 'fangsong' })
    expect(origins).not.toContain('glyph 近')
    expect(origins.length).toBeGreaterThan(1)
  }
})

const woodblock = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/woodblock-bb67056')
test.if(existsSync(join(woodblock, 'manifest.json')))('woodblock draws plain 辶 (U+8FB6) with one dot and ⻍ with two dots', async () => {
  const source = createSource(async file => {
    if (!existsSync(join(woodblock, file))) return null
    const bytes = readFileSync(join(woodblock, file))
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await source.ready()
  for (const [plain, one, two] of [
    ['⿺辶首', '⿺⻌首', '⿺⻍首'],
    ['⿺辶米', '⿺⻌米', '⿺⻍米'],
    ['⿺辶斤', '⿺⻌斤', '⿺⻍斤'],
    ['⿺辶⿳日儿夊', '⿺⻌⿳日儿夊', '⿺⻍⿳日儿夊'],
  ]) {
    const a = await compose(source, plain, { fontStyle: 'woodblock' })
    const b = await compose(source, one, { fontStyle: 'woodblock' })
    const c = await compose(source, two, { fontStyle: 'woodblock' })
    expect(a.d).not.toBe(c.d)
    expect(b.d).not.toBe(c.d)
    const composer = new Composer(source.store(), { fontStyle: 'woodblock' })
    const pPlain = composer.compose(plain)
    const pOne = composer.compose(one)
    const pTwo = composer.compose(two)
    const dotsOf = p => walkDots(p[0].part.contours.map(ct => pointsBox(ct.light)))
    expect(dotsOf(pPlain)).toBeNull()
    expect(dotsOf(pOne)).toBeNull()
    expect(dotsOf(pTwo)).not.toBeNull()
  }
})

const pen = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/pen-writing-bb67056')
test.if(existsSync(join(pen, 'manifest.json')))('pen-writing draws standalone 辶 and ⿺辶⿳日儿夊 with one dot while ⻍ keeps two', async () => {
  const source = createSource(async file => {
    if (!existsSync(join(pen, file))) return null
    const bytes = readFileSync(join(pen, file))
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await source.ready()
  for (const seq of ['辶', '⿺辶⿳日儿夊']) {
    await compose(source, seq, { fontStyle: 'pen-writing' })
    const parts = new Composer(source.store(), { fontStyle: 'pen-writing' }).compose(seq)
    expect(walkDots(parts[0].part.contours.map(ct => pointsBox(ct.light)))).toBeNull()
  }
  await compose(source, '⿺⻍⿳日儿夊', { fontStyle: 'pen-writing' })
  const two = new Composer(source.store(), { fontStyle: 'pen-writing' }).compose('⿺⻍⿳日儿夊')
  expect(walkDots(two[0].part.contours.map(ct => pointsBox(ct.light)))).not.toBeNull()
})
