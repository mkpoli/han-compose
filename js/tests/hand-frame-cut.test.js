import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

const hosts = ['左', '詼'].map(h => ({ h, op: '⿸', i: 0, b: [0, 0, 10, 10], k: [0], v: 1 }))
const composer = fontStyle => new Composer({ manifest: { constants, spelled: [] }, layout: null, rec: () => null, hosts: () => hosts, places: () => [], pending: () => false, missing: new Set() }, { fontStyle })

test('Regular takes no 𠂇 from 詼, which joins a dot of 火 to it', () => {
  expect(composer('regular').hostsOf('𠂇', '⿸0').map(h => h.h)).toEqual(['左'])
  expect(composer('woodblock').hostsOf('𠂇', '⿸0').map(h => h.h)).toEqual(['左', '詼'])
})
