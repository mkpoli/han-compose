// ㇯ of a character and a component or a stroke KanjiVG names in it: the character's own glyph
// without the outlines the export lists for that name (`G.ls`).
import { describe, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'
import { strokesOf } from '../src/subtract.js'

// Three strokes of 兵: a bar, a stem and a dot at the lower right.
const soldier = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [700, 0, 800, 100]])
// The same with the dot run into the foot of the stem.
const joined = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [500, 0, 600, 120]])
const sourceOver = (gone = null, host = soldier) => {
  const record = gone ? { ...host, G: { ...host.G, ls: gone } } : host
  const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: record, 丶: character('丶', [[450, 350, 550, 450]]) })) }
  return createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
}
// Boxes are [x, y, width, height], y down in the drawing's 1000-unit box.
const bottom = part => part.box[1] + part.box[3]

describe('a subtraction KanjiVG names', () => {
  it('draws the glyph without the outlines listed for the name', async () => {
    const whole = await compose(sourceOver({ 丶: [2] }), '兵')
    const less = await compose(sourceOver({ 丶: [2] }), '㇯兵丶')
    expect(less.origins).toEqual(['glyph 兵'])
    expect(less.parts).toHaveLength(1)
    expect(less.approximate ?? []).not.toContain('㇯')
    // The dot was the lowest ink: what is left ends above it, and is fitted to the face again.
    expect(less.d.length).toBeLessThan(whole.d.length)
    expect(less.d).not.toBe(whole.d)
    expect(bottom(less.parts[0])).toBeGreaterThan(900)
  })

  it('comes before a drawing of what is left of the character\'s description', async () => {
    // 兵 described as 三 over 丶, with no cut of 三 in the export: KanjiVG's word is taken, not 三 composed alone.
    const described = { ...soldier, s: '⿱三丶', G: { ...soldier.G, ls: { 丶: [2] } } }
    const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: described, 丶: character('丶', [[450, 350, 550, 450]]) })) }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    expect((await compose(source, '㇯兵丶')).origins).toEqual(['glyph 兵'])
    // Without the list, what is left of the description is composed.
    const plain = { ...files, ...shards('g', Object.entries({ ...records, 兵: { ...soldier, s: '⿱三丶' }, 丶: character('丶', [[450, 350, 550, 450]]) })) }
    const older = createSource(async name => plain[name] === undefined ? null : new Uint8Array(Buffer.from(plain[name])).buffer)
    expect((await compose(older, '㇯兵丶')).origins).not.toEqual(['glyph 兵'])
  })

  it('cuts the ink where the export lists no such name, and says so', async () => {
    for (const source of [sourceOver(null, joined), sourceOver({ 丨: [1] }, joined)]) {
      const drawn = await compose(source, '㇯兵丶')
      expect(drawn.origins).toEqual(['glyph 兵'])
      expect([drawn.cut, drawn.subtractions?.map(at => at.sequence)]).toEqual(['', ['㇯兵丶']])
      expect(drawn.approximate).toContain('㇯')
    }
  })

  it('leaves it whole where the named outlines are all of the glyph, though a piece stands free', async () => {
    expect((await compose(sourceOver({ 丶: [0, 1, 2] }), '㇯兵丶')).approximate).toContain('㇯')
  })

  it('takes out the one free piece shaped as the operand where the export lists no name', async () => {
    const drawn = await compose(sourceOver(), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵'])
    expect(drawn.cut ?? '').toBe('')
    expect(drawn.approximate ?? []).not.toContain('㇯')
    expect(drawn.d).toBe((await compose(sourceOver({ 丶: [2] }), '㇯兵丶')).d)
  })

  it('takes the last of two free pieces shaped as it is, and says so', async () => {
    const pair = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [700, 0, 800, 100], [200, 0, 300, 100]])
    const bar = character('兵', [[100, 400, 900, 460], [470, 100, 530, 820], [600, 0, 900, 60]])
    for (const host of [pair, bar]) {
      const drawn = await compose(sourceOver(null, host), '㇯兵丶')
      expect(drawn.origins).toEqual(['glyph 兵'])
      expect([drawn.cut, drawn.subtractions?.map(at => at.sequence)]).toEqual(['', ['㇯兵丶']])
      expect(drawn.approximate).toContain('㇯')
    }
  })

  it('takes no free piece out of a character whose description does not hold the operand', async () => {
    const drawn = await compose(sourceOver(null, { ...soldier, s: '⿱三木' }), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵'])
    expect(drawn.subtractions.map(at => at.sequence)).toEqual(['㇯兵丶'])
    expect(drawn.approximate).toContain('㇯')
  })

  describe('of a 艹 the export does not name', () => {
    // 兵 as a bar and a stem standing below whatever 艹 it is given.
    const body = [[100, 300, 900, 360], [470, 0, 530, 500]]
    const over = host => {
      const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: host, 艹: character('艹', [[100, 400, 900, 460], [300, 250, 360, 650], [640, 250, 700, 650]]) })) }
      return createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    }
    const outline = points => ['M' + 'L'.repeat(points.length - 1),
      Buffer.from(Int16Array.from(points.flat().map(v => v * 4)).buffer).toString('base64'),
      Buffer.from(new Int16Array(points.length * 2).buffer).toString('base64')]
    const traced = (boxes, ...outlines) => {
      const host = character('兵', [...boxes, [40, 636, 960, 836]])
      return { ...host, G: { ...host.G, p: [...host.G.p.slice(0, -1), ...outlines.map(outline)] } }
    }
    // A cross of one contour, its foot at `foot`.
    const cross = (left, right, stem, foot) => [[stem, foot], [stem + 64, foot], [stem + 64, 712], [right, 712], [right, 737],
      [stem + 64, 737], [stem + 64, 836], [stem, 836], [stem, 737], [left, 737], [left, 712], [stem, 712]]

    it('takes out a bar and two uprights, and two crosses', async () => {
      const joined = [[60, 690, 940, 757], [293, 605, 366, 836], [632, 605, 705, 836]]
      const split = [[43, 712, 484, 737], [300, 640, 364, 836], [516, 712, 957, 737], [636, 640, 700, 836]]
      for (const taken of ['艹', '⺿']) for (const grass of [joined, split]) {
        const drawn = await compose(over(character('兵', [...body, ...grass])), `㇯兵${taken}`)
        expect(drawn.origins).toEqual(['glyph 兵'])
        expect(drawn.approximate ?? []).not.toContain('㇯')
        expect(drawn.d.match(/M/g)).toHaveLength((await compose(over(character('兵', body)), '兵')).d.match(/M/g).length)
      }
    })

    it('parts a cross from the stroke its foot runs into', async () => {
      // The left cross and the bar below it are one contour.
      const fused = [...cross(43, 484, 300, 560).slice(1), [300, 560], [100, 560], [100, 500], [900, 500], [900, 560]]
      const drawn = await compose(over(traced([[470, 0, 530, 450]], fused, cross(516, 957, 636, 590))), '㇯兵艹')
      expect(drawn.origins).toEqual(['glyph 兵'])
      expect(drawn.approximate ?? []).not.toContain('㇯')
      // What is left is the stem and the bar the foot ran into, as they are drawn alone.
      expect(drawn.d.match(/M/g)).toHaveLength(2)
      const rest = [[300, 560], [100, 560], [100, 500], [900, 500], [900, 560], [364, 560]]
      const { d } = await compose(over(traced([[470, 0, 530, 450]], rest)), '兵')
      const box = path => { const n = path.match(/-?[\d.]+/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2); return [Math.min(...xs), Math.max(...xs), Math.max(...ys) - Math.min(...ys)] }
      expect(box(drawn.d)[2] / (box(drawn.d)[1] - box(drawn.d)[0])).toBeCloseTo(box(d)[2] / (box(d)[1] - box(d)[0]), 2)
    })

    describe('whose feet run into other strokes', () => {
      const shape = d => {
        const n = d.match(/-?[\d.]+/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2)
        return [d.match(/M/g).length, ((Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs))).toFixed(2)]
      }
      const leaves = async (grown, rest) => {
        const drawn = await compose(over(traced([], ...grown)), '㇯兵艹')
        expect(drawn.approximate ?? []).not.toContain('㇯')
        expect(shape(drawn.d)).toEqual(shape((await compose(over(traced([], ...rest)), '兵')).d))
      }
      it('parts both crosses of one outline', () => leaves(
        [[[100, 500], [900, 500], [900, 560], [700, 560], [700, 712], [957, 712], [957, 737], [700, 737], [700, 836], [636, 836], [636, 737],
          [516, 737], [516, 712], [636, 712], [636, 560], [364, 560], [364, 712], [484, 712], [484, 737], [364, 737], [364, 836], [300, 836],
          [300, 737], [43, 737], [43, 712], [300, 712], [300, 560], [100, 560]]],
        [[[100, 560], [100, 500], [900, 500], [900, 560]]]))
      it('opens the counter between the feet', () => leaves(
        [[[100, 100], [900, 100], [900, 600], [705, 600], [705, 700], [940, 700], [940, 760], [705, 760], [705, 836], [632, 836], [632, 760],
          [366, 760], [366, 836], [293, 836], [293, 760], [60, 760], [60, 700], [293, 700], [293, 600], [100, 600]],
        [[366, 600], [366, 700], [632, 700], [632, 600]], [[150, 150], [150, 550], [850, 550], [850, 150]]],
        [[[100, 100], [900, 100], [900, 600], [100, 600]], [[150, 150], [150, 550], [850, 550], [850, 150]]]))
      it('finds corners at the implied points of a curve', async () => {
        const host = traced([], [[100, 100], [900, 100], [900, 600], [705, 600], [705, 700], [940, 700], [940, 760], [705, 760], [705, 836], [632, 836], [632, 760],
          [366, 760], [366, 836], [293, 836], [293, 760], [60, 760], [60, 700], [293, 700], [293, 600], [100, 600]])
        // The counter as control points alone, two at each corner.
        const [, light, delta] = outline([[366, 600], [366, 700], [632, 700], [632, 600]].flatMap(p => [p, p]))
        host.G.p.push(['Q8*', light, delta])
        expect((await compose(over(host), '㇯兵艹')).approximate ?? []).not.toContain('㇯')
      })
      it('parts a cross larger than what it stands on', () => leaves(
        [[...cross(43, 484, 300, 560).slice(1), [300, 560], [100, 560], [100, 540], [900, 540], [900, 560]], cross(516, 957, 636, 590)],
        [[[100, 560], [100, 540], [900, 540], [900, 560]]]))
      it('parts feet whose necks share a corner, whichever way the outline runs', async () => {
        const left = [[300, 100], [364, 100], [364, 540], [900, 540], [900, 600], [364, 600], [364, 712], [484, 712], [484, 737], [364, 737], [364, 836],
          [300, 836], [300, 737], [43, 737], [43, 712], [300, 712], [300, 600]]
        const right = cross(516, 957, 636, 610)
        for (const way of [points => points, points => points.toReversed()]) {
          expect((await compose(over(traced([], way(left), way(right))), '㇯兵艹')).approximate ?? []).not.toContain('㇯')
        }
      })
      it('gives up soon on an outline of many corners', async () => {
        const star = Array.from({ length: 80 }, (_, i) => [0, 1].map(k => Math.round(500 + (i % 2 ? 25 : 40) * (k ? Math.sin(i * Math.PI / 40) : Math.cos(i * Math.PI / 40)))))
        const began = performance.now()
        expect((await compose(over(traced([], star)), '㇯兵艹')).approximate).toContain('㇯')
        expect(performance.now() - began).toBeLessThan(4000)
      })
      it('cuts level across a foot that runs on down one side', () => leaves(
        [[[300, 100], [364, 100], [364, 540], [900, 540], [900, 600], [364, 600], [364, 712], [484, 712], [484, 737], [364, 737], [364, 836],
          [300, 836], [300, 737], [43, 737], [43, 712], [300, 712]], cross(516, 957, 636, 610)],
        [[[300, 100], [364, 100], [364, 540], [900, 540], [900, 600], [300, 600]]]))
    })

    it('stays where there are two of it', async () => {
      const joined = [[60, 690, 940, 757], [293, 605, 366, 836], [632, 605, 705, 836]]
      const split = [[43, 182, 484, 207], [300, 110, 364, 306], [516, 182, 957, 207], [636, 110, 700, 306]]
      const drawn = await compose(over(character('兵', [...joined, [100, 400, 900, 460], ...split])), '㇯兵艹')
      expect(drawn.approximate).toContain('㇯')
    })

    it('is not read into a lone cross or legs below a bar', async () => {
      const lone = [[43, 712, 484, 737], [300, 640, 364, 836]]
      const legs = [[60, 780, 940, 810], [293, 560, 366, 836], [632, 560, 705, 836]]
      for (const other of [lone, legs]) {
        const drawn = await compose(over(character('兵', [...body, ...other])), '㇯兵艹')
        expect(drawn.approximate).toContain('㇯')
      }
    })
  })

  it('takes a free piece out of a counter, which is white', async () => {
    const box = ([l, b, r, t], back) => back ? [[l, b], [l, t], [r, t], [r, b]] : [[l, b], [r, b], [r, t], [l, t]]
    const host = character('兵', [[100, 100, 900, 800], [160, 160, 840, 740], [450, 400, 550, 500]])
    const coded = [box([100, 100, 900, 800]), box([160, 160, 840, 740], true), box([450, 400, 550, 500])]
      .map(points => ['MLLL', Buffer.from(Int16Array.from(points.flat().map(v => v * 4)).buffer).toString('base64'), Buffer.from(new Int16Array(8).buffer).toString('base64')])
    const drawn = await compose(sourceOver(null, { ...host, G: { ...host.G, p: coded } }), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵'])
    expect(drawn.d.match(/M/g)).toHaveLength(2)
  })

  it('reads 乀 as ㇏, and 丶 as ㇏ where that is the right leg of 八', async () => {
    const took = async (ls, sequence = '㇯兵丶') => (await compose(sourceOver(ls, joined), sequence)).subtractions?.map(at => [at.how, at.took])
    const na = await compose(sourceOver({ '㇏': [2] }, joined), '㇯兵乀')
    expect(na.origins).toEqual(['glyph 兵'])
    expect(na.approximate ?? []).not.toContain('㇯')
    expect(na.d).toBe((await compose(sourceOver({ '㇏': [2] }, joined), '㇯兵㇏')).d)
    expect(await took({ '㇏': [2], 八: [1, 2] })).toEqual([['similar', '㇏']])
    // 大 has no 八, the one ㇏ of 菱 is not in its 八, and the dot of 六 is that of 亠.
    for (const ls of [{ '㇏': [2] }, { '㇏': [2], 八: [0, 1] }]) expect((await took(ls))[0][1]).not.toBe('㇏')
    expect(await took({ '㇏': [2], 八: [1, 2], 亠: [0, 1], '㇑': [1] })).toEqual([['similar', '㇑']])
  })

  it('takes the strokes of a part out one by one, the last of several first', async () => {
    const bars = character('兵', [[100, 700, 900, 760], [100, 400, 900, 460], [100, 100, 900, 160], [470, 160, 530, 700]])
    const drawn = await compose(sourceOver({ '㇑': [3] }, bars), '㇯兵二')
    expect(drawn.subtractions).toEqual([{ sequence: '㇯兵二', how: 'similar', took: '一一' }])
    expect([drawn.cut, drawn.origins, drawn.d.match(/M/g).length]).toEqual(['', ['glyph 兵'], 2])
  })

  it('takes several strokes the export numbers, each in a contour of its own', async () => {
    const bars = character('兵', [[100, 700, 900, 760], [100, 400, 900, 460], [100, 100, 900, 160]])
    const lo = Object.fromEntries([0, 1, 2].map(k => [`㇐@${k + 1}`, { u: [0, 1, 2].filter(i => i !== k) }]))
    const drawn = await compose(sourceOver(null, { ...bars, G: { ...bars.G, lo } }), '㇯兵二')
    expect(drawn.subtractions).toEqual([{ sequence: '㇯兵二', how: 'similar', took: '㇐[2]㇐[1]' }])
    expect(drawn.d.match(/M/g)).toHaveLength(1)
  })

  it('reads what is left of a few strokes whichever way they are spelled, and no mirrored stroke', () => {
    expect([strokesOf(['㇯', '二', '㇐']), strokesOf(['⿾', '丿']), strokesOf(['⿱', '一', '一'])]).toEqual([['一'], null, ['一', '一']])
  })

  it('leaves the part out of the description of a character the face has no glyph for', async () => {
    const input = { ...files, ...shards('g', Object.entries({ ...records, 兵: { s: '⿱木丶' }, 丶: character('丶', [[450, 350, 550, 450]]) })) }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const drawn = await compose(source, '㇯兵丶')
    expect([drawn.origins, drawn.subtractions]).toEqual([['glyph 木'], undefined])
  })

  it('reads a subtraction among the strokes to take as what it leaves', async () => {
    const bars = character('兵', [[100, 700, 900, 760], [100, 400, 900, 460], [100, 100, 900, 160]])
    const drawn = await compose(sourceOver(null, bars), '㇯兵㇯二一')
    expect(drawn.d).toBe((await compose(sourceOver(null, bars), '㇯兵一')).d)
  })

  it('takes nothing where an index passes every like stroke, and says so', async () => {
    const source = sourceOver({ 丶: [2] }), drawn = await compose(source, '㇯[9]兵丶')
    expect(drawn.subtractions).toEqual([{ sequence: '㇯[9]兵丶', how: 'none', took: '' }])
    expect(drawn.d).toBe((await compose(source, '兵')).d)
  })

  it('leaves a frame around the stroke as it is', async () => {
    const outline = ([l, b, r, t], back) => back ? [[l, b], [l, t], [r, t], [r, b]] : [[l, b], [r, b], [r, t], [l, t]]
    const code = points => ['MLLL', Buffer.from(Int16Array.from(points.flat().map(v => v * 4)).buffer).toString('base64'), Buffer.from(new Int16Array(8).buffer).toString('base64')]
    const host = character('兵', [[0, 0, 1000, 1000], [80, 80, 920, 920], [300, 300, 700, 380], [300, 600, 700, 680]])
    const p = [outline([0, 0, 1000, 1000]), outline([80, 80, 920, 920], true), outline([300, 300, 700, 380]), outline([300, 600, 700, 680])].map(code)
    const drawn = await compose(sourceOver(null, { ...host, G: { ...host.G, p } }), '㇯兵一')
    expect(drawn.d.match(/M/g)).toHaveLength(3)
  })

  it('cuts a stroke out of ink drawn as one contour, with nothing left to mask', async () => {
    // A cross in one contour: its bar goes, its stem stays whole.
    const cross = [[100, 420], [100, 480], [470, 480], [470, 820], [530, 820], [530, 480], [900, 480], [900, 420], [530, 420], [530, 100], [470, 100], [470, 420]]
    const host = character('兵', [[100, 100, 900, 820]])
    const p = [['M' + 'L'.repeat(cross.length - 1), Buffer.from(Int16Array.from(cross.flat().map(v => v * 4)).buffer).toString('base64'), Buffer.from(new Int16Array(cross.length * 2).buffer).toString('base64')]]
    const drawn = await compose(sourceOver(null, { ...host, G: { ...host.G, p } }), '㇯兵一')
    expect([drawn.cut, drawn.subtractions.map(at => at.how)]).toEqual(['', ['cut']])
    const xs = [...drawn.d.matchAll(/[ML](-?[\d.]+) /g)].map(at => Number(at[1]))
    // The stem is 70 wide; a crumb of the bar beside it stays under a third of that.
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(110)
  })

  it('draws what is left as one part where the parts are asked for', async () => {
    for (const source of [sourceOver({ 丶: [2] }), sourceOver()]) {
      const whole = await compose(source, '㇯兵丶'), parts = await compose(source, '㇯兵丶', { separate: true })
      expect(parts.origins).toEqual(['glyph 兵'])
      expect(parts.d).toBe(whole.d)
      expect(parts.cut ?? '').toBe('')
    }
  })
  it('numbers the parts beside what is left by the leaves they draw', async () => {
    const leaves = async sequence => (await compose(sourceOver(), sequence, { separate: true })).parts.map(part => part.leaf)
    expect(await leaves('㇯兵丶')).toEqual([0])
    expect(await leaves('⿰㇯兵丶兵')).toEqual([0, 2])
    expect(await leaves('⿰兵㇯兵丶')).toEqual([0, 1])
  })
  it('numbers nothing where several parts are left beside one', async () => {
    const mark = character('丶', [[450, 350, 550, 450]]), part = name => character(name, [[100, 100, 900, 800]])
    const forest = { ...soldier, G: { ...soldier.G, ls: { 丶: [2] } } }
    const input = { ...files, ...shards('g', Object.entries({ ...records, 丶: mark, 木: part('木'), 口: part('口'), 兵: forest, 永: { ...character('永', [[100, 100, 900, 800]]), s: '⿳木口丶' } })) }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const drawn = await compose(source, '⿰㇯永丶㇯兵丶', { separate: true })
    expect(drawn.parts).toHaveLength(3)
    expect(drawn.parts.every(part => part.leaf === undefined)).toBe(true)
  })
  it('lays an emoji over what is left', async () => {
    const drawn = await compose(sourceOver(), '⿻㇯兵丶👩🏽‍💻', { separate: true })
    expect(drawn.parts.map(part => [part.origin, part.leaf])).toEqual([['glyph 兵', 0], ['emoji', 2]])
  })

  it('takes nothing where every outline would go', async () => {
    const drawn = await compose(sourceOver({ 丶: [0, 1, 2] }, joined), '㇯兵丶')
    expect(drawn.origins).toEqual(['glyph 兵'])
    expect(drawn.subtractions.map(at => at.sequence)).toEqual(['㇯兵丶'])
  })

  it('reads precomputed overlapping cuts from G.lo with untouched indices, aliases and 1-based indices', async () => {
    const cutGlyph = character('切', [[100, 400, 900, 460]])
    const lo = {
      '㇔': { u: [1], b: cutGlyph.G.b, p: cutGlyph.G.p },
      '丶': '㇔',
      '㇐@1': { u: [1, 2] },
      '一@1': '㇐@1',
    }
    const record = { ...soldier, G: { ...soldier.G, lo } }
    const input = {
      ...files,
      ...shards('g', Object.entries({
        ...records,
        兵: record,
        丶: character('丶', [[450, 350, 550, 450]]),
        一: character('一', [[100, 400, 900, 460]]),
      })),
    }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)

    // Unindexed lookup via alias (`丶` -> `㇔`) combines untouched contour 1 with cut contour `p`,
    // preserving the host glyph's frame.
    const cut = await compose(source, '㇯兵丶')
    expect(cut.origins).toEqual(['glyph 兵'])
    expect(cut.approximate ?? []).not.toContain('㇯')
    expect(cut.d).toBeTruthy()

    // 1-based indexed lookup via alias (`一@1` -> `㇐@1`) uses contour-only `u: [1, 2]`.
    const indexed = await compose(source, '㇯[0]兵一')
    expect(indexed.origins).toEqual(['glyph 兵'])
    expect(indexed.approximate ?? []).not.toContain('㇯')
    expect(indexed.d).toBeTruthy()

    // An index with no such stroke leaves the character whole.
    const missing = await compose(source, '㇯[1]兵一')
    expect(missing.approximate).toContain('㇯')
  })

  it('counts only matching strokes and takes the last one before consulting the IDS', async () => {
    const lo = { '㇐@1': { u: [1, 2] }, '㇐@2': { u: [0, 1] } }
    const source = sourceOver(null, { ...soldier, s: '⿱一十', G: { ...soldier.G, lo } })
    const first = (await compose(sourceOver({ 一: [0] }), '㇯兵一')).d
    const last = (await compose(sourceOver({ 一: [2] }), '㇯兵一')).d
    expect(first).not.toBe(last)
    for (const note of ['[0]', '[首]']) expect((await compose(source, `㇯${note}兵一`)).d).toBe(first)
    for (const note of ['', '[1]', '[末]']) expect((await compose(source, `㇯${note}兵一`)).d).toBe(last)
  })

  it('preserves gaps in the numbered cuts even when a default cut exists', async () => {
    const lo = { '一@2': { u: [0, 1] }, '一': '一@2' }
    const source = sourceOver(null, { ...soldier, s: '⿱一十', G: { ...soldier.G, lo } })
    const whole = await compose(source, '兵')
    for (const note of ['[0]', '[首]', '[2]', '[-1]']) {
      const sequence = `㇯${note}兵一`
      const drawn = await compose(source, sequence)
      expect(drawn.d).toBe(whole.d)
      expect(drawn.subtractions).toEqual([{ sequence, how: 'none', took: '' }])
    }
    expect((await compose(source, '㇯[1]兵一')).d).not.toBe(whole.d)
  })

  it('retains an explicit zero as selection descends into a component', async () => {
    const bars = [[100, 700, 900, 760], [100, 400, 900, 460], [100, 100, 900, 160]]
    const day = character('日', bars)
    const lo = { '一@1': { u: [0, 2] }, '一@2': { u: [0, 1] } }
    const input = { ...files, ...shards('g', Object.entries({
      ...records, 一: character('一', [bars[1]]), 兵: { ...soldier, s: '⿱日一' }, 日: { ...day, s: '⿴囗一', G: { ...day.G, lo } },
    })) }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const draw = async key => (await compose(source, key, { layout: 'composed' })).d
    expect(await draw('㇯[0]兵一')).toBe(await draw('⿱㇯[0]日一一'))
    expect(await draw('㇯[0]兵一')).not.toBe(await draw('⿱㇯日一一'))
  })

  it('never promotes an earlier stroke when the final cut failed', async () => {
    const lo = { '一@1': { u: [1, 2] }, '一@2': null }
    const source = sourceOver(null, { ...soldier, G: { ...soldier.G, lo } })
    const whole = (await compose(source, '兵')).d
    expect((await compose(source, '㇯[0]兵一')).d).not.toBe(whole)
    for (const note of ['', '[1]', '[末]']) expect((await compose(source, `㇯${note}兵一`)).d).toBe(whole)
  })

  it('numbers the strokes that remain after each subtraction', async () => {
    const bars = character('兵', [[100, 700, 900, 760], [100, 400, 900, 460], [100, 100, 900, 160]])
    const lo = Object.fromEntries([0, 1, 2].map(k => [`一@${k + 1}`, { u: [0, 1, 2].filter(i => i !== k) }]))
    const source = sourceOver(null, { ...bars, G: { ...bars.G, lo } })
    for (const [sequence, gone] of [['㇯㇯兵一一', [1, 2]], ['㇯[0]㇯兵一一', [0, 2]], ['㇯[0]㇯[0]兵一一', [0, 1]]]) {
      expect((await compose(source, sequence)).d).toBe((await compose(sourceOver({ 一: gone }, bars), '㇯兵一')).d)
    }
  })

  it('resolves 乀 through canonical ㇏ in G.ls even when an export aliased 乀 to 丿', async () => {
    // Mirrors pre-fix exports of 夫/未/末 where `ls['㇏']` names the right-falling stroke
    // while `ls['乀']` was aliased to `ls['丿']` via cjkvi-variants radical-variant.
    const fu = character('夫', [
      [150, 620, 850, 680], // 0: upper 一
      [100, 420, 900, 480], // 1: lower 一
      [200, 80, 520, 850],  // 2: 丿
      [520, 80, 880, 450],  // 3: ㇏ (right-falling)
    ])
    const record = { ...fu, G: { ...fu.G, ls: { '㇏': [3], '㇒': [2], '丿': [2], '乀': [2] } } }
    const input = {
      ...files,
      ...shards('g', Object.entries({
        ...records,
        夫: record,
        乀: character('乀', [[520, 80, 880, 450]]),
        '㇏': character('㇏', [[520, 80, 880, 450]]),
        丿: character('丿', [[200, 80, 520, 850]]),
      })),
    }
    const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
    const byNa = await compose(source, '㇯夫乀')
    const byStroke = await compose(source, '㇯夫㇏')
    const byPie = await compose(source, '㇯夫丿')
    expect(byNa.origins).toEqual(['glyph 夫'])
    expect(byNa.approximate ?? []).not.toContain('㇯')
    expect(byNa.d).toBe(byStroke.d)
    expect(byNa.d).not.toBe(byPie.d)

    // Clean synthetic record with only `ls['乀']` (no `ls['㇏']` and no matching `ls['丿']`) still works.
    const synthetic = { ...fu, G: { ...fu.G, ls: { '乀': [3] } } }
    const synInput = { ...files, ...shards('g', Object.entries({ ...records, 夫: synthetic, 乀: character('乀', [[520, 80, 880, 450]]) })) }
    const synSource = createSource(async name => synInput[name] === undefined ? null : new Uint8Array(Buffer.from(synInput[name])).buffer)
    const synDrawn = await compose(synSource, '㇯夫乀')
    expect(synDrawn.origins).toEqual(['glyph 夫'])
    expect(synDrawn.approximate ?? []).not.toContain('㇯')
    expect(synDrawn.d).toBe(byStroke.d)

    // Poisoned pre-fix record (`ls['乀'] === ls['丿']` with no `ls['㇏']`, e.g. 千/册) must not drop `丿`.
    const poisoned = { ...fu, G: { ...fu.G, ls: { '丿': [2], '乀': [2] } } }
    const poiInput = { ...files, ...shards('g', Object.entries({ ...records, 夫: poisoned, 乀: character('乀', [[520, 80, 880, 450]]) })) }
    const poiSource = createSource(async name => poiInput[name] === undefined ? null : new Uint8Array(Buffer.from(poiInput[name])).buffer)
    const poiDrawn = await compose(poiSource, '㇯夫乀')
    expect(poiDrawn.d).not.toBe(byPie.d)
  })
})
