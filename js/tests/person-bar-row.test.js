import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { makePart, commands } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'

// ⿸攸X opens into ⿲亻丨⿱攵X. In 倏 the 丨 is short and stands close to 亻; 川's middle stroke is
// another full-height column.
const FRAME = [0, 0, 1000, 1000]
const rect = ([x0, y0, x1, y1]) => makePart([{ ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
  heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]) }])
const entry = (h, b, fr = FRAME) => ({ h, op: '⿲', b, fr, k: [0], p: undefined })
const PERSON = [40, 0, 260, 1000], BAR = [300, 200, 360, 760], COLUMN = [400, 0, 1000, 1000]
const hosts = {
  '亻L': [entry('倏', PERSON), entry('仁', [0, 0, 300, 1000])],
  '丨C': [entry('川', [450, 0, 550, 1000]), entry('倏', BAR)],
  '⿱攵犬R': [entry('倏', COLUMN)],
}
const sequences = { 倏: '⿲亻丨⿱攵犬' }

const composer = ({ exclude = [] } = {}) => {
  const store = { manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => [], places: () => [] }
  const c = new Composer(store, { exclude })
  c.hostsOf = (written, place) => hosts[written + place] ?? []
  c.identity = key => sequences[key] ? { s: sequences[key] } : null
  c.ranked = (op, index, node) => (hosts[node + c.slot(op, index)] ?? []).filter(h => !c.excluded(h.h)).map(h => [0, { record: h }])
  c.pieceOf = h => rect(h.b)
  c.ink = () => 1
  c.node = (node, region) => [{ node, region }]
  return c
}

describe('⿲亻丨X keeps 攸 left side from one host (#675)', () => {
  it('cuts 亻 and 丨 from one host that writes both, at that host’s spacing', () => {
    const c = composer()
    const parts = c.personBarRow(c.parse('⿲亻丨⿱攵久'), [0, 0, 500, 1000])
    expect(parts.slice(0, 2).map(part => part.origin)).toEqual(['host 倏', 'host 倏'])
    const [person, bar, rest] = parts
    expect(person.target).toEqual([20, 0, 130, 1000])
    // The bar keeps its own short span and stands just right of 亻, where 倏 draws it.
    expect(bar.target).toEqual([150, 200, 180, 760])
    expect(rest).toEqual({ node: ['⿱', '攵', '久'], region: [200, 0, 500, 1000] })
  })

  it('takes the next host when the best is excluded, and none without a shared host', () => {
    expect(composer({ exclude: ['倏'] }).personBarRow(['⿲', '亻', '丨', ['⿱', '攵', '久']], FRAME)).toBeNull()
    const c = composer()
    for (const node of [['⿲', '亻', '木', '久'], ['⿲', '丨', '亻', '久'], ['⿰', '亻', '丨'], Object.assign(['⿲', '亻', '丨', '久'], { note: 'x' })])
      expect(c.personBarRow(node, FRAME)).toBeNull()
  })

  it('pairs bars with their 亻 before ranking, so a shortlist of other columns cannot drop the host', () => {
    const c = composer()
    c.ranked = () => Array.from({ length: 16 }, (_, i) => [0, { record: entry(String.fromCodePoint(0x5ddd + i), [450, 0, 550, 1000]) }])
    expect(c.personBarRow(['⿲', '亻', '丨', '久'], FRAME).slice(0, 2).map(part => part.origin)).toEqual(['host 倏', 'host 倏'])
  })

  it('without the host’s right column, X starts just past the bar', () => {
    const c = composer()
    const saved = hosts['⿱攵犬R']
    delete hosts['⿱攵犬R']
    try {
      const [, , rest] = c.personBarRow(['⿲', '亻', '丨', '久'], FRAME)
      expect(rest.region).toEqual([400, 0, 1000, 1000])
    } finally { hosts['⿱攵犬R'] = saved }
  })
})
