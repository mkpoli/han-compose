import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { groupParts } from '../src/group-parts.js'
import { fill, groupRings, pointsBox, union } from '../src/geometry.js'
import { files, shards } from './fixtures/small-export.js'

const CHARS = '耂⺹子日匕丂毛口木厂广尸戶戸户疒虍辰麻鹿虎雨宀髟'

const fixture = (records = []) => {
  const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
  const extra = shards('g', [...new Set(CHARS)].map((ch, i) => [ch, {
    k: ch, G: { v: 1, b: [100, 0, 300 + i, 800], p: [['MLLL', int16([400, 0, 1200 + 4 * i, 0, 1200 + 4 * i, 3200, 400, 3200]), int16(Array(8).fill(0))]] },
    ink: 2000, nl: 1, o: 1,
  }]).concat(records))
  return createSource(async name => {
    const body = extra[name] ?? files[name]
    return body === undefined ? null : new Uint8Array(Buffer.from(body)).buffer
  })
}

const inkOnly = drawing => ({ ...drawing, parts: drawing.parts.map(({ leaf: _leaf, ...part }) => part) })

describe('⿸耂 -> ⿱耂 normalization', () => {
  it('rewrites ⿸耂 and ⿸⺹ to ⿱ across compose, sketch, slots, and nesting', async () => {
    const source = fixture()
    for (const cover of ['耂', '⺹']) {
      for (const inner of ['子', '⬚', '⿰口木']) {
        const alias = `⿸${cover}${inner}`, explicit = `⿱${cover}${inner}`
        for (const separate of [false, true]) {
          expect(inkOnly(await compose(source, alias, { separate }))).toEqual(inkOnly(await compose(source, explicit, { separate })))
        }
        const leaves = await sketch(source, alias)
        expect(leaves).toEqual(await sketch(source, explicit))
        const separated = await compose(source, alias, { separate: true })
        const groups = groupParts(separated.parts, leaves)
        expect(groups).not.toBeNull()
        expect(groups.length).toBe(leaves.filter(leaf => !leaf.empty).length)
      }
    }
    for (const separate of [false, true]) {
      expect(inkOnly(await compose(source, '⿰口⿸耂子', { separate }))).toEqual(inkOnly(await compose(source, '⿰口⿱耂子', { separate })))
    }
    expect(await sketch(source, '⿰口⿸耂子')).toEqual(await sketch(source, '⿰口⿱耂子'))
  })

  it('resolves native glyphs for ⿸耂子 (孝) and ⿸耂匕 (老) and honours exclude and separate', async () => {
    const int16 = values => Buffer.from(Int16Array.from(values).buffer).toString('base64')
    const glyph = (char, width) => [char, {
      k: char, G: { v: 1, b: [0, 0, width, 800], p: [['MLLL', int16([0, 0, width * 4, 0, width * 4, 3200, 0, 3200]), int16(Array(8).fill(0))]] },
      ink: 3000, nl: 1, o: 1,
    }]
    const source = fixture([
      glyph('孝', 780), ['⿱耂子', { k: '⿱耂子', e: '孝' }],
      glyph('老', 820), ['⿱耂匕', { k: '⿱耂匕', e: '老' }],
    ])
    for (const [alias, explicit, native] of [['⿸耂子', '⿱耂子', '孝'], ['⿸耂匕', '⿱耂匕', '老']]) {
      const drawing = await compose(source, alias)
      expect(drawing.origins).toEqual([`glyph ${native}`])
      expect(drawing).toEqual(await compose(source, explicit))
      const excluded = await compose(source, alias, { exclude: [native] })
      expect(excluded.origins).not.toContain(`glyph ${native}`)
      expect(inkOnly(excluded)).toEqual(inkOnly(await compose(source, explicit, { exclude: [native] })))
      const separated = await compose(source, alias, { separate: true })
      expect(separated.origins).not.toContain(`glyph ${native}`)
      expect(inkOnly(separated)).toEqual(inkOnly(await compose(source, explicit, { separate: true })))
    }
  })

  it('keeps other ⿸ frames and non-⿸ operators untouched', async () => {
    const source = fixture()
    await source.ready()
    const c = new Composer(source.store())
    for (const frame of ['厂', '广', '尸', '戶', '戸', '户', '疒', '虍', '辰', '麻', '鹿', '虎', '雨', '宀', '髟']) {
      expect(c.requestedEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
      expect(c.splitEnclosure(c.parse(`⿸${frame}木`))).toBeNull()
    }
    for (const op of ['⿰', '⿱', '⿵', '⿴', '⿺', '⿹', '⿷', '⿶']) {
      expect(c.requestedEnclosure(c.parse(`${op}耂子`))).toBeNull()
    }
    const noted = Object.assign(['⿸', '耂', '子'], { note: 'custom' })
    expect(c.requestedEnclosure(noted)).toBeNull()
  })

  const exportsDir = path.join(process.env.HOME ?? '', 'projects/Philology/exports/f7')
  const sansDir = path.join(exportsDir, 'sans-6290a89')
  const fangsongDir = path.join(exportsDir, 'fangsong-b53713c')
  it.if(fs.existsSync(sansDir))('matches ⿱耂X and seats ⿸耂木 collision-free in local sans export', async () => {
    const src = createSource(async name => {
      const p = path.join(sansDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    for (const [alias, explicit] of [['⿸耂子', '⿱耂子'], ['⿸耂日', '⿱耂日'], ['⿸耂匕', '⿱耂匕'], ['⿸耂木', '⿱耂木']]) {
      for (const separate of [false, true]) {
        const a = await compose(src, alias, { fontStyle: 'sans', separate })
        const b = await compose(src, explicit, { fontStyle: 'sans', separate })
        expect(a.d).toBe(b.d)
        expect(a.origins).toEqual(b.origins)
      }
      const leaves = await sketch(src, alias, { fontStyle: 'sans' })
      expect(leaves).toEqual(await sketch(src, explicit, { fontStyle: 'sans' }))
    }
    await src.ready()
    const c = new Composer(src.store(), { fontStyle: 'sans' })
    const parts = c.compose('⿸耂木')
    expect(c.collide(parts.slice(0, 1), parts.slice(1), c.face, 256)).toBe(0)
  })

  const localFaces = [
    ['sans', sansDir], ['serif', path.join(exportsDir, 'serif-6290a89')],
    ['woodblock', path.join(exportsDir, 'woodblock-7719093')], ['fangsong', fangsongDir],
    ['pen-writing', path.join(exportsDir, 'kaisho-b53713c')],
    ['regular', process.env.COMPOSER_REGULAR_EXPORT ?? path.join(exportsDir, 'regular')],
  ]
  const localSource = dir => createSource(async name => {
    const file = path.join(dir, name)
    if (!fs.existsSync(file)) return null
    const buf = fs.readFileSync(file)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })
  for (const [fontStyle, dir] of localFaces) {
    it.if(fs.existsSync(dir))(`preserves native ink, contacts and two editable leaves in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const [lower, native] of [['子', '孝'], ['日', '者'], ['匕', '老'], ['丂', '考']]) {
        const sequence = `⿸耂${lower}`
        await compose(src, native, { fontStyle })
        const drawing = await compose(src, sequence, { fontStyle, separate: true })
        const c = new Composer(src.store(), { fontStyle, separate: true })
        const parts = c.compose(sequence)
        const original = new Composer(src.store(), { fontStyle }).compose(native)
        const mask = group => fill(groupRings(group), 256, [-100, -200, 1100, 1000])
        expect(parts).toHaveLength(2)
        expect(mask(parts)).toEqual(mask(original))
        const ink = group => union(groupRings(group).map(pointsBox))
        ink(parts).forEach((edge, i) => expect(edge).toBeCloseTo(ink(original)[i], 6))
        const leaves = await sketch(src, sequence, { fontStyle })
        expect(groupParts(drawing.parts, leaves)).toHaveLength(2)
        expect(c.laoDonor(native)).not.toBeNull()
        for (const excluded of [native, '耂']) {
          expect(new Composer(src.store(), { fontStyle, exclude: [excluded] }).laoDonor(native)).toBeNull()
        }
        const excluded = await compose(src, sequence, { fontStyle, separate: true, exclude: [native] })
        expect(excluded.origins).not.toContain(`host ${native}`)
        const store = src.store(), rec = store.rec
        const changed = { ...store, rec: key => {
          const record = rec(key)
          return key === native ? { ...record, G: { ...record.G, p: [] } } : record
        } }
        expect(new Composer(changed, { fontStyle }).laoDonor(native)).toBeNull()
      }
    }, 30000)

    it.if(fs.existsSync(dir))(`keeps closed lower forms centred and narrow strokes under a full cover in ${fontStyle}`, async () => {
      // Start cold: the generic fitter needs 者's seat before a native pair is requested.
      const src = localSource(dir)
      const cold = await compose(src, '⿸耂口', { fontStyle, separate: true })
      await compose(src, '者', { fontStyle })
      expect(await compose(src, '⿸耂口', { fontStyle, separate: true })).toEqual(cold)
      const ink = group => union(groupRings(group).map(pointsBox))
      for (const lower of ['口', '白', '目', '田', '甘', '石', '言', '丨']) {
        const sequence = `⿸耂${lower}`
        const drawing = await compose(src, sequence, { fontStyle, separate: true })
        const c = new Composer(src.store(), { fontStyle, separate: true }), parts = c.compose(sequence)
        const top = parts.filter(p => p.branch[0] === 0), bot = parts.filter(p => p.branch[0] === 1)
        const a = ink(top), b = ink(bot), whole = union([a, b])
        const W = whole[2] - whole[0], H = whole[3] - whole[1]
        expect(c.collide(top, bot, c.face, 256)).toBe(0)
        expect(groupParts(drawing.parts, await sketch(src, sequence, { fontStyle }))).toHaveLength(2)
        if (lower === '口') {
          expect((b[3] - b[1]) / (b[2] - b[0])).toBeGreaterThan(0.45)
          expect((b[3] - b[1]) / (b[2] - b[0])).toBeLessThan(1)
          expect((b[2] - b[0]) / W).toBeGreaterThan(0.43)
          const native = new Composer(src.store(), { fontStyle, separate: true }).compose('⿸耂日')
          const n = ink(native), seat = ink(native.filter(p => p.branch[0] === 1))
          const centre = (box, frame) => ((box[0] + box[2]) / 2 - frame[0]) / (frame[2] - frame[0])
          expect(Math.abs(centre(b, whole) - centre(seat, n))).toBeLessThan(0.06)
        }
        if (lower === '丨') {
          expect((a[3] - a[1]) / H).toBeGreaterThan(0.5)
          expect((a[2] - a[0]) / W).toBeGreaterThan(0.85)
          expect((b[2] - b[0]) / (b[3] - b[1])).toBeLessThan(0.3)
        }
      }
    }, 60000)

    it.if(fs.existsSync(dir))(`retains native diagonal depth and fills the lower seat in ${fontStyle}`, async () => {
      const src = localSource(dir), ink = group => union(groupRings(group).map(pointsBox))
      const draw = async sequence => {
        await compose(src, sequence, { fontStyle, separate: true })
        return new Composer(src.store(), { fontStyle, separate: true }).compose(sequence)
      }
      const reference = await draw('⿸耂日'), native = ink(reference)
      const seat = ink(reference.filter(p => p.branch[0] === 1))
      const nativeH = native[3] - native[1], seatRatio = (seat[3] - seat[1]) / nativeH
      const cover = await draw('⿸耂丂'), coverBox = ink(cover)
      const nativeTop = ink(cover.filter(p => p.branch[0] === 0))
      const coverRatio = (nativeTop[3] - nativeTop[1]) / (coverBox[3] - coverBox[1])
      for (const lower of ['口', '白', '目', '田', '甘', '石', '言']) {
        const parts = await draw(`⿸耂${lower}`), frame = ink(parts)
        const a = ink(parts.filter(p => p.branch[0] === 0)), b = ink(parts.filter(p => p.branch[0] === 1))
        const H = frame[3] - frame[1]
        // Counter clearance must not flatten the native diagonal or strand a tiny box below it.
        expect((a[3] - a[1]) / H).toBeGreaterThan(0.90 * coverRatio)
        expect((b[3] - b[1]) / H).toBeGreaterThan(0.75 * seatRatio)
        if (lower === '口') {
          expect((b[3] - b[1]) / H).toBeGreaterThan(0.78 * seatRatio)
          expect((b[2] - b[0]) / (frame[2] - frame[0])).toBeLessThan(Math.max(0.50, 1.12 * (seat[2] - seat[0]) / (native[2] - native[0])))
        }
        if (lower === '甘' || lower === '石') {
          expect((b[2] - b[0]) / (frame[2] - frame[0])).toBeGreaterThan(0.62)
        }
      }
      const tree = await draw('⿸耂木'), treeBox = ink(tree)
      const leadingAxis = parts => {
        const box = ink(parts), size = 128, mask = fill(groupRings(parts), size, box)
        const columns = []
        for (let x = 32; x < 88; x++) {
          let occupied = 0
          for (let y = 4; y < 16; y++) occupied += mask[y * size + x]
          if (occupied >= 8) columns.push(x + 0.5)
        }
        expect(columns.length).toBeGreaterThan(0)
        return box[0] + columns.reduce((sum, x) => sum + x, 0) / columns.length / size * (box[2] - box[0])
      }
      expect(Math.abs(leadingAxis(tree.filter(p => p.branch[0] === 0)) - leadingAxis(tree.filter(p => p.branch[0] === 1))))
        .toBeLessThan(0.06 * (treeBox[2] - treeBox[0]))
      const heart = await draw('⿸耂心'), frame = ink(heart), base = ink(heart.filter(p => p.branch[0] === 1))
      expect((base[2] - base[0]) / (frame[2] - frame[0])).toBeGreaterThan(0.72)
      expect((base[3] - base[1]) / (frame[3] - frame[1])).toBeGreaterThan(0.32)
    }, 60000)

    it.if(fs.existsSync(dir))(`balances sparse and dense stacks after final weighting in ${fontStyle}`, async () => {
      const src = localSource(dir), ink = group => union(groupRings(group).map(pointsBox))
      for (const sequence of ['⿱耂一', '⿱耂⿰口木', '⿱耂⿱日一', '⿱耂龜', '⿱⿸耂丶日']) {
        await compose(src, sequence, { fontStyle, separate: true })
        const c = new Composer(src.store(), { fontStyle, separate: true }), parts = c.compose(sequence)
        const top = parts.filter(p => p.branch[0] === 0), bot = parts.filter(p => p.branch[0] === 1)
        const frame = ink(parts), a = ink([parts[0]]), b = ink(bot)
        const W = frame[2] - frame[0], H = frame[3] - frame[1]
        expect(c.collide(top, bot, c.face, 256)).toBe(0)
        expect((a[2] - a[0]) / W).toBeGreaterThan(0.88)
        if (sequence === '⿱耂一') {
          // The bar sits above the native baseline and has air below the descending tip.
          await compose(src, '考', { fontStyle })
          const original = ink(new Composer(src.store(), { fontStyle }).compose('考'))
          expect((b[1] - original[1]) / (original[3] - original[1])).toBeGreaterThan(0.08)
          const raised = bot.map(p => ({ ...p, target: p.target.map((edge, i) => edge + (i % 2 ? 0.01 * H : 0)) }))
          expect(c.collide(top, raised, c.face, 256)).toBe(0)
          expect((b[3] - b[1]) / H).toBeLessThan(0.16)
        } else if (sequence === '⿱⿸耂丶日') {
          const dot = ink([parts[1]])
          expect((a[3] - a[1]) / H).toBeGreaterThan(0.44)
          expect((dot[2] - dot[0]) / W).toBeLessThan(0.26)
          expect(c.collide([parts[0]], [parts[1]], c.face, 256)).toBe(0)
        } else {
          expect((b[3] - b[1]) / H).toBeGreaterThan(0.43)
        }
      }
    }, 60000)

    it.if(fs.existsSync(dir))(`seats novel lower parts without collisions and preserves nested ownership in ${fontStyle}`, async () => {
      const src = localSource(dir)
      for (const lower of ['木', '口', '心']) {
        const sequence = `⿸耂${lower}`
        await compose(src, sequence, { fontStyle, separate: true })
        const c = new Composer(src.store(), { fontStyle, separate: true }), parts = c.compose(sequence)
        expect(c.collide(parts.slice(0, 1), parts.slice(1), c.face, 256)).toBe(0)
        if (lower === '木' || lower === '口') for (const op of ['⿾', '⿿']) {
          await compose(src, op + sequence, { fontStyle, separate: true })
          const transformed = new Composer(src.store(), { fontStyle, separate: true }).compose(op + sequence)
          const about = [(c.face[0] + c.face[2]) / 2, (c.face[1] + c.face[3]) / 2]
          const expected = parts.map(p => ({ ...p, flips: [{ x: true, y: op === '⿿', about }] }))
          const mask = group => fill(groupRings(group), 256, [-100, -200, 1100, 1000])
          expect(mask(transformed)).toEqual(mask(expected))
          expect(c.collide(transformed.slice(0, 1), transformed.slice(1), c.face, 256)).toBe(0)
        }
      }
      for (const sequence of ['⿰口⿸耂木', '⿱艹⿱耂木', '⿱耂⿰口木', '⿱耂⿱日一', '⿱⿸耂丶日']) {
        const drawing = await compose(src, sequence, { fontStyle, separate: true })
        const leaves = await sketch(src, sequence, { fontStyle })
        expect(groupParts(drawing.parts, leaves)).toHaveLength(leaves.length)
        expect(drawing.d).not.toMatch(/NaN|Infinity/)
      }
    }, 30000)
  }

  it.if(fs.existsSync(fangsongDir))('cuts native Fangsong 耂 from 考 and honours donor exclusion', async () => {
    const src = createSource(async name => {
      const p = path.join(fangsongDir, name)
      if (!fs.existsSync(p)) return null
      const buf = fs.readFileSync(p)
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    })
    const drawn = await compose(src, '⿸耂木', { fontStyle: 'fangsong' })
    expect(drawn.origins[0]).toBe('host 考')
    expect(drawn.origins).not.toContain('glyph 土')
    const excluded = await compose(src, '⿸耂木', { fontStyle: 'fangsong', exclude: ['考'] })
    expect(excluded.origins).toContain('glyph 土')
    // Single-stroke lower parts (一, 丶 in CHISE ⿱⿸耂丶日) and dense lower parts (龜) keep natural height.
    await compose(src, '⿱耂一', { fontStyle: 'fangsong' })
    await compose(src, '⿱耂龜', { fontStyle: 'fangsong' })
    const c = new Composer(src.store(), { fontStyle: 'fangsong' })
    const bar = c.compose('⿱耂一').at(-1).target
    expect(bar[3] - bar[1]).toBeLessThan(200)
    const turtle = c.compose('⿱耂龜').at(-1).target
    expect(turtle[3] - turtle[1]).toBeGreaterThan(480)
  })
})
