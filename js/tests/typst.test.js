// The glyph table the Typst package reads: outlines as absolute commands, and what a document lacks.
import { describe, expect, it } from 'bun:test'
import { eachLimited, glyphRecord, isTable, missingSequences, pathCommands, readTable, svgRecord, TABLE_FORMAT, tableKey } from '../src/typst.js'

describe('path commands', () => {
  it('keeps absolute lines and curves, rounded to a tenth', () => {
    expect(pathCommands('M600.54 766L887.5 766Q10 20 30.04 40C1 2 3 4 5 6Z')).toEqual([
      ['M', 600.5, 766], ['L', 887.5, 766], ['Q', 10, 20, 30, 40], ['C', 1, 2, 3, 4, 5, 6], ['Z'],
    ])
  })
  it('writes out relative, horizontal, vertical and repeated commands', () => {
    expect(pathCommands('m10 10 5 0h5v5l-10 0zm1 1')).toEqual([
      ['M', 10, 10], ['L', 15, 10], ['L', 20, 10], ['L', 20, 15], ['L', 10, 15], ['Z'], ['M', 11, 11],
    ])
  })
  it('reflects the last control point for shorthand curves', () => {
    expect(pathCommands('M0 0C0 10 10 10 10 0S20 -10 20 0')).toEqual([
      ['M', 0, 0], ['C', 0, 10, 10, 10, 10, 0], ['C', 10, -10, 20, -10, 20, 0],
    ])
    expect(pathCommands('M0 0Q5 10 10 0T20 0')).toEqual([['M', 0, 0], ['Q', 5, 10, 10, 0], ['Q', 15, -10, 20, 0]])
  })
  it('refuses arcs and malformed data', () => {
    expect(pathCommands('M0 0A5 5 0 0 1 10 0')).toBeNull()
    expect(pathCommands('M0')).toBeNull()
    expect(pathCommands('10 10')).toBeNull()
    expect(pathCommands('M0 0Z5')).toBeNull()
  })
})

describe('glyph records', () => {
  it('keeps a plain drawing as its outline', () => {
    expect(glyphRecord({ d: 'M0 0L1 0L1 1Z' })).toEqual({ path: [['M', 0, 0], ['L', 1, 0], ['L', 1, 1], ['Z']] })
  })
  it('keeps a drawing with a cut as its SVG', () => {
    const record = glyphRecord({ d: 'M0 0L1 0L1 1Z', cut: 'M0 0L1 1L0 1Z' })
    expect('svg' in record && record.svg.includes('<mask')).toBe(true)
  })
  it('reads plain SVG paths as an outline and keeps the rest as SVG', () => {
    expect(svgRecord('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><path d="M0 0L1 0L1 1Z"/></svg>')).toEqual({
      path: [['M', 0, 0], ['L', 1, 0], ['L', 1, 1], ['Z']],
    })
    const clipped = '<svg viewBox="0 0 1000 1000"><mask id="m"><path d="M0 0L1 1Z"/></mask><path d="M0 0L1 0L1 1Z"/></svg>'
    expect(svgRecord(clipped)).toEqual({ svg: clipped })
  })
})

describe('the glyph table', () => {
  const bases = { sans: 'https://a/', serif: 'https://b/' }
  it('drops a style drawn from another export, and a table of another format', () => {
    const text = JSON.stringify({ format: TABLE_FORMAT, bases: { sans: 'https://a/', serif: 'https://old/' }, glyphs: { sans: { 甲: { path: [] } }, serif: { 乙: { path: [] } } } })
    expect(readTable(text, bases).glyphs).toEqual({ sans: { 甲: { path: [] } } })
    expect(readTable(JSON.stringify({ format: 0, glyphs: { sans: { 甲: {} } } }), bases).glyphs).toEqual({})
    expect(readTable('not json', bases).glyphs).toEqual({})
    expect([isTable(text), isTable('{"format":2}'), isTable('not json'), isTable(null)]).toEqual([true, false, false, false])
  })
  it('lists each sequence the table lacks once, by style', () => {
    const table = { glyphs: { sans: { '⿰亻哥': { path: [] } } } }
    const wanted = [{ ids: '⿰亻哥', style: 'sans' }, { ids: '⿰亻哥', style: 'serif' }, { ids: '⿰口馬', style: 'sans' }, { ids: '⿰口馬', style: 'sans' }]
    expect([...missingSequences(wanted, table)]).toEqual([
      ['serif', [{ ids: '⿰亻哥', exclude: [], key: '⿰亻哥' }]],
      ['sans', [{ ids: '⿰口馬', exclude: [], key: '⿰口馬' }]],
    ])
  })
  it('keys a drawing by the characters it may not take, as the package does', () => {
    expect(tableKey('⿰口馬', '馬嗎嗎')).toBe('⿰口馬\u001f嗎馬')
    expect(tableKey('X', '\uF900𠀀')).toBe('X\u001f\uF900𠀀')
    const wanted = [{ ids: '⿰口馬', style: 'sans', exclude: '嗎' }, { ids: '⿰口馬', style: 'sans' }]
    expect(missingSequences(wanted, { glyphs: { sans: { '⿰口馬': { path: [] } } } }).get('sans')).toEqual([{ ids: '⿰口馬', exclude: ['嗎'], key: '⿰口馬\u001f嗎' }])
  })
})

describe('drawing several at once', () => {
  it('runs every item, at most limit at once', async () => {
    let running = 0, most = 0
    const done = []
    await eachLimited([1, 2, 3, 4, 5], 2, async item => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, 5))
      running--
      done.push(item)
    })
    expect(done.sort()).toEqual([1, 2, 3, 4, 5])
    expect(most).toBe(2)
  })

  it('starts nothing more once a task throws', async () => {
    const started = []
    const run = eachLimited([1, 2, 3, 4, 5], 2, async item => {
      started.push(item)
      await new Promise(resolve => setTimeout(resolve, 5))
      if (item === 1) throw new Error('one')
    })
    await expect(run).rejects.toThrow('one')
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(started.length).toBeLessThan(5)
  })

  it('runs one at a time for a limit below one', async () => {
    const done = []
    await eachLimited([1, 2], 0, async item => { done.push(item) })
    expect(done).toEqual([1, 2])
  })
})
