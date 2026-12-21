import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isAtomicForm, isComponentForm } from '../src/component-forms.js'

it('provides native Fangsong 𦈢 (U+26222) lifted from 卸 as an atomic component form (#872)', () => {
  expect(isComponentForm('𦈢', 'fangsong')).toBe(true)
  expect(isAtomicForm('𦈢', 'fangsong')).toBe(true)
  expect(componentDrawing('𦈢', 'fangsong')?.d).toMatch(/^M/)
  const parts = componentParts('𦈢', undefined, 'fangsong') ?? []
  expect(parts.length).toBe(1)
  const [x0, y0, x1, y1] = parts[0].part.box
  expect(x1 - x0).toBeGreaterThan(400)
  expect(y1 - y0).toBeGreaterThan(700)
})
