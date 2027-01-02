// @ts-nocheck: a port of han-compose's Python, kept line for line; its types are the arrays it reads.
import { commoner } from './common-character.js'
import { resolveYaoForm } from './yao-forms.js'
import { resolveSilkBottomForm } from './silk-forms.js'
import { resolveShiTopForm } from './shi-forms.js'
import { resolveGaoForm } from './gao-forms.js'
import { collectYaoHosts } from './yao-surgical.js'
// The composer in the browser: han-compose's export (manifest, layout and the drawing data of each
// key) loaded as a sequence needs it, and the sequence drawn from it as an SVG path. A file is
// fetched once a page; a gzipped one (the export writes them so) is unpacked with DecompressionStream.
import { u26201Choice } from './u26201-forms.js'
import { rateRenderChoice } from './rate-forms.js'
import { APPROXIMATE, Composer, EMPTY, LookupError, designedSources, hasGA, hasKanaStack, keyOf, leafCutChar, stripGA, wheatFaceHosts, mapOperands, parseTree, variantBase } from './compose.js'
import { rccDonors } from './rcc-forms.js'
import { IVD_FORMS } from './constructs.js'
import { yuanReference } from './yuan-pyramid.js'
import { gongReference, qiReference } from './qi-family.js'
import { splitDescription } from './tree.js'
import { spellKanaComponents } from './custom-forms.js'
import { hangulOfIds } from './hangul-ids.js'
import { composeJamo } from './hangul.js'
import { withoutMarks } from './tree.js'
import { ASCENT } from './geometry.js'
import { drawnBox, raster, svgPath } from './geometry.js'
import { readLayout } from './layout.js'
import { isComponentForm, isAtomicForm, isGroupedForm } from './component-forms.js'
import { hasAlphabeticBlock } from './alphabetic-row.js'
import { hexOf } from './sha256.js'
import { pyramidOnBase, pyramidRows } from './pyramid-rows.js'
import { birdChainChar } from './bird-chain.js'
import { isChain, parseChain } from './stroke-chain.js'
import { hasUnicodeGlyph, unicodeSource } from './unicode.js'
import { emojiChain } from './tree.js'
import { puaCodePoint } from './pua.js'
import { emojiSlots, withEmoji } from './emoji.js'
import { standing } from './turned-parts.js'
import { download } from './retry.js'

export { LookupError } from './compose.js'

// A syllable written as jamo draws its precomposed glyph: 라 typed as 라 is still 라.
/** @param {any} part @returns {any} */
function normaliseJamo(part) {
  if (typeof part === 'string') {
    // A tone mark belongs to the syllable before it, so the run under it is what gets rewritten.
    const base = /** @type {string} */ (withoutMarks(part))
    const marks = base === part ? '' : part.slice(base.length)
    const written = composeJamo(base)
    return written && [...written].length === 1 ? written + marks : part
  }
  // The composer's own tree holds each node as its operator followed by its operands.
  return Array.isArray(part) ? mapOperands(part, normaliseJamo) : part
}

/** `text` with every jamo-run leaf written as the syllable it composes. @param {string} text @param {(ch: string) => number} arity @returns {string} */
function normaliseHangul(text, arity) {
  const written = normaliseJamo(parseTree(text, arity))
  return typeof written === 'string' ? written : keyOf(written)
}

export async function unpack(buffer) {
  const head = new Uint8Array(buffer, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return new TextDecoder().decode(buffer)
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  return await new Response(stream).text()
}

// Where the export keeps each key's data: the one place that knows file names. han-compose's format 7
// packs the records in `g/<hh>/<hhhh>.json` and the host lists in `p/<hhh>.json`, the digits the first
// of the SHA-256 of the key's UTF-8 (of place TAB operand for a host list); each file is an object
// from the key (place TAB operand) to the record or list, gzip bytes under a .json name, served as
// application/octet-stream and unpacked here. A record shard holds a few records, so a drawing reads
// little beyond the records it uses. A record lists the places it has host lists in (`P`, absent when
// it has none). A host list holds every entry of the composer's index with the fields it ranks by. An
// entry's cut `c` is null where the composer could not cut it; else its piece as the indices `k` of
// the host glyph's contours it keeps (or its own outlines `p`), its box `b`, the node's frame `fr`,
// `wh` for the whole character, the gap `g` and `kv` for a KanjiVG cut, read here onto the entry. A
// cut marked `pc` was made only under a parity row's exclusion.
//
// The kin table (`kin.json`) loads when a drawing first takes an enclosing part from its kin's
// hosts: the kins of each lower part by place, their hosts' cuts along KanjiVG and the upper parts
// cut from characters holding the enclosing part on the left, each piece as contour indices into its
// host's glyph. An export written before it has none.
//
// Two files load when a description first needs them. The identity table (`identity.json`) holds
// every character's sequence and the character each sequence describes, as the records do (`s`,
// `e`): a description holding an operator reads it, and with it read, finding what the description
// names reads no record. The learned layout sets parts beside each other: a description holding an
// operator of two operands or more reads it too.
const FORMAT = 7
const cutEntry = h => h.c === null ? { ...h } : { ...h, ...h.c, c: true }
const hostsKey = (key, place) => `${place}\t${key}`
const recordFile = key => { const h = hexOf(key); return `g/${h.slice(0, 2)}/${h.slice(0, 4)}.json` }
const hostsFile = (key, place) => `p/${hexOf(hostsKey(key, place)).slice(0, 3)}.json`
/** What a shard holds under `key`, or null. A shard is an object keyed by what a description
 *  writes, so only its own entries count: `constructor` names no record. */
const held = (shard, key) => shard && Object.hasOwn(shard, key) ? shard[key] : null

/** What the table answers for a key whose record holds no sequence and describes no character. */
const NEITHER = Object.freeze({})
/** How many answers the identity table remembers. */
const SPELLINGS = 65536
/** The identity table as a lookup: a key's `{ e, s }` as its record holds them, `NEITHER` for a
 *  record with neither, and null for a key that has no record, which is what reading the record
 *  itself would answer. `characters` and `sequences` are lists in step, joined by newlines; a
 *  sequence that several characters share describes the most common one (`commoner`), except where
 *  `e` names another, or none (null); `plain` lists the keys that have a record with neither. */
function readIdentity({ characters, sequences, e, plain, undrawn }) {
  const sequenceOf = new Map(), described = new Map()
  const skip = new Set(undrawn ? undrawn.split('\n') : [])
  if (characters) {
    const written = sequences.split('\n')
    characters.split('\n').forEach((character, i) => {
      sequenceOf.set(character, written[i])
      if (skip.has(character)) return
      const other = described.get(written[i])
      if (other === undefined || commoner(character, other)) described.set(written[i], character)
    })
  }
  for (const [sequence, character] of Object.entries(e)) {
    if (character === null) described.delete(sequence)
    else described.set(sequence, character)
  }
  const recorded = new Set(plain ? plain.split('\n') : [])
  const known = new Map()
  return key => {
    if (!known.has(key)) {
      // Finding what a description names asks for many spellings; a host that keeps the table for
      // long (`kept`) would hold them all.
      if (known.size >= SPELLINGS) known.clear()
      const e = described.get(key), s = sequenceOf.get(key)
      known.set(key, e === undefined && s === undefined ? (recorded.has(key) ? NEITHER : null)
        : { ...(e === undefined ? {} : { e }), ...(s === undefined ? {} : { s }) })
    }
    return known.get(key)
  }
}

/**
 * A source of the export's files. `read(name)` answers a file's bytes (an ArrayBuffer) by its name
 * in the export (`manifest.json`, `layout.json`, `g/07/07a3.json`), or null where there is no such
 * file; `fromUrl` builds one over HTTP.
 *
 * `kept` holds the export's files as they were parsed, by name, for a host that builds a source per
 * request: a file found there is neither read nor parsed again. It is given finished values alone,
 * never a pending read, so sources of different requests may share it, and it may forget any of them.
 * It belongs to one export. A shard the export lacks is not kept.
 * @param {(name: string) => Promise<ArrayBuffer | null>} read
 * @param {{ concurrency?: number, kept?: { get(name: string): any, set(name: string, value: any): unknown } | null }} [options]
 */
export function createSource(read, { concurrency = 32, kept = null } = {}) {
  let ready = null
  // At most `concurrency` files are asked for at once; the rest wait their turn.
  let active = 0
  const waiting = []
  const limited = name => new Promise((resolve, reject) => {
    const run = () => {
      active++
      read(name).then(resolve, reject).finally(() => { active--; waiting.shift()?.() })
    }
    if (active < concurrency) run()
    else waiting.push(run)
  })
  // Host lists are read into the composer's order once a page, so their pieces are decoded once.
  const files = new Map(), loading = new Map(), lists = new Map()
  let layout = null, identity = null, operators = null
  const model = () => source.manifest.files
  const isModel = name => name === model().layout.path || name === model().identity.path
  const parsed = async (name, bytes) => {
    if (!isModel(name)) return bytes ? JSON.parse(await unpack(bytes)) : {}
    if (!bytes) throw new Error(`${name}: missing`)
    const value = JSON.parse(await unpack(bytes))
    // The layout and the table are kept as they are read, not their text beside them.
    return name === model().layout.path ? readLayout(value) : readIdentity(value)
  }
  const settle = (name, value) => {
    if (name === model().layout.path) layout = value
    else if (name === model().identity.path) identity = value
    files.set(name, isModel(name) ? true : value)
  }
  const fetched = async name => {
    const bytes = await limited(name), value = await parsed(name, bytes)
    if (bytes) kept?.set(name, value)
    settle(name, value)
  }
  const source = {
    manifest: null,
    /** The learned layout: null until a drawing has loaded it (`modelFiles`). */
    get layout() { return layout },
    ready() {
      ready ??= (async () => {
        source.manifest = kept?.get('manifest.json') ?? JSON.parse(await unpack(await read('manifest.json')))
        if (source.manifest.format !== FORMAT) throw new Error(`The composer export's format ${source.manifest.format} is not read here.`)
        const { BINARY, TERNARY, UNARY } = source.manifest.constants
        operators = new Set([...BINARY, ...TERNARY, ...UNARY])
        kept?.set('manifest.json', source.manifest)
      })().catch(error => { ready = null; throw error })
      return ready
    },
    /** The files a description holding an operator reads beside its records: the identity table,
     *  and the learned layout unless `layout` is false, as for a description that sets no parts
     *  beside each other. They load like any file, by name. */
    modelFiles: ({ layout: learned = true } = {}) => [model().identity.path, ...(learned ? [model().layout.path] : [])],
    /** Loads files by name, each once; a shard the export lacks reads as empty. */
    load(names) {
      return Promise.all([...names].map(name => {
        if (files.has(name)) return null
        const known = loading.has(name) ? undefined : kept?.get(name)
        if (known !== undefined) return settle(name, known)
        if (!loading.has(name)) loading.set(name, fetched(name)
          // A drawing that needs the layout or the table cannot be made without it, whether the file
          // could not be fetched or could not be read: the page then draws what it holds itself.
          // A failed shard keeps `unavailable` unset so the export itself is not marked down, while
          // still signalling that the worker may fall back to bundled outlines when they cover it.
          .catch(error => {
            const flag = isModel(name) ? { unavailable: true } : { shardFailed: true }
            throw error && typeof error === 'object' && Object.isExtensible(error)
              ? Object.assign(error, flag)
              : Object.assign(new Error(String(error?.message ?? error), { cause: error }), flag)
          })
          .finally(() => loading.delete(name)))
        return loading.get(name)
      }))
    },
    /** The files holding the records of `keys`, to load before drawing. */
    filesOf: keys => new Set([...keys].map(recordFile)),
    /** The data a composer reads, noting each file it asked for that is not loaded. */
    store() {
      const missing = new Set()
      const file = name => { const found = files.get(name); if (!found) missing.add(name); return found ?? null }
      return {
        manifest: source.manifest, missing,
        // The learned layout, asked for when a node is first laid out by it.
        get layout() { if (!layout) missing.add(model().layout.path); return layout },
        rec: key => held(file(recordFile(key)), key),
        // Whether a key's record shard is still to load, as against a key with no record.
        pending: key => missing.has(recordFile(key)),
        // A host list in the order of the composer's index (`r`).
        hosts: (key, place) => {
          const f = file(hostsFile(key, place)), id = hostsKey(key, place)
          if (!f) return []
          if (!lists.has(id)) lists.set(id, (held(f, id) ?? []).map(cutEntry).sort((a, b) => a.r - b.r))
          return lists.get(id)
        },
        places: key => held(file(recordFile(key)), key)?.P ?? [],
        // The kin table, read when an enclosing part no host draws asks for it; null for an export
        // without one, which draws that part as before.
        kin: () => model().kin ? file(model().kin.path) : null,
        // The sibling hosts' cuts, read when a description holds a leaf of a sibling group; null for
        // an export without them, whose host lists answer instead.
        siblings: () => model().siblings ? file(model().siblings.path) : null,
        // A key's sequence and the character it describes (`{ e, s }`, either or neither), or null
        // for a key with no record, from the identity table. Until the table is read a single
        // character's record answers (undefined here), so a lone character is drawn without it; a
        // sequence asks for the table, since finding what it names tries many spellings, each a
        // record of its own.
        identity: key => {
          if (identity) return identity(key)
          const first = key.codePointAt(0)
          if (first === undefined || !operators.has(String.fromCodePoint(first))) return undefined
          missing.add(model().identity.path)
          return null
        },
      }
    },
  }
  return source
}

/** A source over HTTP: `base` is the folder holding the export, `suffix` what each name carries there
 *  (`.gz`). `load` reads a Unicode shard of the package for a character the export lacks, where a
 *  host serves those files itself; without it the package's own copy is read. `kept` is `createSource`'s. */
export function fromUrl(base, { suffix = '', fetch: get = download, load, kept = null } = {}) {
  const root = base.endsWith('/') ? base : `${base}/`
  return unicodeSource({ ...(load ? { load } : {}), fallback: createSource(async name => {
    const response = await get(`${root}${name}${suffix}`)
    // Only a shard (`g/`, `p/`) may be missing, as the export writes none where no key falls; a
    // missing manifest or layout fails with its status like any other error.
    if (response.status === 404 && /^[gp]\//.test(name)) return null
    if (!response.ok) throw new Error(`${name}: ${response.status}`)
    return await response.arrayBuffer()
  }, { kept }) })
}

// A drawing asks for files as it needs them: each round loads those the pass before found missing.
// Rare parts keep finding new hosts, so a deeply nested description can need many rounds; the cap
// bounds how many rounds a drawing may take.
const ROUNDS = 64
/** The largest description drawn. Every sequence BabelStone lists fits: the deepest nest six levels
 *  (𰻞, 𦧄) and the largest holds 21 operators (𦧄). */
export const LIMITS = { nodes: 24, depth: 8 }
/** The most layers a pyramid preview draws. Each layer adds a cell, so 64 layers is 2,080 cells. */
export const PYRAMID_LAYERS = 64

/** How many operators a tree has, and how deep they nest: a parsed tree (['⿰', …]) or the editor's
 *  (`{ op, parts }`). */
export function size(tree) {
  const kids = Array.isArray(tree) ? tree.slice(1) : tree && typeof tree === 'object' ? tree.parts : null
  if (!kids) return { nodes: 0, depth: 0 }
  const sizes = kids.map(size)
  return { nodes: 1 + sizes.reduce((s, k) => s + k.nodes, 0), depth: 1 + Math.max(0, ...sizes.map(k => k.depth)) }
}
/** Whether a tree is larger than a preview draws (`LIMITS`), unless it is a pyramid within
 *  `PYRAMID_LAYERS`. A pyramid of two layers counts too: its cells are laid out apart, never merged
 *  into the overlapping parts the limits guard against. */
/** Whether a subtree is within the structural limits a preview draws. */
const within = node => {
  const { nodes, depth } = size(node)
  return nodes <= LIMITS.nodes && depth <= LIMITS.depth
}
export const tooLarge = tree => {
  const pyramid = pyramidRows(tree, { minLayers: 2 })
  if (pyramid) return pyramid.layers > PYRAMID_LAYERS || !within(pyramid.cell)
  const onBase = pyramidOnBase(tree)
  if (onBase) return onBase.layers > PYRAMID_LAYERS || !within(onBase.cell) || !within(onBase.base)
  const { nodes, depth } = size(tree)
  return nodes > LIMITS.nodes || depth > LIMITS.depth
}

/** Every key the tree names, nodes and leaves, as the first files to load; none holding an empty slot.
 *  A pyramid asks for its repeated cell once, and that cell's own parts, instead of once per cell. */
function keysOf(tree, out = [], separate = false, fontStyle = 'sans', root = true) {
  if (root) {
    const pyramid = pyramidRows(tree)
    if (pyramid) {
      const cell = keyOf(pyramid.cell)
      if (!cell.includes(EMPTY)) out.push(cell)
      if (Object.hasOwn(IVD_FORMS, cell)) out.push(IVD_FORMS[cell].sequence)
      if (Array.isArray(pyramid.cell)) pyramid.cell.slice(1).forEach(n => keysOf(n, out, separate, fontStyle, false))
      return out
    }
  }
  if (root) {
    for (const host of collectYaoHosts(keyOf(tree))) out.push(host)
  }
  if (keyOf(tree) !== '幺󠄀' && resolveYaoForm(keyOf(tree))) { out.push('幺'); return out }
  if (resolveGaoForm(keyOf(tree))) { out.push('告'); return out }
  // A description the font draws as a variation sequence is drawn from that sequence's record.
  if (Object.hasOwn(IVD_FORMS, keyOf(tree))) out.push(IVD_FORMS[keyOf(tree)].sequence)
  if (resolveSilkBottomForm(keyOf(tree)) || resolveShiTopForm(keyOf(tree))) return out
  if (isAtomicForm(keyOf(tree), fontStyle) || (keyOf(tree) !== '𦈁' && u26201Choice(keyOf(tree))) || rateRenderChoice(keyOf(tree)) || (separate ? isGroupedForm : isComponentForm)(keyOf(tree), fontStyle)) return out
  if (!keyOf(tree).includes(EMPTY)) out.push(keyOf(tree))
  if (Array.isArray(tree) && hasGA(tree)) {
    const bareKey = keyOf(stripGA(tree))
    if (!bareKey.includes(EMPTY)) out.push(bareKey)
    if (fontStyle !== 'sans') out.push('丨')
  }
  if (Array.isArray(tree) && tree.length === 3 && !tree.note && !tree.ga && typeof tree[1] === 'string') {
    const outerBase = (variantBase(tree[1]) ?? tree[1]).normalize('NFC')
    const splitOuter = (tree[0] === '⿴' && '林行弜玨辡雔衣𨺅㗊'.includes(outerBase))
      || (tree[0] === '⿸' && outerBase === '𭤨')
      || (tree[0] === '⿹' && outerBase === '頃')
    if (outerBase !== tree[1] && splitOuter) {
      const baseKey = keyOf([tree[0], outerBase, tree[2]])
      if (!baseKey.includes(EMPTY)) out.push(baseKey)
    }
  }
  const designed = leafCutChar(keyOf(tree))
  if (designed) out.push(designed)
  const bird = !separate && birdChainChar(tree)
  if (bird) out.push(bird)
  // A stroke chain is drawn from its strokes' glyphs.
  if (isChain(tree)) out.push(...(parseChain(tree)?.strokes ?? []).map(stroke => stroke.char))
  if (Array.isArray(tree)) tree.slice(1).forEach(n => keysOf(n, out, separate, fontStyle, false))
  return out
}

// A verified native drawing can realize a modifier exactly. A subtraction reports
// its own approximation when the composer cannot apply its contour index.
/** @param {any} tree @param {Set<string>} [realized] @returns {string[]} */
function modifiedOperators(tree, realized) {
  if (!Array.isArray(tree)) return []
  const current = tree.note && tree[0] !== '㇯' && !realized?.has(keyOf(tree)) ? [tree[0]] : []
  return current.concat(...tree.slice(1).map(child => modifiedOperators(child, realized)))
}

// A dedicated form consumes its internal operators, including the mirrored spelling.
function extraOperators(tree, { fontStyle, separate, nativeEnclosures }) {
  if (typeof tree === 'string') return []
  const key = keyOf(tree)
  if (isAtomicForm(key, fontStyle) || (separate ? isGroupedForm : isComponentForm)(key, fontStyle)) return []
  const op = nativeEnclosures.has(key) ? [] : [tree[0]]
  // A subtraction is approximate only where the composer says so: drawn from a character's own
  // outlines or from what is left of its description, it is not.
  return [...op, ...tree.slice(1).flatMap(child => extraOperators(child, { fontStyle, separate, nativeEnclosures }))].filter(op => APPROXIMATE.includes(op) && op !== '㇯')
}

/** Whether a tree holds an operator of two operands or more: such a description is laid out by the
 *  learned model. */
const setsParts = tree => Array.isArray(tree) && (tree.length > 2 || tree.slice(1).some(setsParts))
/** The model files a tree reads before it is drawn: none for a lone character, the identity table
 *  for a description holding an operator, and the layout too where it sets parts beside each other.
 *  A character turned or mirrored whole (⿾正) is resolved through the table and laid out by none. */
const modelOf = (source, tree) => Array.isArray(tree) ? source.modelFiles({ layout: setsParts(tree) }) : []

// Keep explicit operands in the required load, even when they share a shard
// with an optional donor. Retry unavailable cuts on the next drawing.
async function loadDrawing(source, tree, keys, donors, exclude = []) {
  const cuts = new Map()
  if (donors.includes('古')) cuts.set('古', ['designed-cuts'])
  if (donors.includes('禺')) cuts.set('禺', ['rou-overlay'])
  if (donors.includes('㇉')) {
    if (donors.includes('与')) cuts.set('与', ['yu-stroke-frame', 'yu-specimen'])
    if (donors.includes('艹')) cuts.set('艹', ['yu-specimen'])
  }
  const required = donors.filter(ch => !cuts.has(ch))
  const records = keys.length || required.length ? source.filesOf([...keys, ...required], exclude) : []
  const load = source.load([...modelOf(source, tree), ...records])
  const optional = Array.from(cuts, async ([ch, rules]) => {
    try {
      if (!exclude.includes(ch)) await source.load(source.filesOf([ch], exclude))
    } catch (error) {
      if (error?.name === 'AbortError') throw error
      return rules
    }
    return []
  })
  const [, ...disabled] = await Promise.all([load, ...optional])
  return disabled.flat()
}

/** A box in font units (y up) as the drawing's SVG box has it: [x, y, width, height], y down. */
export const svgBox = b => [b[0], ASCENT - b[3], b[2] - b[0], b[3] - b[1]]

/**
 * Where each leaf of `sequence` goes before it is drawn (`Composer.sketch`), once the manifest and the
 * layout have loaded: `[{ index, box, empty }]`, boxes as `svgBox` gives them. A drawing whose weighted strokes run
 * over the edge of the picture is brought back inside after this, so its parts may end a few units from their boxes.
 */
/** Whether `text` holds an Emoji wrapped in `#(...)`. @param {string} text */
const hasEmojiChain = text => {
  if (!text.includes('#(')) return false
  const chars = [...text]
  for (let at = 0; at < chars.length; at++) if (emojiChain(chars, at)) return true
  return false
}

export async function sketch(source, sequence, { fontStyle = 'sans', carSlots = /** @type {number[]} */ ([]) } = {}) {
  await source.ready()
  const prepared = emojiSlots(sequence, { keep: hasUnicodeGlyph })
  const work = prepared.emoji.length || hasEmojiChain(sequence) ? prepared.sequence : sequence
  // Loose marks hang off the drawing; they are not leaves of it.
  const { base: written, marks } = splitDescription(work)
  const base = spellKanaComponents(written, fontStyle)
  const arity = ch => { const c = source.manifest.constants; return c.BINARY.includes(ch) ? 2 : c.TERNARY.includes(ch) ? 3 : c.UNARY.includes(ch) ? 1 : 0 }
  const description = normaliseHangul(hangulOfIds(base) ?? base, arity)
  // A partitioned glyph lays its leaves out from its own outlines, so its record loads before the layout.
  const designed = leafCutChar(description)
  if (designed) {
    await source.load(source.filesOf([designed]))
    const store = source.store()
    new Composer(store, { fontStyle }).glyphRecord(designed)
    if (store.missing.size) await source.load(store.missing)
  }
  // A mark beside the drawing takes room from the face, so its outline is read before the layout.
  if (marks) {
    await source.load(source.filesOf([...marks]))
    const store = source.store()
    new Composer(store, { fontStyle }).faceBeside(marks)
    if (store.missing.size) await source.load(store.missing)
  }
  const tree = parseTree(description, arity, true)
  const donors = [...wheatFaceHosts(description), ...designedSources(tree, fontStyle)]
  if (carSlots.length && sequence.includes('車')) donors.push('車')
  const disableRules = await loadDrawing(source, tree, [], donors)
  // These layouts read actual ink, including contextual glyphs discovered in later shards.
  const recorded = node => Array.isArray(node) && (rccDonors(keyOf(node), fontStyle).length > 0 || node.slice(1).some(recorded))
  const measured = description.includes('⿲亻丨') || description.includes('⿸攸') || description.includes('⿵冂⿱丄') || recorded(tree) || hasAlphabeticBlock(tree) || hasKanaStack(tree) || donors.includes('禺') || donors.includes(qiReference) || donors.includes(gongReference) || donors.includes(yuanReference) || description.includes('⿺') || /⿹勹[白百首]/u.test(description) || (donors.includes('囗') && description.includes('도'))
  for (let round = 0; round < ROUNDS; round++) {
    const store = source.store()
    let leaves
    try { leaves = new Composer(store, { fontStyle, carSlots, disableRules }).sketch(description, marks) }
    catch (error) {
      if (!(error instanceof LookupError) || !measured || !store.missing.size) throw error
    }
    const files = source.modelFiles().filter(name => store.missing.has(name))
    // A cut-derived usual box reads its host list; a sketch that reached that layout needs the shard too.
    const hosts = [...store.missing].filter(name => name.startsWith('p/'))
    const missing = measured ? [...store.missing] : [...new Set([...files, ...hosts])]
    if (!missing.length || (!measured && round > 0)) {
      const mapped = leaves.map(leaf => ({ ...leaf, box: svgBox(leaf.box) }))
      return prepared.emoji.length ? withEmoji({ d: '' }, prepared.emoji, mapped).sketch ?? mapped : mapped
    }
    await source.load(missing)
  }
  throw new LookupError(`${sequence} needs more data than ${ROUNDS} rounds load.`)
}

/**
 * `sequence` drawn by the composer: `{ d, cut, slots, stroke, parts, origins, kanjivg, approximate }`,
 * `d` the SVG path of its outlines in a 1000-unit box (y down, nonzero fill), `cut` the path of what
 * ㇯ takes away (empty when nothing is), `slots` each empty slot (⬚) as `{ index, box }`, numbered in
 * reading order, in the box the layout gave it (as `svgBox` gives it), `stroke` the stroke widths
 * the drawing is weighted to, across x and y, `parts` each drawn part's origin, box, path `d` and
 * whether it is a cut, `origins` where each part came from, `kanjivg` whether a part was cut along
 * KanjiVG's groups or a hand form read from it, and `approximate` the operators it uses that the
 * composer itself does not draw. `exclude` lists characters nothing is taken from, `face` the box a
 * whole character fills without them, and `separate` draws operands as individual pieces where possible,
 * including cuts from a matching whole glyph (falling back to the whole glyph when the operands cannot be drawn).
 * `layout` is `'composed'`, `'cells'`, or `'auto'`: cells lays each leaf out in its own cell and
 * rejects loose marks, while auto uses cells for a description of eight or more leaves that names no
 * character as a whole, since the composer's host cuts then overlap its parts. A cell drawing has
 * `cells: true` and its parts' `origin` reads `cells <char>`. `plain` draws every part at its own weight.
 * `fillLetters` lets stacked Bopomofo letters fill their cell as other parts do.
 * Throws LookupError when a part can be drawn no way or the sequence is larger than `LIMITS`.
 */
export async function compose(source, sequence, { exclude = [], face = null, separate = false, fontStyle = 'sans', layout = 'auto', keepBars = false, carSlots = /** @type {number[]} */ ([]), plain = false, fillLetters = false } = {},
  captureHeavy = /** @type {((render: import('./mix-drawings.js').HeavyRenderer) => void) | undefined} */ (undefined)) {
  await source.ready()
  const prepared = emojiSlots(sequence, { keep: hasUnicodeGlyph })
  const work = prepared.emoji.length || hasEmojiChain(sequence) ? prepared.sequence : sequence
  const arity = ch => {
    const c = source.manifest.constants
    return c.BINARY.includes(ch) ? 2 : c.TERNARY.includes(ch) ? 3 : c.UNARY.includes(ch) ? 1 : 0
  }
  const { base: written, marks } = splitDescription(work)
  const base = spellKanaComponents(written, fontStyle)
  if (layout === 'cells' && marks) throw new LookupError('Cells layout does not draw loose marks.')
  // A Hangul syllable described letter by letter draws as the syllable: ⿰ㄱㅏ is 가.
  const syllable = hangulOfIds(base)
  const description = normaliseHangul(syllable ?? base, arity)
  const tree = parseTree(description, arity, true)
  const modified = modifiedOperators(tree)
  if (layout === 'cells' && modified.length) throw new LookupError('Cells layout does not draw modified operators.')
  if (tooLarge(tree)) throw new LookupError(`${sequence} is larger than a preview draws.`)
  // A mark's outline loads like a component's. The identity table and the layout load beside the
  // first records of a description that reads them.
  const keys = [...keysOf(tree, [], separate, fontStyle), ...marks, ...wheatFaceHosts(description)]
  const donors = [...designedSources(tree, fontStyle)]
  if (separate && layout !== 'cells' && description === '⿱十口') donors.push('古')
  const disableRules = await loadDrawing(source, tree, keys, donors, exclude)
  for (let round = 0; round < ROUNDS; round++) {
    const store = source.store()
    let drawn = null, failure = null, composer = null, cells = false
    try {
      composer = new Composer(store, { exclude, face, separate, fontStyle, keepBars, carSlots, disableRules, plain, fillLetters })
      cells = !marks && !modified.length
        && (layout === 'cells' || (layout === 'auto' && composer.cellsFor(tree, marks)))
      drawn = cells ? composer.cellLayout(tree) : composer.compose(description, marks)
    } catch (error) {
      // A separated drawing can fail where the whole glyph exists. Keep the glyph rather than fail
      // the preview: a view then finds one piece and leaves it alone.
      if (separate && !cells && !store.missing.size && error instanceof LookupError) {
        try { composer = new Composer(store, { exclude, face, fontStyle, keepBars, carSlots, disableRules, plain, fillLetters }); drawn = composer.compose(description, marks) } catch (again) { failure = again }
      } else failure = error
    }
    // A pass that met data not loaded yet only gathers what to load (`Composer.partial`); the drawing
    // is made once all of it is here.
    if (store.missing.size) { await source.load(store.missing); continue }
    if (failure) throw failure
    const ink = drawn.filter(p => p.empty === undefined)
    // Keep placed masters local to the mixer. The public drawing and worker messages
    // contain only the rendered paths, never the font records.
    if (captureHeavy && composer.weighted && !prepared.emoji.length) {
      const [regX, heavyX] = composer.stem0[0]
      const [regY, heavyY] = composer.stem0[1]
      const changesX = c => c.light.some((v, i) => i % 2 === 0 && v !== c.heavy[i])
      const changesY = c => c.light.some((v, i) => i % 2 === 1 && v !== c.heavy[i])
      const masters = p => standing(p)?.contours ?? p.part.contours
      const hasX = heavyX > regX && ink.some(p => !p.operandOnly && masters(p).some(changesX))
      const hasY = fontStyle !== 'serif' && heavyY > regY && ink.some(p => !p.operandOnly && masters(p).some(changesY))
      if (hasX || hasY) {
        captureHeavy(heavyRenderer(ink, composer.stem0, Boolean(composer.C?.STATIC), hasX, hasY, fontStyle))
      }
    }
    const visible = ink.filter(p => !p.operandOnly)
    const pua = ink.flatMap((p, part) => p.pua === undefined ? [] : [{
      text: p.pua,
      codePoint: puaCodePoint(p.pua) ?? '',
      box: svgBox(drawnBox(p)),
      part,
      ...(p.leaf === undefined ? {} : { leaf: p.leaf }),
      ...(p.cut ? { cut: true } : {}),
    }])
    const result = { d: svgPath(visible.filter(p => !p.cut)), cut: svgPath(visible.filter(p => p.cut)),
      slots: drawn.filter(p => p.empty !== undefined).map(p => ({ index: p.empty, box: svgBox(drawnBox(p)) })),
      missing: [...(composer.missingGlyphs ?? [])],
      ...(pua.length ? { pua } : {}),
      normalization: { capped: [...composer.resolutions.values()].some(plan => plan.capped) },
      stroke: composer.stroke ?? null,
      parts: ink.map(p => ({ ...(p.leaf === undefined ? {} : { leaf: p.leaf }), ...(p.operandOnly ? { operandOnly: true } : {}), origin: p.origin, box: svgBox(drawnBox(p)), d: svgPath([p]), cut: Boolean(p.cut), ...(p.part.strokes ? { strokes: p.part.strokes.map(([id, contours]) => [id, [...contours]]) } : {}) })), origins: ink.map(p => p.origin),
      kanjivg: Boolean(composer.handForms) || drawn.some(p => p.part.kv),
      approximate: [...new Set([...extraOperators(composer.cancelTransforms(tree), composer), ...composer.approximate, ...(composer.nativeEnclosures.size ? modifiedOperators(tree, composer.nativeEnclosures) : modified)])],
      ...(composer.subtractions.size ? { subtractions: [...composer.subtractions.values()] } : {}),
      ...(cells ? { cells: true } : {}) }
    if (!prepared.emoji.length) return result
    let leaves = null
    try { leaves = composer.sketch(description, marks).map(leaf => ({ ...leaf, box: svgBox(leaf.box) })) } catch { leaves = null }
    return withEmoji(result, prepared.emoji, leaves).drawn
  }
  throw new LookupError(`${sequence} needs more data than ${ROUNDS} rounds load.`)
}

// Prevent negative weight extrapolation from pinching or inverting thin tapered strokes
// (such as Noto Serif's narrow 丿 tail): clamp each point's inward thinning when an
// opposite-moving point at a similar coordinate would close the stroke below `minThick`.
function safeThinContour(c, wx, wy, dir) {
  const n = c.light.length >> 1
  if (n < 3) return c
  const light = c.light, heavy = c.heavy
  const out = new Float64Array(light.length)
  for (let i = 0; i < light.length; i++) out[i] = light[i]

  for (let axis = 0; axis < 2; axis++) {
    const w = axis === 0 ? wx : wy
    const other = 1 - axis
    const eff = dir * w
    if (eff >= 0) {
      for (let i = 0; i < n; i++) {
        const k = i * 2 + axis
        out[k] = light[k] + w * (heavy[k] - light[k])
      }
      continue
    }
    const neg = -eff
    const cap = new Float64Array(n)
    cap.fill(neg)
    const band = 32
    for (let i = 0; i < n; i++) {
      const ki = i * 2 + axis, oi = i * 2 + other
      const di = dir * (heavy[ki] - light[ki])
      if (Math.abs(di) < 1e-6) continue
      let allowed = neg
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        if (Math.abs(light[j * 2 + other] - light[oi]) > band) continue
        const kj = j * 2 + axis
        const dj = dir * (heavy[kj] - light[kj])
        // Only oppose pairs that expand apart at heavy and move toward each other when thinning.
        if (di * dj >= 0) continue
        const gap = light[kj] - light[ki]
        const rate = dj - di
        if (gap * rate <= 0) continue
        const dist = Math.abs(gap), speed = Math.abs(rate)
        if (dist > 140) continue
        // Preserve thin tapered tips (>= 16 units or 60% of original width) while letting stems thin cleanly.
        const keep = Math.min(dist, Math.max(dist * 0.6, 16))
        const maxNeg = Math.max(0, (dist - keep) / speed)
        if (maxNeg < allowed) allowed = maxNeg
      }
      cap[i] = allowed
    }
    // One neighbor-smoothing pass keeps Bézier handles continuous along tapered tips.
    const smooth = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n, next = (i + 1) % n
      smooth[i] = Math.min(cap[i], 0.25 * cap[prev] + 0.5 * cap[i] + 0.25 * cap[next])
    }
    for (let i = 0; i < n; i++) {
      const k = i * 2 + axis
      out[k] = light[k] - dir * smooth[i] * (heavy[k] - light[k])
    }
  }
  return { ...c, light: out, heavy: out }
}

// Scale placed masters along their heavy deltas without mutating cached placements.
// Noto Serif scales only native heavy x (retaining balanced y); Woodblock keeps its
// thin horizontals intact when thinning below 1.
function heavyRenderer(ink, stem0, isStatic, hasX, hasY, fontStyle = 'sans') {
  const [regX, heavyX] = stem0[0], [regY, heavyY] = stem0[1]
  const dx = heavyX - regX, dy = heavyY - regY
  const upright = ink.map(standing)
  // Each part at a weight, a turned one weighted as it stands upright.
  const weighing = ink.map((p, i) => (x, y) => {
    const view = upright[i]
    if (!view) return { ...p, weight: [x, y] }
    const contours = view.contours.map(c => ({ ...c, light: c.light.map((v, k) => v + (c.heavy[k] - v) * (k % 2 ? y : x)) }))
    return { ...p, part: { ...p.part, contours: view.turned(contours) }, weight: [0, 0] }
  })
  // Static exports wound the opposite way grow inward at w=+1; detect direction once.
  const dirs = isStatic
    ? ink.map((p, k) => {
        if (p.operandOnly || p.fixed) return 1
        const area = w => {
          const mask = raster([weighing[k](w, w)], 32)
          let total = 0
          for (let i = 0; i < mask.length; i++) total += mask[i]
          return total
        }
        return area(1) >= area(0) ? 1 : -1
      })
    : null
  return (drawing, factor) => {
    // Woodblock Song has hairline horizontals like Mincho: keep y intact when thinning below 1.
    const scaleY = hasY && !(factor < 1 && fontStyle === 'woodblock')
    const floor = isStatic || fontStyle === 'serif' ? -0.45 : -0.6
    const parts = ink.map((p, i) => {
      const masters = upright[i]?.contours ?? p.part.contours, [wx, wy] = upright[i]?.weight ?? p.weight
      const measured = isStatic ? masters[0]?.width : null
      const baseX = (measured ? measured[0] : regX) / dx
      const baseY = (measured ? measured[1] : regY) / dy
      const dir = dirs ? dirs[i] : 1
      const clamp = w => dir > 0 ? Math.max(floor, w) : Math.min(-floor, w)
      const nextX = hasX ? clamp(wx + dir * (factor - 1) * (baseX + dir * wx)) : wx
      const nextY = scaleY ? clamp(wy + dir * (factor - 1) * (baseY + dir * wy)) : wy
      if (factor < 1 && (dir * nextX < 0 || dir * nextY < 0)) {
        const thin = masters.map(c => safeThinContour(c, nextX, nextY, dir)), contours = upright[i]?.turned(thin) ?? thin
        return { ...drawing.parts[i], d: svgPath([{ ...p, part: { ...p.part, contours }, weight: [0, 0] }]) }
      }
      return { ...drawing.parts[i], d: svgPath([weighing[i](nextX, nextY)]) }
    })
    const path = cut => parts.filter(p => !p.operandOnly && p.cut === cut).map(p => p.d).join('')
    const stroke = drawing.stroke && [hasX ? drawing.stroke[0] * factor : drawing.stroke[0], scaleY ? drawing.stroke[1] * factor : drawing.stroke[1]]
    return { ...drawing, parts, d: path(false), cut: path(true), stroke }
  }
}
