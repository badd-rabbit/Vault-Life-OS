import { describe, expect, it } from 'vitest'
import { getPasswordStrength } from '../../src/renderer/src/features/generator/password-strength'

describe('password strength (P7-T3)', () => {
  it('returns clear non-color-only labels', () => {
    expect(getPasswordStrength('')).toEqual({ label: 'Too weak', score: 0 })
    expect(getPasswordStrength('abc').label).toBe('Too weak')
    expect(getPasswordStrength('abcdefgh').label).toBe('Weak')
    expect(getPasswordStrength('Abcdefgh1234').label).toBe('Strong')
    expect(getPasswordStrength('Abcdefgh1234!@#$').label).toBe('Very strong')
  })

  it('is deterministic and rewards length/variety', () => {
    const short = getPasswordStrength('Aa1!')
    const longer = getPasswordStrength('Aa1!Aa1!Aa1!Aa1!')
    expect(longer.score).toBeGreaterThan(short.score)
  })
})
