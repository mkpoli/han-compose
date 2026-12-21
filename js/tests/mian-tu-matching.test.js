import { expect, test } from 'bun:test'
import { Composer, parseTree as parse } from '../src/compose.js'
import { mianTuBase } from '../src/mian-tu-form.js'
import { arity } from '../src/tree.js'

const parseTree = text => parse(text, arity)

const undotted = [
  '𭀠',
  '⿱𠂉⿸⿻口丿乚',
  '⿱𠂉⿸⿻丿口乚',
  '⿸⿱𠂉⿻口丿乚',
  '⿸⿱𠂉⿻丿口乚',
  '⿻⿸𫡏乚口',
  '⿻口⿸𫡏乚',
  '⿻⿸⿱𠂉丿乚口',
  '⿻口⿸⿱𠂉丿乚',
  '⿱𠂉⿻⿸丿乚口',
  '⿱𠂉⿻口⿸丿乚',
]
const dotted = ['𭀣', ...undotted.map(body => `⿷${body}丶`), '⿱𠂉⿷⿸⿻口丿乚丶']

test('recognizes encoded, associated, expanded and dotted family spellings', () => {
  for (const text of undotted) expect(mianTuBase(parseTree(text))).toBe('免')
  for (const text of dotted) expect(mianTuBase(parseTree(text))).toBe('兔')
})

test('leaves other heads, tails and marked subtrees to their own composition', () => {
  for (const text of ['免', '兔', '𭀥', '⿷𭀠厶', '⿷𭀣丶', '⿱⺈⿸⿻口丿乚', '⿻⿸𫡏乚日']) {
    expect(mianTuBase(parseTree(text))).toBeNull()
  }
  const markEach = tree => {
    if (!Array.isArray(tree)) return
    const note = tree.note
    tree.note = { test: true }
    expect(mianTuBase(current)).toBeNull()
    if (note === undefined) delete tree.note
    else tree.note = note
    tree.slice(1).forEach(markEach)
  }
  let current
  for (const text of [...undotted, ...dotted]) {
    current = parseTree(text)
    markEach(current)
  }
})

test('encoded and expanded operands share the same learned shape proxy', () => {
  const context = {
    face: [0, 0, 1000, 1000],
    constructed: () => null,
    ruleOn: () => true,
    excluded: () => false,
  }
  for (const [base, spellings] of [['免', undotted], ['兔', dotted]]) {
    for (const text of spellings) {
      expect(Composer.prototype.shapeProxy.call(context, parseTree(text))).toBe(base)
    }
  }
  for (const excluded of ['𭀠', '免', '𠂉']) {
    expect(Composer.prototype.shapeProxy.call({ ...context, excluded: key => key === excluded }, '𭀠')).toBeNull()
  }
})
