// Builds a style pack for the Typst plugin from a public export: the records of a base set of
// characters, their host lists in single-character places cut to the first `top` entries of a
// trained ranking (each piece carrying its own outlines), stub records of the hosts those pieces
// come from, and the identity table, in 4096 deflated chunks in 256 files; plus the manifest, kin and variant
// tables (`meta.bin`) and the learned layout (`layout.bin`).
//
//   bun scripts/typst-pack.js --style sans --base ../typst/pack/base.txt --rank ../typst/pack/rank-sans.json.gz --out ../typst/pack/sans
//
// A key lives in chunk FNV-1a 32 of its UTF-8 mod 4096, in file chunk / 16. Keys: `r\t<key>` a
// record, `h\t<place>\t<operand>` a host list (JSON), `S\t<character>` its sequence and
// `E\t<sequence>` the base character it describes (text). An outline list (a glyph's or a piece's
// `p`) is its contours' ops, and `pa` where the first starts in the chunk's blob: per contour, its
// points (as many as its ops say) as zigzag varints of the light master's deltas from the previous
// point (whole font units unless --exact, y up), then the heavy master's offsets from the light one.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deflateRawSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { cachedFetch } from '../bin/export-cache.js'
import { commoner } from '../src/common-character.js'
import { PUBLIC_EXPORTS, eachLimited } from '../src/typst.js'

const args = process.argv.slice(2)
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }
const style = flag('--style', 'sans')
const top = Number(flag('--top', '5'))
const out = resolve(flag('--out', `../typst/pack/${style}`))
const base = new Set(readFileSync(resolve(flag('--base', '../typst/pack/base.txt')), 'utf8').split('\n').filter(Boolean))
const rankFile = readFileSync(resolve(flag('--rank', `../typst/pack/rank-${style}.json.gz`)))
const rank = JSON.parse((rankFile[0] === 0x1f ? gunzipSync(rankFile) : rankFile).toString('utf8')).rank
export const FILES = 256, CHUNKS = 4096

const root = PUBLIC_EXPORTS[style]
const get = cachedFetch([root])
const read = async path => {
  const r = await get(root + path)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  let b = Buffer.from(await r.arrayBuffer())
  if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b)
  return JSON.parse(b.toString('utf8'))
}
const sha = s => createHash('sha256').update(s).digest('hex')
export const fnv = key => { let h = 0x811c9dc5; for (const b of Buffer.from(key)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0 } return h }

const manifest = await read('manifest.json')
const layout = await read(manifest.files.layout.path)
const identity = await read(manifest.files.identity.path)
const kin = manifest.files.kin ? await read(manifest.files.kin.path) : null
const variants = manifest.files.variants ? await read(manifest.files.variants.path) : null

// Host lists: every place's list for a base character, ranked, cut to `top` clean entries.
const lists = new Map()
await eachLimited([...Array(4096).keys()], 48, async i => {
  const shard = await read(`p/${i.toString(16).padStart(3, '0')}.json`)
  if (!shard) return
  for (const [id, list] of Object.entries(shard)) {
    const operand = id.split('\t')[1]
    if ([...operand].length !== 1 || !base.has(operand)) continue
    const order = new Map((rank[id] ?? []).map(([h], j) => [h, j]))
    lists.set(id, list.filter(e => e.c && (e.c.k || e.c.p))
      .sort((a, b) => (order.get(a.h) ?? 1e9) - (order.get(b.h) ?? 1e9) || a.r - b.r).slice(0, top))
  }
})

// Records: the base set's and every kept host's.
const records = new Map()
const hosts = new Set([...lists.values()].flatMap(l => l.map(e => e.h)))
await eachLimited([...new Set([...base, ...hosts])], 48, async key => {
  const h = sha(key)
  const shard = await read(`g/${h.slice(0, 2)}/${h.slice(0, 4)}.json`)
  if (shard?.[key]) records.set(key, shard[key])
})

const chunks = Array.from({ length: CHUNKS }, () => ({ entries: new Map(), blob: [] }))
const varint = (o, n) => { n = n >= 0 ? n * 2 : -n * 2 - 1; while (n >= 128) { o.push((n & 127) | 128); n = Math.floor(n / 128) } o.push(n) }
const int16 = s => { const b = Buffer.from(s, 'base64'); const a = new Int16Array(b.length >> 1); for (let i = 0; i < a.length; i++) a[i] = b.readInt16LE(2 * i); return a }
const quant = manifest.quant ?? 4
// Outline units: the export stores quarter units; the pack keeps whole ones unless --exact.
const unit = args.includes('--exact') ? 1 : quant
// An outline list is stored as its contours' ops, with `pa` the offset of the first in the blob;
// the rest follow it, each as long as its ops say.
const outlines = (shard, holder, ps) => {
  holder.pa = shard.blob.length
  return ps.map(([ops, light, delta]) => {
    const lo = int16(light), d = delta ? int16(delta) : new Int16Array(lo.length)
    const L = Array.from(lo, v => Math.round(v / unit))
    let px = 0, py = 0
    for (let i = 0; i < L.length; i += 2) { varint(shard.blob, L[i] - px); varint(shard.blob, L[i + 1] - py); px = L[i]; py = L[i + 1] }
    for (let i = 0; i < L.length; i++) varint(shard.blob, Math.round((lo[i] + d[i]) / unit) - L[i])
    return ops
  })
}
// A value is JSON, or text for the identity's `S` and `E` keys.
const put = (key, make) => { const chunk = chunks[fnv(key) % CHUNKS]; const v = make(chunk); chunk.entries.set(key, typeof v === 'string' ? v : JSON.stringify(v)) }

let baseRecords = 0, stubs = 0, pieces = 0
for (const [key, record] of records) {
  if (base.has(key)) {
    baseRecords++
    put(`r\t${key}`, shard => {
      const r = { ...record }
      if (r.G?.p) { const G = { ...r.G }; G.p = outlines(shard, G, r.G.p); r.G = G }
      if (r.P) r.P = r.P.filter(place => lists.has(`${place}\t${key}`))
      if (r.P && !r.P.length) delete r.P
      return r
    })
  } else {
    stubs++
    put(`r\t${key}`, () => ({ ...(record.ink !== undefined ? { ink: record.ink } : {}), ...(record.hand !== undefined ? { hand: record.hand } : {}) }))
  }
}
for (const [id, list] of lists) {
  put(`h\t${id}`, shard => list.map(e => {
    const { k, ...c } = e.c
    const G = records.get(e.h)?.G
    if (!c.p) {
      if (!G?.p) return { ...e, c: null }
      c.p = k.map(i => G.p[i])
      if (G.w !== undefined) c.w = G.w
      if (G.f === 1) c.f = 1
      if (G.k === 1) c.k = 1
    }
    pieces++
    const out = { ...c }; out.p = outlines(shard, out, c.p)
    return { ...e, c: out }
  }))
}
const chars = identity.characters.split('\n'), seqs = identity.sequences.split('\n')
// Identity: `S\t<character>` its sequence (every character, for expansion) and `S\t<sequence>`
// the base character it describes.
const described = new Map(), undrawn = new Set(identity.undrawn ? identity.undrawn.split('\n') : [])
for (let i = 0; i < chars.length; i++) { 
  put(`S\t${chars[i]}`, () => seqs[i])
  const other = described.get(seqs[i])
  if (!undrawn.has(chars[i]) && (other === undefined || commoner(chars[i], other))) described.set(seqs[i], chars[i])
}
for (const [seq, ch] of Object.entries(identity.e ?? {})) described.set(seq, ch)
for (const [seq, ch] of described) if (ch && base.has(ch) && seq !== ch) put(`E\t${seq}`, () => ch)

// A file holds 16 chunks, each deflated alone after a table of their 17 offsets (u32 LE). A chunk
// is a u32 LE length, its index (per key: varint length, key, varint length, value), then its blob.
mkdirSync(join(out, 's'), { recursive: true })
const uvarint = (o, n) => { while (n >= 128) { o.push((n & 127) | 128); n = Math.floor(n / 128) } o.push(n) }
let total = 0
for (let f = 0; f < FILES; f++) {
  const parts = []
  for (let k = 0; k < CHUNKS / FILES; k++) {
    const chunk = chunks[f * (CHUNKS / FILES) + k], index = []
    for (const [key, value] of [...chunk.entries].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
      const kb = Buffer.from(key), vb = Buffer.from(value)
      uvarint(index, kb.length); index.push(...kb); uvarint(index, vb.length); for (const x of vb) index.push(x)
    }
    const head = Buffer.alloc(4); head.writeUInt32LE(index.length)
    parts.push(deflateRawSync(Buffer.concat([head, Buffer.from(index), Buffer.from(chunk.blob)]), { level: 9 }))
  }
  const table = Buffer.alloc(4 * (parts.length + 1))
  let at = table.length
  parts.forEach((p, k) => { table.writeUInt32LE(at, 4 * k); at += p.length })
  table.writeUInt32LE(at, 4 * parts.length)
  const bytes = Buffer.concat([table, ...parts])
  total += bytes.length
  writeFileSync(join(out, 's', `${f.toString(16).padStart(2, '0')}.bin`), bytes)
}
const { paths: _p, record: _r, constants_note: _n, ...kept } = manifest
// The pack holds no sibling cuts, so its manifest names none.
const { siblings: _s, ...packed } = manifest.files
kept.files = packed
const plain = identity.plain.split('\n').filter(k => base.has(k))
const meta = deflateRawSync(Buffer.from(JSON.stringify({ manifest: kept, kin, variants, plain, undrawn: identity.undrawn ?? null, files: FILES, chunks: CHUNKS, top, unit })), { level: 9 })
const layoutBytes = deflateRawSync(Buffer.from(JSON.stringify(layout)), { level: 9 })
writeFileSync(join(out, 'meta.bin'), meta)
writeFileSync(join(out, 'layout.bin'), layoutBytes)
console.log(JSON.stringify({ style, base: base.size, baseRecords, stubs, lists: lists.size, pieces, identity: chars.length,
  shardsMB: +(total / 1e6).toFixed(2), metaKB: Math.round(meta.length / 1e3), layoutMB: +(layoutBytes.length / 1e6).toFixed(2),
  totalMB: +((total + meta.length + layoutBytes.length) / 1e6).toFixed(2) }))
