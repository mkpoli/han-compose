// @ts-nocheck
// Paired brush-calligraphic Latin outlines (Yuji Syuku) for Regular Kai (TW-Kai).
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasRegularLatin = text => /[\u0021-\u007E\u00A1-\u00FF]/u.test(text)
const loadOutlines = () => pageLoader('sources/regular-latin/outlines.json.gz')
export function regularLatinSource({ load = loadOutlines, fallback = null } = {}) {
  const safeLoad = fallback ? () => load().catch(() => ({ records: {} })) : load
  return bundledSource({ load: safeLoad, matches: hasRegularLatin, fallback })
}
