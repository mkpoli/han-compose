// @ts-check
// 丆 over a part with a level bar at the top (皿 回 巳 且 旦 罒 𥃬 𦉷, and 日 囬 貝 𦉫): one component with the short sweep of
// 百 and 面. `ding-top-forms.json`, which `scripts/build-ding-top.mjs` writes and the Python composer
// reads too, holds it drawn in every face.
import forms from './ding-top-forms.json' with { type: 'json' }

const TOPPED = new Set(Object.keys(forms.sans).map(text => [...text][2]))

/** `node` with 丆 and such a part standing next to each other in a stack made one operand, however the
 *  stack is nested: ⿳宀丆皿 and ⿱⿱宀丆皿 as ⿱宀⿱丆皿.
 *  @param {any} node @param {(node: any, visit: (operand: any) => any) => any} mapOperands
 *  @param {(node: any) => boolean} named whether a description is a character's own, which stays as it is
 *  @returns {any} */
export function joinDingTop(node, mapOperands, named) {
  if (!Array.isArray(node) || named(node)) return node
  const out = mapOperands(node, operand => joinDingTop(operand, mapOperands, named)), children = out.slice(1)
  if (!isStack(node)) return out
  const pair = (/** @type {any[]} */ rows, /** @type {number} */ i) => rows[i] === '丆' && TOPPED.has(rows[i + 1])
  // The rows of a nested stack from the top down. A joined component is one row, and so is a
  // character's own description that holds one (𪟊 in ⿱一⿳丆且分).
  /** @param {any} part @returns {any[]} */
  const rowsOf = part => {
    if (!isStack(part)) return [part]
    if (part.length === 3 && pair(part, 1)) return [part]
    const rows = part.slice(1).flatMap(rowsOf)
    return named(part) && rows.some((/** @type {any} */ row, /** @type {number} */ i) => pair(rows, i) || isStack(row)) ? [part] : rows
  }
  const rows = children.flatMap(rowsOf)
  if (rows.length === 2 || !rows.some((/** @type {any} */ row, /** @type {number} */ i) => pair(rows, i))) return out
  const joined = []
  for (let i = 0; i < rows.length; i++) joined.push(pair(rows, i) ? ['⿱', rows[i], rows[++i]] : rows[i])
  return stack(joined)
}
/** @param {any} node */
const isStack = node => Array.isArray(node) && (node[0] === '⿱' || node[0] === '⿳') && !(/** @type {any} */ (node).note)
/** @param {any[]} rows @returns {any} */
const stack = rows => rows.length === 1 ? rows[0] : rows.length === 2 ? ['⿱', ...rows] : rows.length === 3 ? ['⿳', ...rows] : ['⿱', rows[0], stack(rows.slice(1))]
