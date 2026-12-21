// @ts-check
import index from './yao-hosts.json' with { type: 'json' }
import { tokens } from './tokens.js'
import { arity, splitToneMarks } from './tree.js'
import { resolveYaoForm } from './yao-forms.js'
import { resolveSilkBottomForm } from './silk-forms.js'

/** @type {Record<string,[string,string,number]>} */
const hosts = /** @type {any} */ (index.descriptions)

const NUMBERED_86 = /^&X-0*86;$/
/** @param {string} rest */
const isYaoLeaf = rest => rest === '幺' || Boolean(resolveYaoForm(rest))
/** @param {string} rest */
const isSilkBottomLeaf = rest =>
  rest === '{86}' || NUMBERED_86.test(rest) || rest === '小' || rest === '𡭔' || Boolean(resolveSilkBottomForm(rest))

/** @typedef {{ path: number[], text: string, defaultBottom: '⿲丶丶丶' | '{86}' | '小', form: string | null }} SilkOccurrence */
/** @typedef {{ text: string, start: number, end: number }} Span */

/** @param {string} text */
function parseEntries(text) {
  const parts = tokens(text)
  const subtractions = parts.filter(t => t.text.startsWith('㇯'))
  const visible = parts.filter(t => t.text && !subtractions.some(s => s.path.every((v, i) => t.path[i] === v)))
  const byPath = new Map(visible.map(t => [t.path.join('.'), t]))
  const leafList = visible.filter(t => !arity([...t.text][0]))
  return { byPath, leafList, visible }
}

const parsed = new Map()
/** @param {string} text */
function cachedEntries(text) {
  let entry = parsed.get(text)
  if (!entry) {
    entry = parseEntries(text)
    parsed.set(text, entry)
  }
  return entry
}

/** @param {string} text @param {number[]} prefix @param {Span[]} frames
 * @param {ReturnType<typeof parseEntries>} entries
 * @returns {Generator<{ site: SilkOccurrence, frames: Span[] }>} */
function* walk(text, prefix, frames, entries) {
  // Case 1a: explicit ⿱<幺-or-variant>⿲丶丶丶 (native ids-input spelling of 糹).
  for (const token of entries.visible) {
    if (token.text !== '⿲' || !token.path.length || token.path[token.path.length - 1] !== 1) continue
    const parentPath = token.path.slice(0, -1)
    const parentTok = entries.byPath.get(parentPath.join('.'))
    const leftTok = entries.byPath.get([...parentPath, 0].join('.'))
    if (parentTok?.text !== '⿱' || !leftTok || !isYaoLeaf(splitToneMarks(leftTok.text).rest)) continue
    const d0 = entries.byPath.get([...token.path, 0].join('.'))
    const d1 = entries.byPath.get([...token.path, 1].join('.'))
    const d2 = entries.byPath.get([...token.path, 2].join('.'))
    if (d0?.text === '丶' && d1?.text === '丶' && d2?.text === '丶') {
      const spanText = text.slice(token.start, d2.end)
      const path = prefix.concat(token.path)
      const route = [...frames, { text, start: token.start, end: d2.end }]
      yield { site: { path, text: spanText, defaultBottom: '⿲丶丶丶', form: null }, frames: route }
    }
  }
  for (const token of entries.leafList) {
    const { rest } = splitToneMarks(token.text)
    const path = prefix.concat(token.path)
    // Case 1b: explicit ⿱<幺-or-variant><silk-bottom-leaf> written directly in `text`.
    if (token.path.length && token.path[token.path.length - 1] === 1 && isSilkBottomLeaf(rest)) {
      const parentPath = token.path.slice(0, -1)
      const parentTok = entries.byPath.get(parentPath.join('.'))
      const leftTok = entries.byPath.get([...parentPath, 0].join('.'))
      if (parentTok?.text === '⿱' && leftTok && isYaoLeaf(splitToneMarks(leftTok.text).rest)) {
        const choice = resolveSilkBottomForm(rest)
        let defaultBottom = /** @type {'⿲丶丶丶' | '{86}' | '小'} */ ('小')
        if (rest === '{86}' || NUMBERED_86.test(rest)) {
          defaultBottom = '{86}'
        } else if (choice) {
          const grandPath = parentPath.slice(0, -1)
          const grandTok = parentPath.length ? entries.byPath.get(grandPath.join('.')) : null
          const parentIdx = parentPath.length ? parentPath[parentPath.length - 1] : -1
          defaultBottom = (grandTok?.text === '⿰' || grandTok?.text === '⿲') && parentIdx === 0 ? '⿲丶丶丶' : '小'
        }
        const route = [...frames, { text, start: token.start, end: token.start + rest.length }]
        yield { site: { path, text: rest, defaultBottom, form: choice?.id ?? null }, frames: route }
        continue
      }
    }
    // Case 2: encoded character in `yao-hosts.json` (糹, 糸, 紅, 結, 絲, 系, 緊, 素, ...).
    const expanded = Object.hasOwn(hosts, rest) ? hosts[rest][0] : null
    if (!expanded) continue
    const route = [...frames, { text, start: token.start, end: token.start + rest.length }]
    yield* walk(expanded, path, route, cachedEntries(expanded))
  }
}

/** Each separately addressable 糹/糸 lower-part site in `ids` and its reachable encoded operands.
 * @param {string} ids @returns {SilkOccurrence[]} */
export function silkOccurrences(ids) {
  return Array.from(walk(ids, [], [], parseEntries(ids)), result => result.site)
}

/** Write a 糹/糸 lower-part form (`small`, `straight`, `dots`, or `null` for default) at one operand path.
 * Expands only ancestors of the requested occurrence, leaving existing 幺 variants and surrounding tokens intact.
 * @param {string} ids @param {readonly number[]} path @param {string | null} form */
export function selectSilkBottom(ids, path, form) {
  const resolved = form === null ? null : resolveSilkBottomForm(form)
  if (form !== null && !resolved) throw new RangeError('Unknown 糹 bottom form: ' + form)
  for (const { site, frames } of walk(ids, [], [], parseEntries(ids))) {
    if (path.length !== site.path.length || !path.every((v, i) => site.path[i] === v)) continue
    const replacement = resolved ? resolved.text : site.defaultBottom
    if (replacement === site.text) return ids
    return frames.reduceRight((part, span) =>
      span.text.slice(0, span.start) + part + span.text.slice(span.end), replacement)
  }
  throw new RangeError('No 糹/糸 bottom at operand path [' + path.join(', ') + ']')
}
