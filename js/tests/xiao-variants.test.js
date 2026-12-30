import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { plainBase, plainVariantSource } from '../src/plain-variants.js'
import { character, constants } from './fixtures/small-export.js'

const keys = [0, 1, 2, 3].map(i => '消' + String.fromCodePoint(0xE0100 + i))
const water = character('氵', [[100, 50, 210, 670]])
const native = character('消', [[120, 40, 840, 740]])
function make(fontStyle, own = {}, exclude = []) {
  const records = { 氵: water, 消: native, ...own }
  const fallback = { store: () => ({
    manifest: { constants, spelled: [] }, layout: null, missing: new Set(),
    rec: key => records[key] ?? null, hosts: () => [], places: () => [],
  }) }
  const source = plainVariantSource({ fallback, style: fontStyle })
  return new Composer(source.store(), { fontStyle, exclude })
}

for (const face of ['sans', 'serif', 'woodblock', 'regular', 'fangsong', 'pen-writing']) {
  test(face + ' resolves the two registered pairs of 消 with the requested dots', () => {
    const composer = make(face)
    const plain = face === 'woodblock' ? 1 : face === 'regular' ? -1 : 0
    for (const [i, key] of keys.entries()) {
      const base = i % 2 === plain
      expect(plainBase(key, face)).toBe(base ? '消' : null)
      const right = '肖' + String.fromCodePoint(0xE0100 + i % 2)
      const parts = composer.compose(key)
      const cells = composer.cellLayout(composer.parse(key))
      if (base) {
        expect(parts).toHaveLength(1)
        expect(cells).toHaveLength(1)
      } else {
        expect(parts.some(p => p.origin.includes(right))).toBe(true)
        expect(cells.some(p => p.origin.includes(right))).toBe(true)
        expect(make(face, {}, [right]).missingDescription(key)).toBeNull()
      }
      expect(make(face, { [key]: water }).glyphRecord(key)).toBe(water.G)
    }
  })
}
test('Noto shares its outward glyph across registries without changing unregistered selectors', () => {
  const c = make('sans', { [keys[1]]: water })
  expect(c.glyphRecord(keys[3])).toBe(water.G)
  expect(c.missingDescription('消\u{E0104}')).toBeNull()
  expect(plainBase(keys[0], 'unknown')).toBeNull()
})

test('Kaisho retains its plain glyph without borrowing Sans dots', () => {
  expect(make('kaisho').glyphRecord(keys[0])).toBe(native.G)
  expect(make('kaisho').missingDescription(keys[1])).toBeNull()
})
