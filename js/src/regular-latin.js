// @ts-nocheck
// Matched OFL Fraunces outlines for Regular Kai.
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasRegularLatin = text => /[\u0021-\u007E\u00A1-\u00FF]/u.test(text)
const loadOutlines = () => pageLoader('sources/regular-latin/outlines.json.gz')
export function regularLatinSource({ load = loadOutlines, fallback = null } = {}) {
  const safeLoad = fallback ? () => load().catch(() => ({ records: {} })) : load
  return bundledSource({ load: safeLoad, matches: hasRegularLatin, fallback })
}
