// 丆 over a part with a level bar at the top is one component with the short sweep of 百 and 面.
import { describe, expect, test } from 'bun:test'
import { joinDingTop } from '../src/ding-top.js'
import { componentParts, yieldsForm } from '../src/component-forms.js'
import { keyOf, mapOperands, parseTree } from '../src/compose.js'

const arity = (/** @type {string} */ op) => '⿲⿳'.includes(op) ? 3 : '⿰⿱'.includes(op) ? 2 : 0
const STYLES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']
const joined = text => keyOf(joinDingTop(parseTree(text, arity), mapOperands, node => ['⿰亻⿱⿳丆且八儿', '⿳丆且分', '⿱一⿱丆皿', '⿱一⿳丆且分'].includes(keyOf(node))))

describe('丆 over a level bar', () => {
  test.each([
    ['⿳宀丆皿', '⿱宀⿱丆皿'], ['⿱⿱宀丆皿', '⿱宀⿱丆皿'], ['⿱⿱宀⿱丆皿一', '⿱⿱宀⿱丆皿一'], ['⿱丆⿱皿一', '⿱⿱丆皿一'],
    ['⿰木⿱⿱宀丆皿', '⿰木⿱宀⿱丆皿'], ['⿳⿱一⿱丆皿丆皿', '⿱⿱一⿱丆皿⿱丆皿'], ['⿳⿱一⿳丆且分丆皿', '⿱⿱一⿳丆且分⿱丆皿'], ['⿳丆⿱皿丆日', '⿱⿱丆皿⿱丆日'], ['⿱一⿳丆且分', '⿱一⿳丆且分'], ['⿱丆皿', '⿱丆皿'], ['⿳宀丆木', '⿳宀丆木'], ['⿱⿱宀丆日', '⿱宀⿱丆日'], ['⿰亻⿱⿳丆且八儿', '⿰亻⿱⿳丆且八儿'],
  ])('%s is read as %s', (text, expected) => expect(joined(text)).toBe(expected))

  test('a form gives way where a character it is cut from is excluded', () => {
    const without = (/** @type {string} */ char) => (/** @type {string} */ donor) => donor === char
    expect(yieldsForm('⿱丆皿', 'fangsong', without('百'))).toBe(true)
    expect(yieldsForm('⿱丆罒', 'fangsong', without('買'))).toBe(true)
    expect(yieldsForm('⿱丆罒', 'sans', without('買'))).toBe(false)
  })

  for (const style of STYLES) test.each([...'皿回巳且旦罒𥃬𦉷日囬貝𦉫'])(`⿱丆%s has a short sweep that stands on the part in ${style}`, below => {
    const [ding, body] = componentParts('⿱丆' + below, undefined, style)
    // Measured against its top line: 0.30 to 0.35 as 百 draws it.
    expect((ding.source[3] - ding.source[1]) / (ding.source[2] - ding.source[0])).toBeLessThan(0.45)
    expect(ding.target[1]).toBeLessThan(body.target[3])
  })
})
