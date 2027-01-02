// @ts-nocheck
// The source a sequence draws from: bundled outlines for the parts that have them, the host's export
// for the rest, and the overlay sources for the scripts and palette parts the export leaves out.
// The page's worker and the card renderer behind a share link both choose a source here, so a
// drawing on a shared card is the drawing the editor shows.
import { bundledSource } from './bundled.js'
import { fromUrl, unpack } from './loader.js'
import { onlyBundled } from './local.js'
import { fetchBundled, hasUnicodeGlyph, unicodeSource } from './unicode.js'
import { hasTangut, tangutSource } from './tangut.js'
import { hasBopomofo, bopomofoSource } from './bopomofo.js'
import { hasSmallSeal, hasSmallSealTemplate, smallSealSource, smallSealTemplatesSource } from './small-seal.js'
import { hasNewKorean, newKoreanSource } from './new-korean.js'
import { hasShuishu, shuishuSource } from './shuishu.js'
import { hasJurchen, jurchenSource } from './jurchen.js'
import { hasRegularLatin, regularLatinSource } from './regular-latin.js'
import { hasWoodblockKatakana, woodblockKatakanaSource } from './woodblock-katakana.js'
import { hasPaletteGlyph, paletteSource } from './palette.js'
import { CUSTOM_FORMS, customFormsSource, hasCustomComponent } from './custom-forms.js'
import { HOST_OUTLINES, hasEntity, hostSource } from './host.js'
import { hasPlainVariants, hasVariationSelector, plainVariantSource } from './plain-variants.js'
import { emojiSlots } from './emoji.js'
import { emojiChain, isEmpty, isNode, parseDescription as parse, splitDescription, tonesOf } from './tree.js'

/**
 * What in a sequence calls for bundled outlines instead of the export: a tree of empty slots draws
 * from the layout alone, a loose mark from the bundled Unicode outlines, and each script or palette
 * character from its own overlay.
 * @param {string} sequence
 */
/** Whether a tree holds nothing but empty slots. @param {import('./tree.js').Part} tree */
const onlySlots = tree => {
  const walk = node => isEmpty(node) || isNode(node) && node.parts.every(walk)
  return tree !== null && walk(tree)
}
/** Whether a parsed tree holds a literal Latin leaf (ignoring entity/chain syntax). @param {import('./tree.js').Part} tree @param {string} sequence */
const hasLatinLeaf = (tree, sequence) => {
  if (tree === null) return [...sequence].length === 1 && hasRegularLatin(sequence)
  const walk = node => isNode(node) ? node.parts.some(walk) : typeof node === 'string' && [...node].length === 1 && hasRegularLatin(node)
  return walk(tree)
}
/** Whether `text` holds an Emoji wrapped in `#(...)`. @param {string} text */
const hasEmojiChain = text => {
  if (!text.includes('#(')) return false
  const chars = [...text]
  for (let at = 0; at < chars.length; at++) if (emojiChain(chars, at)) return true
  return false
}
export function traitsOf(sequence) {
  const raw = sequence ?? ''
  const prepared = emojiSlots(raw, { keep: hasUnicodeGlyph })
  const work = prepared.emoji.length || hasEmojiChain(raw) ? prepared.sequence : raw
  let tree = null
  try { tree = parse(work) } catch { /* not a description: no traits */ }
  const empty = onlySlots(tree)
  return {
    empty,
    loose: splitDescription(work).marks !== '' || (tree !== null && tonesOf(tree) !== ''),
    tangut: hasTangut(work),
    bopomofo: hasBopomofo(work),
    seal: hasSmallSeal(work),
    sealTemplates: hasSmallSealTemplate(work),
    newKorean: hasNewKorean(work),
    shuishu: hasShuishu(work),
    jurchen: hasJurchen(work),
    regularLatin: hasLatinLeaf(tree, work),
    woodblockKatakana: hasWoodblockKatakana(work),
    palette: [...work].some(hasPaletteGlyph),
    custom: hasCustomComponent(work),
    entity: hasEntity(work),
    variation: hasVariationSelector(work),
  }
}

/** Per-face style overlays that harmonize non-Han leaves with a face's brushwork. */
const STYLE_OVERLAYS = [
  { id: 'regular-latin', faces: ['regular'], trait: 'regularLatin', kind: 'font', source: regularLatinSource, path: 'sources/regular-latin/outlines.json.gz' },
  { id: 'woodblock-katakana', faces: ['woodblock'], trait: 'woodblockKatakana', kind: 'font', source: woodblockKatakanaSource, path: 'sources/woodblock-katakana/outlines.json.gz' },
]

/** Rendition modes available for `sequence` in `fontStyle`: `['matched', 'native']` when the face
 *  has a paired style overlay for at least one leaf, or `[]` when there is nothing to toggle.
 *  @param {string} sequence @param {string} [fontStyle]
 *  @returns {('matched' | 'native')[]} */
export function styleRenditions(sequence, fontStyle = 'sans') {
  const traits = traitsOf(sequence)
  return STYLE_OVERLAYS.some(entry => entry.faces.includes(fontStyle) && traits[entry.trait]) ? ['matched', 'native'] : []
}

/** A cache key for the traits a source depends on. @param {ReturnType<typeof traitsOf>} traits @param {string} [fontStyle] @param {'matched' | 'native'} [rendition] */
export const traitKey = (traits, fontStyle, rendition = 'matched') => {
  const base = Object.entries(traits)
    .filter(([name]) => {
      const overlay = STYLE_OVERLAYS.find(entry => entry.trait === name)
      return !overlay || !fontStyle || overlay.faces.includes(fontStyle)
    })
    .map(([name, on]) => `${name}:${on ? 1 : 0}`).join(',')
  return rendition === 'matched' ? base : `${base},rendition:${rendition}`
}

/**
 * The source `sequence` draws from over the export at `base`. `loaders` gives the URL each bundled
 * file is served at, by its path under the package's `data/` (`sources/tangut/outlines.json.gz`),
 * for a page that serves them elsewhere; left out, the page fetches them beside the package.
 * `bundled` draws without the export, as a page does when the export could not be read; `remote`
 * keeps the export even for a sequence bundled outlines would cover, as warming does. `fetch`
 * replaces how the export is read, and `read` how a bundled file is: a page that reads its own assets
 * (a Worker over its deployment's files) answers by path, wherever `loaders` puts them. `exported`
 * is the export's own source (`exportSource`) where the caller keeps one for every sequence it draws
 * from `base`, so the export's files are read once however the sequences differ; how that source
 * reads the export was said when it was built, and `fetch` and `read` here reach the bundled files alone.
 * @param {string} sequence
 * @param {{ base?: string, fontStyle?: string, rendition?: 'matched' | 'native', separate?: boolean, bundled?: boolean, remote?: boolean, loaders?: Record<string, string>, traits?: ReturnType<typeof traitsOf>, exported?: ReturnType<typeof exportSource> | null, fetch?: typeof globalThis.fetch, read?: (path: string, url?: string) => Promise<Response> }} [options]
 */
export function sourceFor(sequence, { base, fontStyle = 'sans', rendition = 'matched', separate = false, bundled = false, remote = false, loaders = {}, traits = null, exported = null, fetch: get, read } = {}) {
  const raw = sequence ?? ''
  const prepared = emojiSlots(raw, { keep: hasUnicodeGlyph })
  const work = prepared.emoji.length || hasEmojiChain(raw) ? prepared.sequence : raw
  traits = traits ?? traitsOf(work)
  const nativeBopomofo = fontStyle === 'fangsong' && traits.bopomofo && (base || exported)
  const local = !remote && (bundled || traits.empty || (!nativeBopomofo && onlyBundled(work, separate, false, fontStyle, Boolean(base || exported))))
  /** The source of one script or palette, over `fallback`, reading its file by path or URL. A kind
   *  that reads one file asks for it by no name and gets `path`; the Unicode fallback asks for the
   *  shard it needs, so the name a kind passes is the file that is read. A host that lists none of
   *  the files leaves the package's own copy to answer. */
  const overlay = (/** @type {Function} */ kind, /** @type {any} */ fallback, /** @type {string} */ path, /** @type {object} */ options = {}) => {
    const load = bundledLoader(path, !local, loaders, read)
    return kind({ fallback, ...options, ...(load ? { load } : {}) })
  }
  // A bundled sequence needs no export: a failing one is not asked for at all.
  let source = local ? null : exported ?? exportSource(base, { loaders, fetch: get, read })
  // A sequence the face's font draws with its plain glyph has no record of its own in the export.
  if (source && hasPlainVariants(fontStyle) && traits.variation) source = plainVariantSource({ fallback: source, style: fontStyle })
  // Bundled alone, a leaf may be one only the Unicode outlines hold; they load only what is asked for.
  if (local && (traits.loose || bundled)) source = overlay(unicodeSource, source, UNICODE, { variation: true })
  // A variation sequence neither the export nor the face's plain glyphs answer draws from the
  // fallback font's outline of it, a Mincho: in Sans and Serif, which every other face falls back to.
  // The layer goes by the trait alone, as a source kept for one set of traits draws every such sequence.
  else if (source && traits.variation && (fontStyle === 'sans' || fontStyle === 'serif')) source = overlay(unicodeSource, source, UNICODE, { variation: 'only' })
  if (traits.tangut) source = overlay(tangutSource, source, 'sources/tangut/outlines.json.gz')
  if (traits.bopomofo) source = overlay(bopomofoSource, source, 'sources/bopomofo/outlines.json.gz', { style: fontStyle })
  if (traits.seal) source = overlay(smallSealSource, source, 'sources/small-seal/outlines.json.gz')
  if (traits.sealTemplates) source = overlay(smallSealTemplatesSource, source, 'sources/small-seal/templates.json.gz')
  if (traits.newKorean) source = overlay(newKoreanSource, source, 'sources/new-korean/outlines.json.gz')
  if (traits.shuishu) source = overlay(shuishuSource, source, 'sources/shuishu/outlines.json.gz')
  if (traits.jurchen) source = overlay(jurchenSource, source, 'sources/jurchen/outlines.json.gz')
  if (rendition !== 'native') {
    for (const entry of STYLE_OVERLAYS) {
      if (entry.faces.includes(fontStyle) && traits[entry.trait]) source = overlay(entry.source, source, entry.path)
    }
  }
  if (traits.palette) {
    // In Sans the palette reads a second file, the cuts of the numbered components. A host that
    // reads or lists it answers for it as for the first.
    const sans = bundledLoader(SANS_CUTS, !local, loaders, read)
    source = overlay(paletteSource, source, 'sources/palette/outlines.json.gz', { under: fontStyle !== 'sans', style: fontStyle, ...(sans ? { sans } : {}) })
  }
  if (traits.custom) source = overlay(customFormsSource, source, CUSTOM_FORMS, { style: fontStyle })
  // A host's own outlines answer for the entity references they hold; without the file, nothing changes.
  if (traits.entity && HOST_OUTLINES in loaders) source = overlay(hostSource, source, HOST_OUTLINES)
  return source ?? bundledSource({ load: async () => ({ records: {} }), matches: () => false })
}

/**
 * The export at `base` as a source, its own Unicode fallback reading its shards where the host says
 * they are. A caller drawing many sequences from one export keeps this and hands it to `sourceFor`; one
 * that may not keep it, as a Worker may not between requests, hands it `kept` (`createSource`).
 * @param {string | undefined} base
 * @param {{ loaders?: Record<string, string>, fetch?: typeof globalThis.fetch, read?: (path: string, url?: string) => Promise<Response>, kept?: { get(name: string): any, set(name: string, value: any): unknown } | null }} [options]
 */
export function exportSource(base, { loaders = {}, fetch: get, read, kept = null } = {}) {
  const shards = bundledLoader(UNICODE, true, loaders, read)
  return fromUrl(base, { kept, ...(get ? { fetch: get } : {}), ...(shards ? { load: shards } : {}) })
}

/** The path a Unicode overlay reads stands for each of its shards. */
const UNICODE = 'unicode/outlines/'
/** The Sans cuts of the numbered components, which the palette lays over its own outlines. */
const SANS_CUTS = 'numbered-sans-outlines.json.gz'

/** A bundled file's parsed JSON, from the bytes a response holds. @param {Response} response @param {string} name */
async function parsed(response, name) {
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  return JSON.parse(await unpack(await response.arrayBuffer()))
}

/**
 * How one kind reads its file, or null where the host lists none of its files and the package's own
 * copy answers. A kind reading one file asks by no name; the Unicode fallback asks for a shard by
 * name (`unicode/000`), which is `unicode/outlines/000.json.gz` under `data/`. A file is optional
 * over an export, which draws what it holds; alone, a failure rejects so the next drawing asks again.
 * @param {string} path @param {boolean} optional @param {Record<string, string>} loaders
 * @param {((path: string, url?: string) => any) | undefined} read
 */
function bundledLoader(path, optional, loaders, read) {
  const unicode = path === UNICODE
  const listed = unicode ? Object.keys(loaders).some(name => name.startsWith(UNICODE)) : path in loaders
  if (!read && !listed) return null
  /** @param {string} [name] */
  const fileOf = name => unicode && name ? `${UNICODE}${name.slice('unicode/'.length)}.json.gz` : path
  return async (/** @type {string} [name] */ name) => {
    const file = fileOf(name)
    try {
      const answer = read ? await read(file, loaders[file])
        : loaders[file] ? await fetchBundled(loaders[file]) : null
      if (answer === null) return {}
      return answer instanceof Response ? await parsed(answer, file) : answer
    } catch (error) {
      if (optional) return {}
      throw error
    }
  }
}
