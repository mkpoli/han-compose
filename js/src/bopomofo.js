// @ts-nocheck
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasBopomofo = text => /[\u3105-\u312F\u31A0-\u31BF]/u.test(text)
const loadOutlines = () => pageLoader('sources/bopomofo/outlines.json.gz')
/** The faces whose own font has no letters: each has a set of its own, weighed against its strokes. */
const BORROWING = ['fangsong', 'woodblock']
/** The letters over an export: a face draws its own, and these fill what it lacks. */
export const bopomofoSource = ({ load = loadOutlines, fallback = null, style = 'sans' } = {}) =>
  bundledSource({
    load: BORROWING.includes(style)
      ? async () => { const data = await load(); return { records: { ...data.records, ...data[style] }, metrics: data.metrics?.[style] } } : load,
    matches: hasBopomofo, fallback, ...(BORROWING.includes(style) ? { nativeFirst: true } : { under: true }),
  })
