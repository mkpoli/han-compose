// A style pack read back as the files of an export, so the JS composer draws from exactly what
// the Typst plugin reads: `packFetch(dir)` answers the export's URLs under `PACK_BASE`.
import { readFileSync, readdirSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

export const PACK_BASE = 'https://pack.invalid/'
const sha = s => createHash('sha256').update(s).digest('hex')

/** Outline lists decoded to the export's form: `[ops, light, delta]`, base64 int16 at `quant`. */
const POINTS = ops => [...ops.matchAll(/([MLQC])(\d*)/g)].reduce((n, [, op, k]) => n + (op === 'Q' ? Number(k) : op === 'C' ? 3 : 1), 0)
function decode(blob, at, opsList, quant) {
  const read = () => { let n = 0, shift = 1, x; do { x = blob[at++]; n += (x & 127) * shift; shift *= 128 } while (x >= 128); return n % 2 ? -(n + 1) / 2 : n / 2 }
  const b64 = arr => { const b = Buffer.alloc(arr.length * 2); arr.forEach((v, i) => b.writeInt16LE(v, 2 * i)); return b.toString('base64') }
  return opsList.map(ops => {
    const n = POINTS(ops) * 2, light = Array.from({ length: n }, () => 0), delta = Array.from({ length: n }, () => 0)
    let x = 0, y = 0
    for (let i = 0; i < n; i += 2) { x += read(); y += read(); light[i] = x * quant; light[i + 1] = y * quant }
    for (let i = 0; i < n; i++) delta[i] = read() * quant
    return [ops, b64(light), b64(delta)]
  })
}

/** The pack in `dir` as `{ fetch, base, keys }`: a fetch over the export files it stands for. */
export function packFetch(dir) {
  const meta = JSON.parse(inflateRawSync(readFileSync(join(dir, 'meta.bin'))).toString('utf8'))
  const layout = inflateRawSync(readFileSync(join(dir, 'layout.bin'))).toString('utf8')
  const quant = meta.unit ?? meta.manifest.quant ?? 4
  const records = {}, lists = {}, S = new Map(), E = new Map()
  const entries = function* () {
    for (const f of readdirSync(join(dir, 's'))) {
      const file = readFileSync(join(dir, 's', f)), count = file.readUInt32LE(0) / 4 - 1
      for (let k = 0; k < count; k++) {
        const b = inflateRawSync(file.subarray(file.readUInt32LE(4 * k), file.readUInt32LE(4 * k + 4)))
        const n = b.readUInt32LE(0), index = b.subarray(4, 4 + n), blob = b.subarray(4 + n)
        let at = 0
        const uvarint = () => { let v = 0, shift = 1, x; do { x = index[at++]; v += (x & 127) * shift; shift *= 128 } while (x >= 128); return v }
        while (at < index.length) {
          const kl = uvarint(), key = index.subarray(at, at + kl).toString('utf8'); at += kl
          const vl = uvarint(), value = index.subarray(at, at + vl).toString('utf8'); at += vl
          yield [key, value, blob]
        }
      }
    }
  }
  for (const [key, text, blob] of entries()) {
    const [kind, ...rest] = key.split('\t')
    if (kind === 'S') { S.set(rest[0], text); continue }
    if (kind === 'E') { E.set(rest[0], text); continue }
    const v = JSON.parse(text)
    if (kind === 'r') {
      if (v.G?.p) { const { pa, ...G } = v.G; G.p = decode(blob, pa, v.G.p, quant); v.G = G }
      const name = sha(rest[0]); ((records[`g/${name.slice(0, 2)}/${name.slice(0, 4)}.json`] ??= {})[rest[0]] = v)
    } else if (kind === 'h') {
      const id = rest.join('\t')
      const list = v.map(e => { if (!e.c?.p) return e; const { pa, ...c } = e.c; c.p = decode(blob, pa, e.c.p, quant); return { ...e, c } })
      const name = sha(id); ((lists[`p/${name.slice(0, 3)}.json`] ??= {})[id] = list)
    }
  }
  // The identity table: every character and its sequence; a sequence describes no character but a
  // base one the pack holds (`E`).
  const characters = [...S.keys()], sequences = characters.map(c => S.get(c))
  const e = {}
  for (const s of new Set(sequences)) e[s] = E.get(s) ?? null
  const identity = { characters: characters.join('\n'), sequences: sequences.join('\n'), e, plain: meta.plain.join('\n'), ...(meta.undrawn ? { undrawn: meta.undrawn } : {}) }
  const m = meta.manifest, files = new Map([
    ['manifest.json', JSON.stringify(m)], [m.files.layout.path, layout], [m.files.identity.path, JSON.stringify(identity)],
    ...(m.files.kin ? [[m.files.kin.path, JSON.stringify(meta.kin)]] : []), ...(m.files.variants ? [[m.files.variants.path, JSON.stringify(meta.variants)]] : []),
  ])
  for (const [name, shard] of Object.entries({ ...records, ...lists })) files.set(name, JSON.stringify(shard))
  const fetch = async input => {
    const url = String(input instanceof Request ? input.url : input)
    const name = decodeURIComponent(url.slice(PACK_BASE.length))
    const body = files.get(name)
    return body === undefined ? new Response('', { status: 404 }) : new Response(body, { status: 200 })
  }
  const base = new Set(Object.values(records).flatMap(shard => Object.entries(shard).filter(([, r]) => r.G).map(([k]) => k)))
  return { fetch, base: PACK_BASE, keys: base, sequenceOf: c => S.get(c) }
}
