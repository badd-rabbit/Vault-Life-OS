import type { VaultItemSummaryDto } from '@shared/ipc/contracts'

const CREDENTIAL_TYPES = new Set(['password_login', 'payment_card', 'identity'])

export function getRecentCredentialSummaries(items: VaultItemSummaryDto[], limit = 5): VaultItemSummaryDto[] {
  return items.filter((item) => CREDENTIAL_TYPES.has(item.type)).slice(0, Math.max(0, limit))
}

export function getPrimaryCopyField(type: VaultItemSummaryDto['type']): string | null {
  if (type === 'password_login') return 'password'
  if (type === 'payment_card') return 'cardNumber'
  if (type === 'identity') return 'idNumber'
  return null
}

export function getPrimaryCopyActionLabel(type: VaultItemSummaryDto['type']): string {
  if (type === 'password_login') return 'Copy password'
  if (type === 'payment_card') return 'Copy card number'
  if (type === 'identity') return 'Copy ID number'
  return 'Copy'
}
