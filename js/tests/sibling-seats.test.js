import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'

const serif = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7/serif-bdfd736-siblings-b1b061e')
const local = it.if(existsSync(join(serif, 'manifest.json')))

/** @param {string} sequence */
const draw = async sequence => {
  const source = createSource(async name => {
    if (!existsSync(join(serif, name))) return null
    const bytes = readFileSync(join(serif, name))
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await source.ready()
  return compose(source, sequence, { fontStyle: 'serif' })
}

local('seats parts as a sibling of a fallback face does', async () => {
  const { parts } = await draw('⿱吅⿸厂⿰⿱𫜹⺝攵')
  const [body, tap] = parts.slice(-2)
  // 𢼿 gives 攵 about half of the row; 散, whose cut fits it otherwise, a third.
  expect(tap.box[2]).toBeGreaterThan(0.45 * (tap.box[0] + tap.box[2] - body.box[0]))
})

local('leaves a pair the layout knows to the layout', async () => {
  const { origins } = await draw('⿰鹿攵')
  expect(origins).toEqual(['learned 麒', 'learned 斁'])
})

local('does not flatten a top to the proportion of a foot', async () => {
  const [top, bottom] = (await draw('⿰⿱丰女攵')).parts
  expect(top.box[3] / bottom.box[3]).toBeGreaterThan(0.9)
})

local('cuts the parts a sibling shares from the sibling, and draws the part that differs', async () => {
  const { origins } = await draw('⿱冖⿰彳⿳亠吕夂')
  expect(origins.slice(-3)).toEqual(['host 𡕨', 'host 𡕨', 'glyph 夂'])
  // 𣊽 holds 夂 where ⿰昬⿱攴山 holds 攴.
  expect((await draw('⿰昬⿱攴山')).parts).toHaveLength(3)
})

local('gives a flat top the most its cut may stretch, and the rest to the part below', async () => {
  const [top, stem] = (await draw('⿰⿱罒丨禺')).parts
  expect(top.box[3]).toBeLessThan(0.75 * top.box[2])
  expect(stem.box[3]).toBeGreaterThan(1.5 * top.box[3])
})

local('keeps a lone stem at its stroke width and under the ink above it', async () => {
  const [, top, stem] = (await draw('⿰氵⿱日丨')).parts
  expect(stem.box[2]).toBeLessThan(120)
  expect(stem.box[1]).toBeGreaterThan(top.box[1] + 0.8 * top.box[3])
  expect(stem.box[3]).toBeGreaterThan(top.box[3])
})
