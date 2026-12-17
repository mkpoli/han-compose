// @ts-nocheck
// Paired brush Katakana outlines (Yuji Syuku) for Regular Kai (TW-Kai).
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasRegularKatakana = text => /[\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/u.test(text)
const loadOutlines = () => pageLoader('sources/regular-katakana/outlines.json.gz')
export function regularKatakanaSource({ load = loadOutlines, fallback = null } = {}) {
  const safeLoad = fallback ? () => load().catch(() => ({ records: {} })) : load
  return bundledSource({ load: safeLoad, matches: hasRegularKatakana, fallback })
}
