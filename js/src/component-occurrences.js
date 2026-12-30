// @ts-check
import { tokens } from './tokens.js'
import { arity, splitToneMarks } from './tree.js'

/** @typedef {{ path: number[], text: string, form: string }} Occurrence */
/** @typedef {{ text: string, start: number, end: number }} Span */

/** @param {string} text */
function leaves(text) {
  const parts = tokens(text)
  const subtractions = parts.filter(t => t.text.startsWith('㇯'))
  return parts.filter(t => t.text && !arity([...t.text][0]) &&
    !subtractions.some(s => s.path.every((v, i) => t.path[i] === v)))
}

/** Expand only the ancestors of a selected site. An explicit choice can force
 * an encoded host open even when its nominal form matches the requested form.
 * @param {Record<string, [string,string,number]>} hosts
 * @param {(text: string) => {id: string, text: string} | undefined} resolve
 * @param {string} label @param {boolean} [explicit] */
export function componentOccurrences(hosts, resolve, label, explicit = false) {
  // Cache the token offsets of the immutable index. Draft strings are read afresh.
  const parsed = new Map()
  /** @param {string} text @param {number[]} prefix @param {Span[]} frames
   * @param {ReturnType<typeof leaves>} parts
   * @returns {Generator<{ site: Occurrence, frames: Span[] }>} */
  function* walk(text, prefix, frames, parts) {
    for (const token of parts) {
      const { rest } = splitToneMarks(token.text)
      const choice = resolve(rest)
      const expanded = !choice && Object.hasOwn(hosts, rest) ? hosts[rest][0] : null
      if (!expanded && !choice) continue
      const path = prefix.concat(token.path)
      const route = [...frames, { text, start: token.start, end: token.start + rest.length }]
      if (expanded) {
        let children = parsed.get(expanded)
        if (!children) {
          children = leaves(expanded)
          parsed.set(expanded, children)
        }
        yield* walk(expanded, path, route, children)
      } else if (choice) {
        yield { site: { path, text: rest, form: choice.id }, frames: route }
      }
    }
  }

  /** @param {string} ids @returns {Occurrence[]} */
  function occurrences(ids) {
    return Array.from(walk(ids, [], [], leaves(ids)), result => result.site)
  }

  /** @param {string} ids @param {readonly number[]} path @param {string | null} form */
  function select(ids, path, form) {
    const replacement = form === null ? null : resolve(form)?.text
    if (form !== null && !replacement) throw new RangeError('Unknown ' + label + ' form: ' + form)
    for (const { site, frames } of walk(ids, [], [], leaves(ids))) {
      if (path.length !== site.path.length || !path.every((v, i) => site.path[i] === v)) continue
      if (replacement === null || (replacement === site.text && (!explicit || frames.length === 1))) return ids
      return frames.reduceRight((part, span) =>
        span.text.slice(0, span.start) + part + span.text.slice(span.end), replacement)
    }
    throw new RangeError('No ' + label + ' at operand path [' + path.join(', ') + ']')
  }

  return { occurrences, select }
}
