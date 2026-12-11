// @ts-nocheck
// Paired Serif Katakana outlines (Noto Serif CJK JP) for Woodblock (Nôm Na Tống).
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasWoodblockKatakana = text => /[\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/u.test(text)
const loadOutlines = () => pageLoader('sources/woodblock-katakana/outlines.json.gz')
export function woodblockKatakanaSource({ load = loadOutlines, fallback = null } = {}) {
  const safeLoad = fallback ? () => load().catch(() => ({ records: {} })) : load
  return bundledSource({ load: safeLoad, matches: hasWoodblockKatakana, fallback })
}
