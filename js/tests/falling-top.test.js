import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'bun:test'
import { fallingTop } from '../src/falling-top.js'
import { compose, createSource } from '../src/loader.js'

const root = resolve(process.env.HOME ?? '', 'projects/Philology/exports/f7')
const faces = {
  sans: 'sans-c66fb03-siblings-b1b061e', serif: 'serif-bdfd736-siblings-b1b061e', woodblock: 'woodblock-bb67056',
  fangsong: 'fangsong-bb67056', regular: 'regular-bb67056', 'pen-writing': 'pen-writing-bb67056',
}

it('names the stroke at the head of a stack, and leaves strokes on their own', () => {
  const isStroke = (/** @type {any} */ node) => ['丿', '㇒', '一', '丶'].includes(node)
  expect(fallingTop(['⿳', '丿', '车', '一'], isStroke)).toEqual(['⿳', '㇒', '车', '一'])
  expect(fallingTop(['⿳', '丿', '丿', '丿'], isStroke)).toBeNull()
  expect(fallingTop(['⿱', '丿', '乀'], isStroke)).toBeNull()
  expect(fallingTop(['⿱', '丿', ['⿱', '丿', '丿']], isStroke)).toBeNull()
  expect(fallingTop(['⿱', '木', '丿'], isStroke)).toBeNull()
  expect(fallingTop(['⿰', '丿', '木'], isStroke)).toBeNull()
  expect(fallingTop(['⿱', '丿', ['⿹', '#(-𠃌㇉)', '一']], isStroke)).toBeNull()
})

for (const [style, name] of Object.entries(faces)) {
  const dir = join(root, name)
  it.if(existsSync(join(dir, 'manifest.json')))(`draws ⿳丿车一 with a flat head and 车 standing on the bar in ${style}`, async () => {
    const source = createSource(async file => {
      if (!existsSync(join(dir, file))) return null
      const bytes = readFileSync(join(dir, file))
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    })
    await source.ready()
    const { parts } = await compose(source, '⿳丿车一', { fontStyle: style, separate: true })
    const [fall, che, bar] = parts.map(p => p.box)
    expect(fall[2]).toBeGreaterThan(2.5 * fall[3])
    expect(che[1] + che[3]).toBeGreaterThan(bar[1])
    // 夕 ends in a sweep, which stands on nothing.
    const evening = (await compose(source, '⿳丿夕一', { fontStyle: style, separate: true })).parts.map(p => p.box)
    expect(evening[1][1] + evening[1][3]).toBeLessThan(evening[2][1] + 0.7 * evening[2][3])
  })
}

const kai = join(root, faces.regular)
it.if(existsSync(join(kai, 'manifest.json')))('keeps 木 where 丿木 is drawn as one character', async () => {
  const source = createSource(async file => {
    if (!existsSync(join(kai, file))) return null
    const bytes = readFileSync(join(kai, file))
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })
  await source.ready()
  const { origins } = await compose(source, '⿳丿木⿰黽龜', { fontStyle: 'regular' })
  expect(origins.some(origin => /[禾木]/.test(origin))).toBe(true)
  expect(origins).not.toContain('host 采')
})
