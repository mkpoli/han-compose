import { afterEach, expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { Composer } from '../src/compose.js'
import { files, records, shards } from './fixtures/small-export.js'

const predict = Composer.prototype.predict
afterEach(() => { Composer.prototype.predict = predict })

/** The box of the last part as shares of the box of the part before it: 永 in its 門. */
const seat = parts => {
  const [[x, y, width, height], inner] = parts.slice(-2).map(p => p.box)
  return [(inner[0] - x) / width, (inner[1] - y) / height, inner[2] / width, inner[3] / height]
}

it('seats a part in 門, 门 and 鬥 inside a larger character as it does where the gate stands alone', async () => {
  // The layout sets the part low and wide, where the plain shares set it in the middle.
  Composer.prototype.predict = function (op, children) {
    return op === '⿵' ? [this.face.slice(), [150, -60, 850, 400]] : predict.call(this, op, children)
  }
  const glyphs = { ...records, 門: records.口, 门: records.口, 鬥: records.口 }
  const input = { ...files, ...shards('g', Object.entries(glyphs)) }
  const source = createSource(async key => input[key] === undefined ? null : Uint8Array.from(Buffer.from(input[key])).buffer)
  for (const gate of ['門', '门', '鬥']) {
    const alone = seat((await compose(source, `⿵${gate}永`)).parts)
    for (const larger of [`⿰扌⿵${gate}永`, `⿱木⿵${gate}永`]) {
      const parts = (await compose(source, larger)).parts
      expect(parts.length).toBe(3)
      seat(parts).forEach((edge, k) => expect(Math.abs(edge - alone[k])).toBeLessThan(0.05))
    }
  }
})
