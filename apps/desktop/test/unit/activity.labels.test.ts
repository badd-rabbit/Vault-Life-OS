import { describe, expect, it } from 'vitest'
import {
  getActivityEventIcon,
  getActivityEventTypeLabel,
  getActivityItemIcon,
  getActivityItemLabel,
  getActivityLabel
} from '../../src/renderer/src/features/activity/activity-labels'
import type { AuditEventDto } from '../../src/shared/ipc/contracts'

function ev(overrides: Partial<AuditEventDto>): AuditEventDto {
  return {
    id: 'evt-1',
    eventType: 'settings',
    result: 'success',
    createdAt: '2026-12-02T00:00:00.000Z',
    ...overrides
  }
}

describe('activity labels (P8-T2 / D-025)', () => {
  it('maps key shipped actions to readable labels', () => {
    expect(getActivityLabel(ev({ eventType: 'export', result: 'success', metadata: { formatVersion: 1, itemCount: 2, encrypted: true } })).primary).toBe('Encrypted backup export')
    expect(getActivityLabel(ev({ eventType: 'export', result: 'failure', metadata: { format: 'csv_plaintext', encrypted: false, reason: 'reauth_required' } })).primary).toBe('CSV plaintext export failed')
    expect(getActivityLabel(ev({ eventType: 'import', result: 'success', metadata: { format: 'csv_plaintext', phase: 'preview' } })).primary).toBe('CSV import preview')
    expect(getActivityLabel(ev({ eventType: 'import', result: 'success', metadata: { format: 'csv_plaintext', phase: 'commit' } })).primary).toBe('CSV import committed')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'reset_vault', phase: 'pre_reset' } })).primary).toBe('Vault reset (pre-reset)')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'failure', metadata: { action: 'reset_vault', reason: 'reauth_required' } })).primary).toBe('Vault reset failed')
    expect(getActivityLabel(ev({ eventType: 'recovery', result: 'success', metadata: { action: 'generate' } })).primary).toBe('Recovery code generated')
    expect(getActivityLabel(ev({ eventType: 'recovery', result: 'success', metadata: { action: 'regenerate' } })).primary).toBe('Recovery code regenerated')
    expect(getActivityLabel(ev({ eventType: 'recovery', result: 'success', metadata: { action: 'use' } })).primary).toBe('Recovery code used')
    expect(getActivityLabel(ev({ eventType: 'recovery', result: 'failure', metadata: { action: 'use', reason: 'invalid_code' } })).primary).toBe('Recovery code used failed')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'master_password_change' } })).primary).toBe('Master password change')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'failure', metadata: { action: 'master_password_change', reason: 'reauth_required' } })).primary).toBe('Master password change failed')
  })

  it('maps common settings/profile/auth/copy actions to readable labels', () => {
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'biometric_enroll' } })).primary).toBe('Biometric unlock enabled')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'biometric_disable' } })).primary).toBe('Biometric unlock disabled')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'profile_avatar_set' } })).primary).toBe('Profile avatar updated')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'profile_display_name_set' } })).primary).toBe('Profile display name updated')
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'set', setting: 'appearance.theme' } })).primary).toBe('Setting updated')
    expect(getActivityLabel(ev({ eventType: 'copy', result: 'success', metadata: { source: 'generator' } })).primary).toBe('Generated password copied')
    expect(getActivityLabel(ev({ eventType: 'unlock', result: 'success', metadata: { method: 'biometric' } })).primary).toBe('Vault unlocked with biometrics')
    expect(getActivityLabel(ev({ eventType: 'lock', result: 'success' })).primary).toBe('Vault locked')
  })

  it('maps CRUD/favorite/move actions with safe context', () => {
    expect(getActivityLabel(ev({ eventType: 'create', result: 'success', itemType: 'password' })).primary).toBe('Created')
    expect(getActivityLabel(ev({ eventType: 'update', result: 'failure', itemType: 'folder:notes' })).primary).toBe('Updated failed')
    expect(getActivityLabel(ev({ eventType: 'delete', result: 'success', itemType: 'task' })).primary).toBe('Deleted')
    expect(getActivityLabel(ev({ eventType: 'favorite', result: 'success', itemType: 'password', metadata: { isFavorite: true } })).primary).toBe('Added to favorites')
    expect(getActivityLabel(ev({ eventType: 'favorite', result: 'success', itemType: 'password', metadata: { isFavorite: false } })).primary).toBe('Removed from favorites')
    expect(getActivityLabel(ev({ eventType: 'move', result: 'success', itemType: 'password' })).primary).toBe('Moved')
  })

  it('falls back safely for unknown actions/metadata', () => {
    expect(getActivityLabel(ev({ eventType: 'settings', result: 'failure', metadata: { action: 'some_future_action' } })).primary).toBe('Settings failed')
    expect(getActivityLabel(ev({ eventType: 'recovery', result: 'success', metadata: { action: 'unknown' } })).primary).toBe('Recovery')
    expect(getActivityEventTypeLabel('import')).toBe('Imported')
  })

  it('does not interpolate arbitrary metadata values into primary label (D-025)', () => {
    const label = getActivityLabel(
      ev({
        eventType: 'settings',
        result: 'success',
        metadata: { action: 'set', setting: 'super.secret.path', password: 'hunter2' }
      })
    )
    expect(label.primary).toBe('Setting updated')
    expect(label.primary).not.toContain('super.secret.path')
    expect(label.primary).not.toContain('hunter2')
    expect(JSON.stringify(label)).not.toContain('hunter2')
  })
})

describe('activity icons and safe item labels (P8-T3 / D-025)', () => {
  it('maps known item types to readable safe labels', () => {
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'password' }))).toBe('Password')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'secure_note' }))).toBe('Secure note')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'payment_card' }))).toBe('Payment card')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'identity' }))).toBe('Identity')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'folder:notes' }))).toBe('Notes folder')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'task' }))).toBe('Task')
    expect(getActivityItemLabel(ev({ eventType: 'create', itemType: 'income' }))).toBe('Income record')
  })

  it('falls back to safe module labels for module-level events', () => {
    expect(getActivityItemLabel(ev({ eventType: 'export', result: 'success', metadata: { encrypted: true } }))).toBe('Encrypted backup')
    expect(getActivityItemLabel(ev({ eventType: 'import', result: 'success', metadata: { phase: 'commit' } }))).toBe('CSV import')
    expect(getActivityItemLabel(ev({ eventType: 'recovery', result: 'success', metadata: { action: 'use' } }))).toBe('Recovery')
    expect(getActivityItemLabel(ev({ eventType: 'settings', result: 'success', metadata: { action: 'set' } }))).toBe('Settings')
    expect(getActivityItemLabel(ev({ eventType: 'lock', result: 'success' }))).toBe('Vault')
  })

  it('does not echo unknown raw itemType as trusted label (D-025 safe fallback)', () => {
    const label = getActivityItemLabel(ev({ eventType: 'create', itemType: 'secret_internal_type' }))
    expect(label).toBeNull()
  })

  it('returns icon components for event and item mappings', () => {
    const EventIcon = getActivityEventIcon('create')
    const ItemIcon = getActivityItemIcon(ev({ eventType: 'create', itemType: 'password' }))
    expect(EventIcon).toBeDefined()
    expect(ItemIcon).toBeDefined()
    // lucide-react icons are renderable components (functions/forwardRef objects)
    expect(['function', 'object']).toContain(typeof EventIcon)
    expect(['function', 'object']).toContain(typeof ItemIcon)
  })
})
