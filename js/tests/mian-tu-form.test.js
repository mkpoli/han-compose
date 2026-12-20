import { describe, expect, it } from 'bun:test'
import { Composer, parseTree } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { fill, groupRings, partOf, pathMask, pointsBox, union } from '../src/geometry.js'
import { mianTuCanonical, mianTuParts } from '../src/mian-tu-form.js'
import { arity } from '../src/tree.js'
import { character, files, shards } from './fixtures/small-export.js'
import fixture from './fixtures/mian-tu-donors.json' with { type: 'json' }

const forms = {
  '𭀠': ['⿱𠂉⿸⿻口丿乚', '⿸⿱𠂉⿻口丿乚', '⿻⿸𫡏乚口', '⿻口⿸⿱𠂉丿乚'],
  '𭀣': ['⿷⿸⿱𠂉⿻口丿乚丶', '⿷𭀠丶', '⿷⿻⿸𫡏乚口丶', '⿷⿻口⿸⿱𠂉丿乚丶'],
}
const tree = text => parseTree(text, arity)
const region = [0, 0, 1000, 1000]
const maskSize = 400
const maskOf = part => fill(groupRings([part], 16), maskSize, region)
const islands = mask => {
  const remaining = mask.slice()
  let count = 0
  for (let start = 0; start < remaining.length; start++) {
    if (!remaining[start]) continue
    count++
    const queue = [start]
    remaining[start] = 0
    while (queue.length) {
      const at = queue.pop(), x = at % maskSize, y = Math.floor(at / maskSize)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, next = ny * maskSize + nx
          if (nx < 0 || nx >= maskSize || ny < 0 || ny >= maskSize || !remaining[next]) continue
          remaining[next] = 0
          queue.push(next)
        }
      }
    }
  }
  return count
}
const context = (fontStyle, glyphs, excluded = []) => ({
  fontStyle,
  C: { STRETCH: 1 },
  excluded: key => excluded.includes(key),
  glyphRecord: key => glyphs[key],
})
const sourceOf = glyphs => {
  const records = Object.entries(glyphs).map(([char, G]) => [char, { G, ink: 6000 }])
  records.push(['亻', character('亻', [[160, 350, 240, 820], [200, -50, 270, 400]])])
  const input = { ...files, ...shards('g', records) }
  return createSource(async name => input[name] === undefined ? null : Uint8Array.from(Buffer.from(input[name])).buffer)
}

for (const [fontStyle, glyphs] of Object.entries(fixture.faces)) {
  describe(`${fontStyle} 𭀠/𭀣 family`, () => {
    it('draws each encoded, expanded and dotted spelling identically, including compounds', async () => {
      const source = sourceOf(glyphs)
      for (const [canonical, aliases] of Object.entries(forms)) {
        for (const prefix of ['', '⿰亻']) {
          const native = await compose(source, prefix + canonical, { fontStyle })
          expect(native.d.length).toBeGreaterThan(0)
          for (const alias of aliases) {
            const drawing = await compose(source, prefix + alias, { fontStyle })
            expect(drawing.d).toBe(native.d)
            expect(drawing.origins).toEqual(native.origins)
          }
        }
      }
    })

    it('preserves one family part in separate output and sketch without changing rendered ink', async () => {
      const source = sourceOf(glyphs)
      for (const canonical of Object.keys(forms)) {
        const sequence = '⿰亻' + forms[canonical][2]
        const joined = await compose(source, sequence, { fontStyle })
        const separate = await compose(source, sequence, { fontStyle, separate: true })
        const layout = await sketch(source, sequence, { fontStyle })
        expect(pathMask(separate.d, 180)).toEqual(pathMask(joined.d, 180))
        expect(separate.parts).toHaveLength(layout.length)
        expect(separate.parts).toHaveLength(2)
        const base = canonical === '𭀠' ? '免' : '兔'
        expect(separate.parts[1].origin).toBe(glyphs[canonical] ? `glyph ${canonical}` : `${canonical} from ${base} and 矢`)
      }
    })

    it('canonicalizes only available, unmarked family operands and honors subtree exclusions', () => {
      const sequence = forms['𭀠'][2]
      const node = tree(sequence)
      expect(mianTuCanonical(context(fontStyle, glyphs), node)).toBe('𭀠')
      for (const excluded of [sequence, '𭀠', '𫡏', '⿸𫡏乚', '𠂉', '口', '丿', '乚']) {
        expect(mianTuCanonical(context(fontStyle, glyphs, [excluded]), node)).toBeNull()
      }
      const composer = Object.assign(Object.create(Composer.prototype), context(fontStyle, glyphs))
      expect(composer.normalizeMianTu(tree('⿰亻' + sequence))).toEqual(['⿰', '亻', '𭀠'])
      const marked = tree(sequence)
      marked.note = '1:'
      expect(composer.normalizeMianTu(marked)).toBe(marked)
      const unavailable = Object.assign(Object.create(Composer.prototype), context(fontStyle, {}))
      expect(unavailable.normalizeMianTu(node)).toEqual(node)
    })

    if (!glyphs['𭀠']) {
      it('keeps head ink connected at light, intermediate and heavy weights, with the correct central join', () => {
        for (const canonical of ['𭀠', '𭀣']) {
          const [drawing] = mianTuParts(context(fontStyle, glyphs), canonical, region, true)
          for (const weight of [0, 0.5, 1]) {
            const slice = contours => ({ ...drawing, weight: [weight, weight], part: { ...drawing.part, contours } })
            const head = maskOf(slice(drawing.part.contours.slice(0, 1)))
            const body = maskOf(slice(drawing.part.contours.slice(1)))
            expect(islands(head)).toBe(1)
            const middle = Array.from({ length: maskSize }, (_, x) => x).filter(x => x >= maskSize * 0.4 && x < maskSize * 0.7)
            const overlaps = middle.some(x => {
              for (let y = 0; y < maskSize; y++) if (head[y * maskSize + x] && body[y * maskSize + x]) return true
              return false
            })
            expect(overlaps).toBe(canonical === '𭀣')
            if (canonical === '𭀠') {
              const x = Math.floor(maskSize * 0.55)
              const headRows = [], bodyRows = []
              for (let y = 0; y < maskSize; y++) {
                if (head[y * maskSize + x]) headRows.push(y)
                if (body[y * maskSize + x]) bodyRows.push(y)
              }
              expect(headRows.length).toBeGreaterThan(0)
              expect(bodyRows.length).toBeGreaterThan(0)
              expect(Math.min(...headRows.map(y => Math.min(...bodyRows.map(other => Math.abs(y - other)))))).toBeGreaterThan(1)
            }
          }
        }
      })

      it('retains curved native outlines and both masters in a single connected-head part', () => {
        const before = JSON.stringify(glyphs)
        for (const [canonical, base] of [['𭀠', '免'], ['𭀣', '兔']]) {
          const parts = mianTuParts(context(fontStyle, glyphs), canonical, region, true)
          expect(parts).toHaveLength(1)
          const { part, fixed } = parts[0]
          expect(fixed).not.toBe(true)
          expect(part.box).toEqual(glyphs[base].b)
          const [head, body] = part.contours
          expect(head.ops.filter(([op]) => op === 'M')).toHaveLength(1)
          for (const contour of [head, body]) {
            expect(contour.ops.some(([op]) => op === 'Q' || op === 'C')).toBe(true)
            expect(contour.heavy.length).toBe(contour.light.length)
            expect(contour.light.some((value, i) => value !== contour.heavy[i])).toBe(true)
            expect([...contour.light, ...contour.heavy].every(Number.isFinite)).toBe(true)
          }
          // Counter and terminal contours are copied whole (or smoothed at one 口 notch), keeping curves and both masters.
          const donor = partOf(glyphs[base])
          let smoothedCount = 0
          for (const kept of part.contours.slice(2)) {
            if (donor.contours.some(original => JSON.stringify(original) === JSON.stringify(kept))) continue
            smoothedCount++
            expect(kept.ops.some(([op]) => op === 'Q' || op === 'C')).toBe(true)
            expect(kept.heavy.length).toBe(kept.light.length)
            expect(kept.light.some((value, i) => value !== kept.heavy[i])).toBe(true)
          }
          expect(smoothedCount).toBeLessThanOrEqual(1)
          const bounds = union(groupRings(parts).map(pointsBox))
          expect(bounds[2] - bounds[0]).toBeGreaterThan(700)
          expect(bounds[3] - bounds[1]).toBeGreaterThan(750)
        }
        expect(JSON.stringify(glyphs)).toBe(before)
      })

      it('refuses unknown donor outlines and excluded sources or operands', () => {
        const canonical = '𭀣', sequence = forms[canonical][2]
        for (const excluded of [canonical, sequence, '𫡏', '⿸𫡏乚', '兔', '矢', '𠂉', '口', '丿', '乚', '丶']) {
          expect(mianTuParts(context(fontStyle, glyphs, [excluded]), tree(sequence), region)).toBeNull()
        }
        for (const donor of ['免', '兔', '矢']) {
          const changed = structuredClone(glyphs)
          const points = Buffer.from(changed[donor].p[0][1], 'base64')
          points.writeInt16LE(points.readInt16LE(0) + 1, 0)
          changed[donor].p[0][1] = points.toString('base64')
          const target = donor === '免' ? '𭀠' : '𭀣'
          expect(mianTuParts(context(fontStyle, changed), target, region)).toBeNull()
          expect(mianTuParts(context(fontStyle, { ...glyphs, [donor]: undefined }), target, region)).toBeNull()
        }
      })
    } else {
      it('preserves the supplied whole glyph when synthesis donors are excluded', async () => {
        const source = sourceOf(glyphs)
        for (const [canonical, aliases] of Object.entries(forms)) {
          const original = await compose(source, canonical, { fontStyle })
          for (const alias of aliases) {
            const drawing = await compose(source, alias, { fontStyle, exclude: ['免', '兔', '矢'] })
            expect(drawing.d).toBe(original.d)
            expect(drawing.origins).toEqual([`glyph ${canonical}`])
          }
        }
      })
    }
  })
}
