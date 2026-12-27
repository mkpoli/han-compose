import { expect, it } from 'bun:test'
import exports from 'han-compose/exports.json' with { type: 'json' }
import { readFileSync } from 'node:fs'

const STYLES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

it('names one published export for each style', () => {
  expect(Object.keys(exports).sort()).toEqual([...STYLES].sort())
  for (const style of STYLES)
    expect(exports[style]).toMatch(new RegExp(`^https://composer\\.glyphatlas\\.org/[0-9a-f]{12}-${style}-compose-layout-[^/]+/$`))
})

it('has the README name no older export', () => {
  const named = readFileSync(new URL('../README.md', import.meta.url), 'utf8').match(/https:\/\/composer\.glyphatlas\.org\/[^\s'"`)]+/g) ?? []
  for (const url of named) expect(Object.values(exports)).toContain(url)
})
