// The Worker draws every sequence of one export from one source of it: the export's manifest and
// layout are read once, by a warming or by the first drawing, whatever the sequences that follow.
import { expect, it } from 'bun:test'
import { constants, files, layout, ops, records, serifFiles, shards } from './fixtures/small-export.js'
import { served } from './support.js'

it('reads an export once for a warming and for sequences of different kinds', async () => {
  const previousSelf = globalThis.self, previousFetch = globalThis.fetch
  const messages = [], asked = []
  globalThis.self = { postMessage: message => messages.push(message) }
  globalThis.fetch = served(files, asked)
  try {
    // A query makes this the module's own copy: another test's Worker keeps its handler and sources.
    await import('../src/worker.js?one-export')
    const send = data => globalThis.self.onmessage({ data: { base: '/', fontStyle: 'sans', ...data } })
    await send({ id: 1, warm: true })
    expect(messages.at(-1)).toEqual({ id: 1, warm: true })
    // A plain description, one with a loose mark, and one drawn from the export by preference.
    await send({ id: 2, sequence: '⿰木口' })
    await send({ id: 3, sequence: '⿰木口́' })
    await send({ id: 4, sequence: '木', preferExport: true })
    expect(messages.filter(message => message.drawn).map(message => message.id)).toEqual([2, 3, 4])
    const times = name => asked.filter(path => path.endsWith(name)).length
    expect(times('manifest.json')).toBe(1)
    expect(times('layout.json')).toBe(1)
    // A record or host list read for one sequence is not read again for the next.
    const shards = asked.filter(path => /^[gp]\//.test(path))
    expect(shards.length).toBeGreaterThan(0)
    expect(new Set(shards).size).toBe(shards.length)
  } finally {
    globalThis.self = previousSelf
    globalThis.fetch = previousFetch
  }
})

it('mixes active exports in the worker and returns a sketch before the drawing', async () => {
  const previousSelf = globalThis.self, previousFetch = globalThis.fetch
  const messages = []
  globalThis.self = { postMessage: message => messages.push(message) }
  globalThis.fetch = served(files, [])
  try {
    await import('../src/worker.js?five-face-mix')
    const faces = [{style:'sans',base:'/',share:0.25},{style:'regular',base:'/',share:0.75}]
    const send = weight => globalThis.self.onmessage({ data:{ id:1,sequence:'⿰木口', separate:true, faces, weight } })
    await send(1)
    expect(messages[0].sketch?.length).toBe(2)
    const neutral = messages.at(-1).drawn
    expect(neutral.parts.map(p => p.leaf)).toEqual([0,1])
    await send(1.35)
    expect(messages.at(-1).drawn.d).not.toBe(neutral.d)
  } finally {
    globalThis.self = previousSelf
    globalThis.fetch = previousFetch
  }
})

it('reuses the neutral serif placement across heavy slider changes', async () => {
  const previousSelf = globalThis.self, previousFetch = globalThis.fetch
  const messages = []
  globalThis.self = { postMessage: message => messages.push(structuredClone(message)) }
  globalThis.fetch = served(serifFiles(), [])
  try {
    await import('../src/worker.js?serif-weight')
    const faces = [{ style: 'serif', base: '/', share: 1 }]
    const draw = async weight => {
      await globalThis.self.onmessage({ data: { id: 1, sequence: '木', faces, weight } })
      return messages.at(-1).drawn.d
    }
    const neutral = await draw(1)
    const bold = await draw(1.5)
    expect(bold).not.toBe(neutral)
    expect(bold.split('Z')[0]).toBe(neutral.split('Z')[0])
    expect(await draw(1)).toBe(neutral)
    expect(await draw(1.5)).toBe(bold)
  } finally {
    globalThis.self = previousSelf
    globalThis.fetch = previousFetch
  }
})

it('refreshes the sketch after composing so a cold worker matches a warm source', async () => {
  const previousSelf = globalThis.self, previousFetch = globalThis.fetch
  const messages = []
  globalThis.self = { postMessage: message => messages.push(message) }
  // Identity-copy weights on the two operands' usual boxes so loading a glyph record changes `predict()`.
  const rows = ops.length + 2 * 81
  const w = new Uint16Array(rows * 8)
  for (let k = 0; k < 4; k++) {
    w[(ops.length + k) * 8 + k] = 0x3c00 // 1.0 in IEEE float16
    w[(ops.length + 81 + k) * 8 + 4 + k] = 0x3c00
  }
  const customLayout = {
    ...layout,
    defaults: { ...layout.defaults, L: [50, 50, 450, 850], R: [500, 50, 950, 850] },
    seeds: [[{ shape: [rows, 8], data: Buffer.from(w.buffer).toString('base64') }, Buffer.alloc(32).toString('base64')]],
  }
  const customRecords = {
    ...records,
    木: { ...records.木, u: { L: [[50, 50, 260, 850], [0, 0, 0, 0], 10] } },
    口: { ...records.口, u: { R: [[300, 50, 950, 850], [0, 0, 0, 0], 10] } },
  }
  const customFiles = {
    'manifest.json': JSON.stringify({ format: 7, files: { layout: { path: 'layout.json' }, identity: { path: 'identity.json' } }, constants, spelled: [] }),
    'layout.json': JSON.stringify(customLayout),
    ...shards('g', Object.entries(customRecords)),
  }
  globalThis.fetch = served(customFiles, [])
  try {
    await import('../src/worker.js?post-compose-sketch')
    const send = data => globalThis.self.onmessage({ data: { base: '/', fontStyle: 'sans', separate: true, ...data } })
    await send({ id: 1, sequence: '⿰木口' })
    const coldSketches = messages.filter(m => m.id === 1 && m.sketch).map(m => m.sketch)
    expect(coldSketches.length).toBe(2)
    expect(coldSketches[0][0].box[2]).toBeCloseTo(400, 1)
    expect(coldSketches[1][0].box[2]).toBeCloseTo(210, 1)
    await send({ id: 2, sequence: '⿰木口' })
    const warmSketches = messages.filter(m => m.id === 2 && m.sketch).map(m => m.sketch)
    expect(warmSketches.length).toBe(1)
    expect(coldSketches.at(-1)).toEqual(warmSketches[0])
  } finally {
    globalThis.self = previousSelf
    globalThis.fetch = previousFetch
  }
})
