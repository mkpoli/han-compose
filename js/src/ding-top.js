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
  if ((node[0] !== '⿱' && node[0] !== '⿳') || /** @type {any} */ (node).note) return out
  const rows = children.flatMap(rowsOf), at = rows.findIndex((/** @type {any} */ row, /** @type {number} */ i) => row === '丆' && TOPPED.has(rows[i + 1]))
  if (at < 0 || rows.length === 2) return out
  return stack([...rows.slice(0, at), ['⿱', '丆', rows[at + 1]], ...rows.slice(at + 2)])
}
/** The rows of a nested stack from the top down; a component already joined stays one row.
 *  @param {any} node @returns {any[]} */
const rowsOf = node => Array.isArray(node) && (node[0] === '⿱' || node[0] === '⿳') && !(/** @type {any} */ (node).note)
  && !(node.length === 3 && node[1] === '丆' && TOPPED.has(node[2])) ? node.slice(1).flatMap(rowsOf) : [node]
/** @param {any[]} rows @returns {any} */
const stack = rows => rows.length === 2 ? ['⿱', ...rows] : rows.length === 3 ? ['⿳', ...rows] : ['⿱', rows[0], stack(rows.slice(1))]
