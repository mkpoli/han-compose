// @ts-check
// Variation sequences a face's font registers with its base character's own glyph. Noto CJK JP
// draws 丑 U+E0100 as 丑 itself, and an export records only the sequences a font draws with a glyph
// of their own, so the export holds no record for it. `plain-variants.json` lists them per face,
// selector by selector (`scripts/build_plain_variants.py`). Brush faces whose fonts carry no UVS
// cmap share Serif's default-UVS table so plain IVD selectors (such as 負 U+E0100 or 丑 U+E0100)
// draw from their base character rather than failing and falling back to Sans.
import registered from './plain-variants.json' with { type: 'json' }

const BRUSH_STYLES = new Set(['fangsong', 'regular', 'woodblock', 'pen-writing', 'kaisho'])

/** @type {Map<string, Set<string>>} */
const faces = new Map()

/** Which registered table `style` reads from, or null for unsupported styles. @param {string} style */
const plainStyle = style => Object.hasOwn(registered, style) ? style : BRUSH_STYLES.has(style) ? 'serif' : null

/** The plain sequences of a face, built on first use. @param {string} style */
function plainIn(style) {
  const key = plainStyle(style)
  if (!key) return null
  let set = faces.get(key)
  if (!set) {
    const bySelector = /** @type {Record<string, Record<string, string>>} */ (registered)[key] ?? {}
    set = new Set(Object.entries(bySelector).flatMap(([selector, bases]) =>
      [...bases].map(base => base + String.fromCodePoint(parseInt(selector, 16)))))
    faces.set(key, set)
  }
  return set
}

/** Whether a face lists any plain sequences. @param {string} style */
export const hasPlainVariants = style => plainStyle(style) !== null

/** The base character `key` draws as in `style`, or null where the face registers no plain glyph
 *  for it. @param {string} key @param {string} style */
export function plainBase(key, style) {
  // Nôm Na Tống draws the two dots of 消 outward. The other five faces
  // draw them inward. TW-Kai also needs the horizontal bars in the lower half.
  if (style !== 'kaisho' && plainStyle(style) && /^消[\u{E0100}-\u{E0103}]$/u.test(key)) {
    if (style === 'regular') return null
    const outward = key === '消\u{E0101}' || key === '消\u{E0103}'
    return outward === (style === 'woodblock') ? '消' : null
  }
  const points = [...key]
  return points.length === 2 && plainIn(style)?.has(key) ? points[0] : null
}

/** Whether a sequence holds a variation selector. @param {string} sequence */
export const hasVariationSelector = sequence => /[︀-️]|\uDB40[\uDD00-\uDDEF]/.test(sequence)

/**
 * `fallback` with each plain sequence of `style` that it holds no record for answered by its base
 * character's record. A sequence with a record of its own keeps it.
 * @param {{ fallback: any, style: string }} options
 */
export function plainVariantSource({ fallback, style }) {
  /** @param {string} key */
  const plain = key => key === '消\u{E0103}' && (style === 'sans' || style === 'serif')
    ? '消\u{E0101}' : plainBase(key, style)
  return {
    get manifest() { return fallback.manifest },
    get layout() { return fallback.layout },
    ready: () => fallback.ready(),
    modelFiles: (/** @type {any} */ options) => fallback.modelFiles(options),
    load: (/** @type {string[]} */ names) => fallback.load(names),
    filesOf: (/** @type {string[]} */ keys, /** @type {string[]} */ exclude = []) => fallback.filesOf([...keys, ...keys.map(plain).filter(base => base !== null)], exclude),
    store() {
      const remote = fallback.store()
      /** @param {string} key @param {boolean} [needGlyph] */
      const keyOf = (key, needGlyph = true) => {
        const base = plain(key)
        return base !== null && remote.rec(key, needGlyph) == null ? base : key
      }
      return {
        manifest: remote.manifest, missing: remote.missing,
        get layout() { return remote.layout },
        identity: (/** @type {string} */ key) => remote.identity?.(keyOf(key, false)),
        rec: (/** @type {string} */ key, /** @type {boolean} */ needGlyph = true) => remote.rec(keyOf(key, needGlyph), needGlyph),
        hosts: (/** @type {string} */ key, /** @type {any} */ place) => remote.hosts(keyOf(key), place),
        places: (/** @type {string} */ key) => remote.places(keyOf(key)),
        kin: () => remote.kin?.() ?? null,
        siblings: () => remote.siblings?.() ?? null,
      }
    },
  }
}
