import { describe, expect, it } from 'bun:test'
import { referenceLayout } from '../src/reference-layout.js'

describe('grass radical row spacing (⿱艹才 and ⿱艹么)', () => {
  it('separates FangSong 才 cleanly beneath 艹 in ⿱艹才', () => {
    const entry = referenceLayout(['⿱', '艹', '才'], 'fangsong')
    expect(entry).not.toBeNull()
    expect(entry?.encoded).toBe('𦬁')
    const [, top] = entry.cells[0]
    const [, bot] = entry.cells[1]
    expect(top[1]).toBeGreaterThan(bot[3])
  })

  it('separates full-scale Regular 么 cleanly beneath 艹 in ⿱艹么', () => {
    const entry = referenceLayout(['⿱', '艹', '么'], 'regular')
    expect(entry).not.toBeNull()
    const [, top] = entry.cells[0]
    const [, bot] = entry.cells[1]
    expect(top[1]).toBeGreaterThan(bot[3])
    expect(bot[2] - bot[0]).toBeGreaterThanOrEqual(800)
    expect(bot[3] - bot[1]).toBeGreaterThanOrEqual(700)
  })
})
