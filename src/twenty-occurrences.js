// @ts-check
import index from './twenty-hosts.json' with { type: 'json' }
import { componentOccurrences } from './component-occurrences.js'
import { twentyFamily } from './twenty-catalogue.js'

/** @type {Record<string,[string,string,number]>} */
const hosts = /** @type {any} */ (index.descriptions)
const family = componentOccurrences(hosts, key =>
  twentyFamily.forms.find(form => key === form.id || key === form.text), '廿/龷', true)

/** The source IDS and regions behind an encoded occurrence.
 * @param {string} host */
export function twentyDecomposition(host) {
  if (!Object.hasOwn(hosts, host)) return null
  const [ids, regions, source] = hosts[host]
  return { ids, regions, source: index.sources[source] }
}

export const twentyCharacters = Object.freeze([...twentyFamily.subjects, ...Object.keys(hosts).filter(c => [...c].length === 1)]
  .sort((a, b) => /** @type {number} */ (a.codePointAt(0)) - /** @type {number} */ (b.codePointAt(0))))

/** Sites inside encoded hosts name their corpus spelling. Native fonts may draw a different bar. */
export const twentyOccurrences = family.occurrences
/** Select either bar explicitly. Pass null to leave the text intact. */
export const selectTwenty = family.select
