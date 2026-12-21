// Writes src/enclosure-seats.json: where each face seats a part like 天 inside 門 and its kin. The sides
// and the foot are the medians of every ⿵門X the face draws; the top is read off
// the line through the flat-topped X at the ink of 天, since a denser part stands taller.
// usage: bun scripts/enclosure-seats.js <style>=<export folder or address> ...
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Composer } from '../src/compose.js'
import { pointsBox, raster, placed, cutContours, union } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'

const FRAMES = ['門', '门', '鬥']
const LEAST = 6
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b), half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}
/** The height at `x` of the least-squares line through `points`. */
function lineAt(points, x) {
  const mx = points.reduce((n, p) => n + p[0], 0) / points.length, my = points.reduce((n, p) => n + p[1], 0) / points.length
  const run = points.reduce((n, p) => n + (p[0] - mx) ** 2, 0), rise = points.reduce((n, p) => n + (p[0] - mx) * (p[1] - my), 0)
  return my + (run ? rise / run : 0) * (x - mx)
}
/** Whether the top of a part is a bar across most of it. */
function flatTopped(piece) {
  const size = 200, mask = raster([placed(piece, piece.box, [0, -120, 1000, 880], 1, '')], size)
  for (let y = 0; y < size * 0.12; y++) {
    const row = mask.subarray(y * size, (y + 1) * size)
    if (row.reduce((n, v) => n + v, 0) > size * 0.6) return true
  }
  return false
}

const seats = {}
for (const argument of process.argv.slice(2)) {
  const [style, folder] = argument.split('=')
  const source = createSource(async name => {
    if (/^https?:/.test(folder)) {
      const answer = await fetch(folder.replace(/\/?$/, '/') + name)
      return answer.ok ? answer.arrayBuffer() : null
    }
    return existsSync(join(folder, name)) ? new Uint8Array(readFileSync(join(folder, name))).buffer : null
  })
  seats[style] = {}
  for (const frame of FRAMES) {
    await compose(source, `⿵${frame}天`, { fontStyle: style }).catch(() => null)
    const hosts = new Composer(source.store(), { fontStyle: style }).hostsOf(frame, '⿵0').filter(h => h.k && h.op === '⿵')
    const all = [], flat = [], ink = new Composer(source.store(), { fontStyle: style }).ink('天')
    for (const { h: char, k, b: outer, si } of hosts) {
      await compose(source, char, { fontStyle: style }).catch(() => null)
      const composer = new Composer(source.store(), { fontStyle: style }), glyph = composer.glyph(char)
      // A glyph borrowed from another font follows that font's design.
      if (!glyph || composer.glyphRecord(char)?.v !== 1) continue
      const rest = glyph.contours.flatMap((_, i) => k.includes(i) ? [] : [i])
      if (!rest.length) continue
      const box = union(rest.map(i => pointsBox(glyph.contours[i].light)))
      const share = box.map((v, i) => (v - outer[i % 2]) / (outer[2 + i % 2] - outer[i % 2]))
      all.push(share)
      if (share[3] - share[1] > 0.35 && flatTopped(cutContours(glyph, rest, box))) flat.push([Math.log(si), share[3]])
    }
    console.log(style, frame, all.length, flat.length)
    if (flat.length < LEAST) continue
    const seat = [0, 1, 2].map(i => median(all.map(share => share[i]))).concat(lineAt(flat, Math.log(ink)))
    seats[style][frame] = seat.map(v => Number(v.toFixed(4)))
  }
}
writeFileSync(new URL('../src/enclosure-seats.json', import.meta.url), JSON.stringify(seats, null, 1) + '\n')
