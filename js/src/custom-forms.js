// @ts-nocheck
// Components no code point names, cut from the characters that write them (ids-input's
// scripts/build_custom_cuts.py): a form for each, and a library of every host cut by place, which the
// composer reads as it reads an encoded component's hosts. Loaded once a sequence names one.
import { addCutForms, resetCutForms } from './component-forms.js'
import constants from './constants.json' with { type: 'json' }
import { customAt, emojiChain, ENCODED_CUSTOM_COMPONENTS, isCustom, isNode, parseDescription, strokeChain, writeDescription } from './tree.js'
import kanaNames from './kana-component-names.json' with { type: 'json' }
import { pageLoader } from './unicode.js'
import { resolveYaoForm } from './yao-forms.js'
import { resolveSilkBottomForm } from './silk-forms.js'
import { resolveShiTopForm } from './shi-forms.js'

export const CUSTOM_FORMS = 'custom-forms.json.gz'
const VARIANT_ENTITY = /^&VR-/
/** Whether a sequence names a component the file may hold: an `&X-NNNNN;` custom component, a CHISE
 *  entity (&CDP-8958;), or a zi.tools stroke chain (#(丿𠃊)) the grammar gives no character. @param {string} text */
export function hasCustomComponent(text) {
  if (spellKanaComponents(text) !== text) return true
  const chars = [...text]
  for (let at = 0; at < chars.length; at++) {
    const found = customAt(chars, at)
    if (found && found.kind !== 'numbered' && !ENCODED_CUSTOM_COMPONENTS.has(found.text) && !VARIANT_ENTITY.test(found.text) && !resolveYaoForm(found.text) && !resolveSilkBottomForm(found.text) && !resolveShiTopForm(found.text) && !(found.kind === 'chain' && (strokeChain(chars, at) || emojiChain(chars, at)))) return true
  }
  return false
}

const HAN = /\p{Script=Han}/u
const KANA_NAMED = new RegExp(`[${Object.keys(kanaNames).join('')}]`, 'u')
/** Where a part stands in its node: L R of ⿰, T B of ⿱, ⿺1 for what ⿺ holds. */
const placeOf = (op, at) => constants.SLOTS[op]?.[at] ?? `${op}${at}`
/** A description with each kana zi.tools names a Han component by (リ of ⿰リ帚 for 帰) spelled as that
 *  component, where the component's hosts write it and a Han part stands beside it. A kana beside
 *  no Han part keeps its form (⿱コト is the kana ligature, in ⿰⿱コト帚 too), and so does a kana
 *  where the component is never written or the face has no cut for it. A missing `fontStyle` asks
 *  whether any face can spell it.
 *  @param {string} text @param {string | null} [fontStyle] */
export function spellKanaComponents(text, fontStyle = null) {
  if (!HAN.test(text) || !KANA_NAMED.test(text)) return text
  let tree
  try { tree = parseDescription(text) } catch { return text }
  if (!isNode(tree)) return text
  let changed = false
  const spell = node => ({ ...node, parts: node.parts.map((part, at) => {
    if (isNode(part)) return spell(part)
    const named = typeof part === 'string' ? kanaNames[part] : null
    if (!named?.places.includes(placeOf(node.op, at))) return part
    if (fontStyle !== null && !named.styles.includes(fontStyle)) return part
    if (!node.parts.some((other, i) => i !== at && HAN.test(writeDescription(other)))) return part
    changed = true
    return named.key
  }) })
  const spelled = spell(tree)
  return changed ? writeDescription(spelled) : text
}

let loaded = null
let generation = 0
/** Clear the cached custom-forms read and any cut forms it registered. */
export function resetCustomForms() {
  generation++
  loaded = null
  resetCutForms()
}
/** The file, read once: its forms joined to the component forms. A file that cannot be read, or reads
 *  empty, is asked for again by the next drawing. @param {() => Promise<any>} load */
async function read(load) {
  const gen = generation
  const pending = loaded ??= load().then(data => {
    if (!data?.forms) throw new Error(`${CUSTOM_FORMS}: no forms`)
    if (gen === generation) addCutForms(data)
    return data
  })
  return pending.catch(() => { if (gen === generation && loaded === pending) loaded = null; return null })
}

/** An export host entry as the composer takes it (`loader.js`): the cut's fields beside the entry's. */
const cutEntry = h => h.c === null ? { ...h } : { ...h, ...h.c, c: true }

/**
 * A source over `fallback` that answers the hosts of the components the file holds, in `style`, and
 * names their places in the manifest's host list; everything else is the fallback's. A description
 * that needs none of them still draws when the file cannot be read.
 * @param {{ fallback?: any, load?: () => Promise<any>, style?: string }} options
 */
export function customFormsSource({ fallback = null, load = () => pageLoader(CUSTOM_FORMS), style = 'sans' } = {}) {
  let hosts = {}, aliases = {}, ready = null, sourceGen = -1
  const lists = new Map()
  const hostKey = key => hosts[key] ? key : (aliases[key] && hosts[aliases[key]] ? aliases[key] : null)
  /** Read the file and the fallback, then name the library's places in the manifest. Kept once the
   *  file has been read; asked again by the next drawing when it could not be. */
  async function prepare(gen) {
    const [data] = await Promise.all([read(load), fallback?.ready()])
    if (gen !== generation) return
    hosts = data?.hosts?.[style] ?? {}
    aliases = Object.fromEntries(Object.entries(data?.aliases ?? {}).filter(([alias]) => isCustom(alias)))
    const manifest = fallback?.manifest ?? { constants, spelled: [] }
    const listed = manifest.files?.hosts?.places
    const aliasPlaces = Object.entries(aliases)
      .filter(([, target]) => Boolean(hosts[target]))
      .flatMap(([alias, target]) => Object.keys(hosts[target]).map(place => `${place}\t${alias}`))
    // An export that names its host places lists only those; the library's are added to them.
    source.manifest = listed ? { ...manifest, files: { ...manifest.files, hosts: { ...manifest.files.hosts,
      places: [...listed, ...Object.entries(hosts).flatMap(([key, byPlace]) => Object.keys(byPlace).map(place => `${place}\t${key}`)), ...aliasPlaces] } } }
      : manifest
    if (!data && sourceGen === gen) ready = null
  }
  const source = {
    manifest: null,
    // The layout is loaded with a drawing's first files, after the source is ready.
    get layout() { return fallback?.layout ?? null },
    ready: () => {
      if (sourceGen !== generation) { ready = null; lists.clear(); sourceGen = generation }
      const gen = sourceGen
      return ready ??= prepare(gen).catch(error => { if (sourceGen === gen) ready = null; throw error })
    },
    modelFiles: options => fallback?.modelFiles(options) ?? [],
    load: names => fallback ? fallback.load(names) : Promise.resolve(),
    filesOf: (keys, exclude = []) => fallback ? fallback.filesOf(keys.filter(key => !hostKey(key)), exclude) : new Set(),
    store() {
      const remote = fallback?.store()
      return {
        manifest: source.manifest, missing: remote?.missing ?? new Set(),
        get layout() { return remote?.layout ?? null },
        rec: (key, needGlyph = true) => remote?.rec(key, needGlyph) ?? null,
        hosts: (key, place) => {
          const canonical = hostKey(key)
          if (!canonical) return remote?.hosts(key, place) ?? []
          const id = `${place}\t${canonical}`
          if (!lists.has(id)) lists.set(id, (hosts[canonical][place] ?? []).map(cutEntry).sort((a, b) => a.r - b.r))
          return lists.get(id)
        },
        places: key => { const canonical = hostKey(key); return canonical ? Object.keys(hosts[canonical]) : remote?.places(key) ?? [] },
        kin: () => remote?.kin?.() ?? null,
        siblings: () => remote?.siblings?.() ?? null,
      }
    },
  }
  return source
}
