import { randomBytes } from 'node:crypto'

const RECOVERY_BYTES = 16 // 128 bits
const GROUP_SIZE = 4

export function generateRecoveryCode(): string {
  const raw = randomBytes(RECOVERY_BYTES).toString('hex').toUpperCase()
  return formatRecoveryCode(raw)
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
}

export function formatRecoveryCode(normalizedHex: string): string {
  const clean = normalizeRecoveryCode(normalizedHex)
  const groups: string[] = []
  for (let i = 0; i < clean.length; i += GROUP_SIZE) {
    groups.push(clean.slice(i, i + GROUP_SIZE))
  }
  return groups.join('-')
}

export function isValidRecoveryCodeFormat(code: string): boolean {
  const normalized = normalizeRecoveryCode(code)
  return /^[A-F0-9]{32}$/.test(normalized)
}
