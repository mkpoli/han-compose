// @ts-check
import index from './si-hosts.json' with { type: 'json' }
import { componentOccurrences } from './component-occurrences.js'
import { resolveSiForm } from './si-forms.js'

/** @type {Record<string,[string,string,number]>} */
const hosts = /** @type {any} */ (index.descriptions)

/** Encoded characters with a documented path to 巳, 己, 已, or 㔾, in code point order. */
export const siCharacters = Object.freeze(['巳', '己', '已', '㔾', ...Object.keys(hosts).filter(c => [...c].length === 1)]
  .sort((a, b) => /** @type {number} */ (a.codePointAt(0)) - /** @type {number} */ (b.codePointAt(0))))

/** The sourced decomposition used when an edit opens this operand.
 * @param {string} host */
export function siDecomposition(host) {
  const row = hosts[host]
  return Object.hasOwn(hosts, host) ? { ids: row[0], regions: row[1], source: index.sources[row[2]] } : null
}

const family = componentOccurrences(hosts, resolveSiForm, '巳/己/已/㔾')
export const siOccurrences = family.occurrences
export const selectSi = family.select
