// @ts-nocheck
// Unicode Small Seal glyphs for the supported CHISE descriptions and their components,
// plus Sealie's reviewed positional Small Seal component templates (&SEAL-<id>;).
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'
import templateKeys from '../data/sources/small-seal/templates-index.json' with { type: 'json' }

const TEMPLATE_KEYS = new Set(templateKeys)

export const hasSmallSeal = text => /[\u{3D000}-\u{3FC3F}]/u.test(text)
export const hasSmallSealTemplate = text => /&SEAL-[A-Za-z0-9_-]+;/.test(text)
export const hasBundledSmallSealTemplate = key => TEMPLATE_KEYS.has(key)
const loadOutlines = () => pageLoader('sources/small-seal/outlines.json.gz')
const loadTemplates = () => pageLoader('sources/small-seal/templates.json.gz')
export function smallSealSource({ load = loadOutlines, fallback = null } = {}) {
  return bundledSource({ load, matches: hasSmallSeal, fallback })
}
export function smallSealTemplatesSource({ load = loadTemplates, fallback = null } = {}) {
  return bundledSource({ load, matches: hasSmallSealTemplate, fallback })
}
