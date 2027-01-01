import { describe, expect, test } from 'vitest'
import { Composer } from '../src/compose.js'

describe('IVS overlay teacher fallback', () => {
  test('falls back to base character hosts for two IVS operands, deduplicates teachers, and bypasses ink mismatch on base match', () => {
    const c = Object.create(Composer.prototype)
    c.C = { OVERLAY_HOSTS: 10, OVERLAY_INK: 2.0 }
    c.excluded = () => false
    // Deliberately unequal ink so teacher is kept only because variantBase matches.
    c.ink = key => (key.includes('\u{E0100}') ? 100 : 10)
    const host0 = { h: '出', d: 0, r: 0, op: '⿻', ok: ['山'], fr: [0, 0, 1000, 1000] }
    const host1 = { h: '出', d: 0, r: 0, op: '⿻', ok: ['屮'], fr: [0, 0, 1000, 1000] }
    c.hostsOf = (key, slotName) => {
      if (key === '屮' && slotName === '⿻0') return [host0]
      if (key === '山' && slotName === '⿻1') return [host1]
      return []
    }
    const teachers = c.overlayTeachers(['屮\u{E0100}', '山\u{E0100}'])
    expect(teachers.map(t => t.ch)).toEqual(['出'])
    expect(teachers[0].written).toEqual(['屮', '山'])
  })
})
