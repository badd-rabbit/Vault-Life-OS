import { describe, expect, it } from 'vitest'
import { vaultCreateRequestSchema } from '../../src/shared/ipc/contracts'
import { SENSITIVE_FIELD_ALLOWLIST, validatePayloadForType } from '../../src/shared/domain/vault-schemas'

describe('vault payload schemas (D-012)', () => {
  it('accepts valid password_login payload', () => {
    const parsed = vaultCreateRequestSchema.parse({
      type: 'password_login',
      title: 'Example',
      sensitivePayload: { website: 'a', url: 'b', username: 'u', password: 'p', notes: 'n' }
    })
    expect(parsed.type).toBe('password_login')
  })

  it('rejects unknown keys in payload', () => {
    expect(() =>
      vaultCreateRequestSchema.parse({
        type: 'secure_note',
        title: 'Note',
        sensitivePayload: { noteBody: 'x', extra: 'nope' }
      })
    ).toThrow()
  })

  it('rejects unknown keys via validatePayloadForType', () => {
    expect(() => validatePayloadForType('payment_card', { subtype: 'payment_card', cardNumber: '1', hacker: 'x' })).toThrow()
  })

  it('defines sensitive field allowlists for all types', () => {
    expect(SENSITIVE_FIELD_ALLOWLIST.password_login).toContain('password')
    expect(SENSITIVE_FIELD_ALLOWLIST.secure_note).toContain('noteBody')
    expect(SENSITIVE_FIELD_ALLOWLIST.payment_card).toContain('cvv')
    expect(SENSITIVE_FIELD_ALLOWLIST.identity).toContain('idNumber')
  })
})
