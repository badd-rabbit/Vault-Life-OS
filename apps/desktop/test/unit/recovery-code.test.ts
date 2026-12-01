import { describe, expect, it } from 'vitest'
import {
  generateRecoveryCode,
  normalizeRecoveryCode,
  formatRecoveryCode,
  isValidRecoveryCodeFormat
} from '../../src/main/services/auth/recovery-code'

describe('recovery-code (P7-T6)', () => {
  it('generates a non-empty formatted recovery code', () => {
    const code = generateRecoveryCode()
    expect(typeof code).toBe('string')
    expect(code.length).toBeGreaterThan(0)
    expect(code).toMatch(/^[A-Z0-9-]+$/)
  })

  it('generates codes with sufficient entropy and stable format', () => {
    const code = generateRecoveryCode()
    const normalized = normalizeRecoveryCode(code)
    expect(normalized).toMatch(/^[A-F0-9]{32}$/)
    expect(formatRecoveryCode(normalized)).toBe(code)
  })

  it('generates unique codes', () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateRecoveryCode()))
    expect(codes.size).toBe(20)
  })

  it('normalizes dashes/spaces/case', () => {
    expect(normalizeRecoveryCode('abcd-ef01-2345-6789-abcd-ef01-2345-6789')).toBe(
      'ABCDEF0123456789ABCDEF0123456789'
    )
    expect(normalizeRecoveryCode('abcd ef01 2345 6789 abcd ef01 2345 6789')).toBe(
      'ABCDEF0123456789ABCDEF0123456789'
    )
  })

  it('validates format', () => {
    const code = generateRecoveryCode()
    expect(isValidRecoveryCodeFormat(code)).toBe(true)
    expect(isValidRecoveryCodeFormat('')).toBe(false)
    expect(isValidRecoveryCodeFormat('short')).toBe(false)
    expect(isValidRecoveryCodeFormat('ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ')).toBe(false)
  })
})
