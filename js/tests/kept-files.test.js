// Parsed export files a host keeps between the sources it builds, one for each request.
import { expect, it } from 'bun:test'
import { createSource } from '../src/loader.js'
import { hexOf } from '../src/sha256.js'

const shardOf = key => { const h = hexOf(key); return `g/${h.slice(0, 2)}/${h.slice(0, 4)}.json` }
const FILES = {
  'manifest.json': { format: 7, constants: { BINARY: ['⿰'], TERNARY: ['⿲'], UNARY: ['⿾'] }, files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } } },
  'identity.json': { characters: '休', sequences: '⿰亻木', e: {}, plain: '木', undrawn: '' },
  [shardOf('木')]: { 木: { s: null, G: [] } },
}
const reader = (asked, files = FILES) => async name => {
  asked.push(name)
  return files[name] === undefined ? null : new TextEncoder().encode(JSON.stringify(files[name])).buffer
}
const names = [shardOf('木'), 'identity.json']

it('a second source reads nothing the first one kept', async () => {
  const kept = new Map(), first = [], second = []
  const read = async asked => {
    const source = createSource(reader(asked), { kept })
    await source.ready()
    await source.load(names)
    const store = source.store()
    return [store.rec('木'), store.identity('⿰亻木'), store.identity('木'), [...store.missing]]
  }
  const drawn = await read(first)
  expect(first.sort()).toEqual(['manifest.json', ...names].sort())
  expect(await read(second)).toEqual(drawn)
  expect(second).toEqual([])
  expect(drawn).toEqual([{ s: null, G: [] }, { e: '休' }, {}, []])
})

it('a file is read again once the host forgets it', async () => {
  const kept = new Map(), asked = []
  await createSource(reader([]), { kept }).ready()
  kept.delete('manifest.json')
  await createSource(reader(asked), { kept }).ready()
  expect(asked).toEqual(['manifest.json'])
})

it('nothing is kept of a read that is pending, failed, or found no shard', async () => {
  const kept = new Map(), absent = shardOf('無')
  let fail = true
  const source = createSource(async name => {
    if (name === 'identity.json' && fail) throw new Error('offline')
    return reader([])(name)
  }, { kept })
  await source.ready()
  const pending = source.load([absent, 'identity.json'])
  expect([...kept.keys()]).toEqual(['manifest.json'])
  await expect(pending).rejects.toThrow('offline')
  expect([...kept.keys()]).toEqual(['manifest.json'])
  fail = false
  await source.load([absent, 'identity.json'])
  expect([...kept.keys()].sort()).toEqual(['identity.json', 'manifest.json'])
})

it('a manifest of another format is refused and not kept', async () => {
  const kept = new Map()
  const source = createSource(reader([], { 'manifest.json': { ...FILES['manifest.json'], format: 6 } }), { kept })
  await expect(source.ready()).rejects.toThrow('format 6')
  expect(kept.size).toBe(0)
})
