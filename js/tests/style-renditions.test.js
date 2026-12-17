import { expect, test } from 'bun:test'
import { composerPreview } from '../src/index.js'
import { sourceFor, styleRenditions, traitKey, traitsOf } from '../src/source.js'

test('styleRenditions reports matched/native only when the face has an overlay for the sequence', () => {
  expect(styleRenditions('⿵門T', 'regular')).toEqual(['matched', 'native'])
  expect(styleRenditions('⿵門T', 'sans')).toEqual([])
  expect(styleRenditions('⿰彳ヱ', 'woodblock')).toEqual(['matched', 'native'])
  expect(styleRenditions('⿰彳ヱ', 'regular')).toEqual(['matched', 'native'])
  expect(styleRenditions('⿰彳ヱ', 'sans')).toEqual([])
  expect(styleRenditions('⿰木口', 'regular')).toEqual([])
  expect(styleRenditions('⿰木口', 'woodblock')).toEqual([])
})

test('traitKey stays backward-compatible for matched and distinguishes native rendition', () => {
  const traits = traitsOf('⿵門T')
  const matched = traitKey(traits, 'regular')
  expect(traitKey(traits, 'regular', 'matched')).toBe(matched)
  expect(matched).not.toContain('rendition:')
  expect(traitKey(traits, 'regular', 'native')).toBe(`${matched},rendition:native`)
})

test('sourceFor skips paired style overlay when rendition is native', async () => {
  const seen = []
  const read = async path => {
    seen.push(path)
    return new Response(new Uint8Array(), { status: 404 })
  }
  const fallback = { manifest: { constants: {} }, ready: async () => {}, load: async () => {}, filesOf: () => new Set(), store: () => ({ manifest: { constants: {} }, rec: () => null, hosts: () => [], places: () => [] }) }

  const matchedSrc = sourceFor('⿵門T', { fontStyle: 'regular', rendition: 'matched', exported: fallback, read })
  await matchedSrc.ready()
  expect(seen.some(p => p.includes('regular-latin'))).toBe(true)

  seen.length = 0
  const nativeSrc = sourceFor('⿵門T', { fontStyle: 'regular', rendition: 'native', exported: fallback, read })
  await nativeSrc.ready()
  expect(seen.some(p => p.includes('regular-latin'))).toBe(false)
})

test('composerPreview forwards rendition to the worker and caches matched and native separately', async () => {
  const posted = []
  const preview = composerPreview({
    base: 'https://example.com/export/',
    fontStyle: 'regular',
    worker: () => {
      const fake = {
        onmessage: null,
        onerror: null,
        terminate: () => {},
        postMessage(msg) {
          posted.push(msg)
          queueMicrotask(() => fake.onmessage?.({ data: { id: msg.id, drawn: { d: `M0 0 ${msg.rendition}`, slots: [] } } }))
        },
      }
      return fake
    },
  })

  const a = await preview('⿵門T')
  const b = await preview('⿵門T', { rendition: 'native' })
  expect(a.d).toBe('M0 0 matched')
  expect(b.d).toBe('M0 0 native')
  expect(posted.map(m => m.rendition)).toEqual(['matched', 'native'])
})
