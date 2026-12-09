import { describe, expect, it } from 'bun:test'
import { drawingSvg, emojiPlace } from '../src/drawing-svg.js'
import { hasCustomComponent } from '../src/custom-forms.js'
import { emojiSlots } from '../src/emoji.js'
import { composerPreview } from '../src/index.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { traitsOf } from '../src/source.js'
import { tokens } from '../src/tokens.js'
import { descriptionEnd, emojiChain, parseDescription } from '../src/tree.js'
import { character, files, records, shards } from './fixtures/small-export.js'

class FakeWorker {
  posted = []
  postMessage(message) {
    this.posted.push(message)
    const slot = { index: 0, box: [0, 0, 1000, 1000] }
    queueMicrotask(() => {
      this.onmessage({ data: { id: message.id, sketch: [{ index: 0, box: slot.box, empty: true }] } })
      this.onmessage({ data: { id: message.id, drawn: { d: '', slots: [slot] } } })
    })
  }
  terminate() {}
}

describe('an Emoji in a drawing', () => {
  it('stands at finite numbers whatever its box holds', () => {
    for (const item of [{}, { box: [1, 2] }, { box: [1, 'x', 3, 4] }, null]) {
      const place = emojiPlace(item)
      expect([place.x, place.y, place.size].every(Number.isFinite)).toBe(true)
    }
  })
  it('is drawn whatever part it names', () => {
    const svg = drawingSvg({
      d: '',
      parts: [{ d: 'M0 0L1 1Z', leaf: 0 }],
      emoji: [{ text: '😀', box: [0, 0, 9, 9], part: 0 }, { text: '😁', box: [0, 0, 9, 9], part: 0 }, { text: '🙂', box: [0, 0, 9, 9], part: 9 }],
    })
    for (const text of ['😀', '😁', '🙂']) expect(svg).toContain(text)
  })
  it('keeps a valid Emoji in its part\'s turn when another names no part', () => {
    const svg = drawingSvg({
      d: '',
      parts: [{ d: '', leaf: 0 }, { d: 'M0 0L1 1Z', leaf: 1 }],
      emoji: [{ text: '😀', box: [0, 0, 9, 9], part: 0 }, { text: '🙂', box: [0, 0, 9, 9], part: 9 }],
    })
    expect(svg.indexOf('😀')).toBeLessThan(svg.indexOf('<path'))
    expect(svg).toContain('🙂')
    expect(svg.split('😀')).toHaveLength(2)
  })
  it('identifies the car slot after an empty operand and beside another emoji', async () => {
    const worker = new FakeWorker()
    const preview = composerPreview({ base: 'https://example.org/', fontStyle: 'regular', worker: () => worker })
    await preview('⿲⬚⿱車🚗️🛒')
    expect(worker.posted.at(-1).sequence).toBe('⿲⬚⿱車⬚⬚')
    expect(worker.posted.at(-1).carSlots).toEqual([1])
    await preview('⿱車⬚')
    expect(worker.posted.at(-1).carSlots).toBeUndefined()
  })
  it('has a part when nothing else was drawn', async () => {
    const preview = composerPreview({ base: 'http://example.org/', separate: true, worker: () => new FakeWorker() })
    const drawing = await preview('😀')
    expect(drawing.parts).toEqual([{ leaf: 0, origin: 'emoji', box: [0, 0, 1000, 1000], d: '' }])
    expect(drawing.emoji[0].part).toBe(0)
  })
  it('reads and composes an Emoji wrapped in #(...) like a bare Emoji', async () => {
    const shrug = '🤷‍♀️'
    const wrapped = `⿻丨#(${shrug})`
    const bare = `⿻丨${shrug}`
    expect(parseDescription(wrapped)).toEqual({ op: '⿻', parts: ['丨', shrug] })
    expect(descriptionEnd([...`${wrapped}と`])).toBe([...wrapped].length)
    expect(tokens(wrapped)).toEqual([
      { path: [], start: 0, end: wrapped.length, tokenEnd: 1, text: '⿻' },
      { path: [0], start: 1, end: 2, tokenEnd: 2, text: '丨' },
      { path: [1], start: 2, end: wrapped.length, tokenEnd: wrapped.length, text: `#(${shrug})` },
    ])
    expect(hasCustomComponent(wrapped)).toBe(false)
    expect(traitsOf(wrapped).custom).toBe(false)
    expect(traitsOf(`⿾#(${shrug})`).empty).toBe(true)
    expect(traitsOf('⿾#(😀)').custom).toBe(false)
    expect(emojiSlots(wrapped)).toEqual(emojiSlots(bare))
    expect(emojiChain([...'#(-𠃌㇉)'], 0)).toBeNull()
    expect(emojiChain([...'#(木)'], 0)).toBeNull()

    const glyphs = { ...records, 丨: character('丨', [[470, -80, 530, 840]]) }
    const data = { ...files, ...shards('g', Object.entries(glyphs)) }
    const source = createSource(async name => data[name] ? new Blob([data[name]]).arrayBuffer() : null)
    const [drawnWrapped, drawnBare] = await Promise.all([compose(source, wrapped), compose(source, bare)])
    expect(drawnWrapped).toEqual(drawnBare)
    expect(drawnWrapped.slots).toEqual([])
    expect(drawnWrapped.emoji).toHaveLength(1)
    expect(drawnWrapped.emoji[0].text).toBe(shrug)
    expect(drawnWrapped.emoji[0].leaf).toBe(1)
    expect(drawnWrapped.parts.map(p => p.origin)).toEqual(['glyph 丨', 'emoji'])
    expect(drawingSvg(drawnWrapped)).toContain(shrug)

    const leaves = await sketch(source, wrapped)
    expect(leaves.map(leaf => leaf.empty)).toEqual([false, false])

    const behind = await compose(source, `⿻#(${shrug})丨`)
    expect(behind.parts.map(p => p.origin)).toEqual(['emoji', 'glyph 丨'])
    expect(behind.emoji[0].part).toBe(0)
    const behindSvg = drawingSvg(behind)
    expect(behindSvg.indexOf(shrug)).toBeLessThan(behindSvg.indexOf('<path'))

    const bothEmoji = await compose(source, `⿻#(${shrug})#(👩🏽‍💻)`)
    expect(bothEmoji.emoji.map(e => e.text)).toEqual([shrug, '👩🏽‍💻'])
    expect(bothEmoji.parts.map(p => p.leaf)).toEqual([0, 1])
  })
})
