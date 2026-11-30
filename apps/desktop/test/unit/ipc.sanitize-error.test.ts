import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { sanitizeIpcError } from '../../src/main/ipc/sanitize-error'

describe('sanitizeIpcError (T-012)', () => {
  it('passes through allowlisted safe messages', () => {
    expect(sanitizeIpcError(new Error('REAUTH_REQUIRED')).message).toBe('REAUTH_REQUIRED')
    expect(sanitizeIpcError(new Error('Invalid master password')).message).toBe('Invalid master password')
    expect(sanitizeIpcError(new Error('Vault is locked')).message).toBe('Vault is locked')
    expect(sanitizeIpcError(new Error('Export passphrases do not match')).message).toBe('Export passphrases do not match')
  })

  it('maps Zod errors to INVALID_REQUEST', () => {
    const zerr = z.object({ a: z.string() }).safeParse({ a: 1 })
    if (zerr.success) throw new Error('expected failure')
    expect(sanitizeIpcError(zerr.error).message).toBe('INVALID_REQUEST')
  })

  it('maps unknown/internal errors to INTERNAL_ERROR', () => {
    expect(sanitizeIpcError(new Error('SQLITE_CONSTRAINT: /Users/secret/vault.db')).message).toBe('INTERNAL_ERROR')
    expect(sanitizeIpcError(new Error('ENOENT: /home/user/.config/secret')).message).toBe('INTERNAL_ERROR')
    expect(sanitizeIpcError('boom').message).toBe('INTERNAL_ERROR')
  })
})
