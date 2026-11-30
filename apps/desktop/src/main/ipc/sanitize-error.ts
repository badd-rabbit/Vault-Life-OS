import { ZodError } from 'zod'

const SAFE_ERROR_MESSAGES = new Set([
  'REAUTH_REQUIRED',
  'FIELD_NOT_ALLOWED',
  'Vault item not found',
  'Vault is locked',
  'Vault not initialized',
  'Vault already initialized',
  'Invalid master password',
  'Master password must be at least 8 characters',
  'Export passphrase must be at least 8 characters',
  'Export passphrases do not match',
  'Invalid export file',
  'Unsupported export format',
  'Unsupported export encryption',
  'Invalid export payload',
  'Biometric service unavailable',
  'Biometric unlock is not enrolled',
  'Biometric unlock is not supported',
  'Invalid vault key'
])

export function sanitizeIpcError(err: unknown): Error {
  if (err instanceof ZodError) {
    return new Error('INVALID_REQUEST')
  }
  if (err instanceof Error) {
    if (SAFE_ERROR_MESSAGES.has(err.message)) return new Error(err.message)
    // Allow known safe biometric capability reason messages that are static/user-safe.
    if (err.message.startsWith('Biometric ')) return new Error(err.message)
  }
  return new Error('INTERNAL_ERROR')
}
