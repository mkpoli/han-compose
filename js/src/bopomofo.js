// @ts-nocheck
import { bundledSource } from './bundled.js'
import { pageLoader } from './unicode.js'

export const hasBopomofo = text => /[\u3105-\u312F\u31A0-\u31BF]/u.test(text)
const loadOutlines = () => pageLoader('sources/bopomofo/outlines.json.gz')
/** A primary export wins. Otherwise use only the selected face's own letter set. */
export const bopomofoSource = ({ load = loadOutlines, fallback = null, style = 'sans' } = {}) =>
  bundledSource({
    load: async () => {
      const data = await load()
      return { records: data[style === 'sans' ? 'records' : style] ?? {}, metrics: data.metrics?.[style] }
    },
    matches: hasBopomofo, fallback, nativeFirst: true,
  })
