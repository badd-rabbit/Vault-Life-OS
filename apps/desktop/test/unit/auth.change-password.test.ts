import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from '../../src/main/services/auth/auth-service'

const tempDirs: string[] = []
const fastKdf = { m: 1024, t: 1, p: 1, dkLen: 32 }

function makePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-auth-change-pw-'))
  tempDirs.push(dir)
  return {
    dir,
    dbPath: path.join(dir, 'vault.db'),
    metaPath: path.join(dir, 'vault.meta.json')
  }
}

afterEach(() => {
  vi.useRealTimers()
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('AuthService.changeMasterPassword (P7-T7 / D-030)', () => {
  it('changes master password, preserves unlock, rejects old password, accepts new password', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    auth.changeMasterPassword('correct horse battery staple', 'new-master-password-123')
    expect(auth.isUnlocked()).toBe(true)

    auth.lock()
    expect(() => auth.unlock('correct horse battery staple')).toThrow(/Invalid master password/)
    auth.unlock('new-master-password-123')
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('requires recent re-auth and unlocked vault', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    expect(() => auth.changeMasterPassword('correct horse battery staple', 'new-master-password-123')).toThrow(
      /REAUTH_REQUIRED/
    )

    auth.reauth('correct horse battery staple')
    expect(() => auth.changeMasterPassword('correct horse battery staple', 'new-master-password-123')).not.toThrow()
    auth.lock()
  })

  it('rejects wrong current password and does not change password', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    expect(() => auth.changeMasterPassword('wrong-password', 'new-master-password-123')).toThrow(/Invalid master password/)
    auth.lock()
    auth.unlock('correct horse battery staple')
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('rejects same-as-current new password (Q2=A)', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    expect(() => auth.changeMasterPassword('correct horse battery staple', 'correct horse battery staple')).toThrow(
      /different/i
    )
    auth.lock()
  })

  it('keeps recovery valid and biometric enrolled (Q1=A, Q4=A), emits metadata-only audit (Q5=A)', () => {
    const { dbPath, metaPath } = makePaths()
    const events: Array<Record<string, unknown>> = []
    const activity = {
      bind: vi.fn(),
      unbind: vi.fn(),
      append: vi.fn(async (evt: Record<string, unknown>) => {
        events.push(evt)
      })
    }
    const biometrics = {
      isEnrolled: vi.fn(() => true),
      disable: vi.fn()
    }
    const auth = new AuthService({
      dbPath,
      metaPath,
      kdfParamOverrides: fastKdf,
      reauthWindowMs: 60_000,
      activity: activity as unknown as ConstructorParameters<typeof AuthService>[0]['activity'],
      biometrics: biometrics as unknown as ConstructorParameters<typeof AuthService>[0]['biometrics']
    })
    auth.setup({ masterPassword: 'correct horse battery staple' })
    const { recoveryCode } = auth.generateRecoveryCode()

    auth.changeMasterPassword('correct horse battery staple', 'new-master-password-123')

    expect(biometrics.disable).not.toHaveBeenCalled()
    expect(auth.getRecoveryStatus().configured).toBe(true)

    auth.lock()
    auth.useRecoveryCode(recoveryCode, 'after-recovery-password-123')
    expect(auth.isUnlocked()).toBe(true)

    const changeEvents = events.filter(
      (e) => e.eventType === 'settings' && (e.metadata as Record<string, unknown> | undefined)?.action === 'master_password_change'
    )
    expect(changeEvents.length).toBeGreaterThanOrEqual(1)
    expect(JSON.stringify(changeEvents)).not.toContain('correct horse battery staple')
    expect(JSON.stringify(changeEvents)).not.toContain('new-master-password-123')

    auth.lock()
  })

  it('audits reauth-required failure as metadata-only settings action (P7-T11)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const { dbPath, metaPath } = makePaths()
    const events: Array<Record<string, unknown>> = []
    const activity = {
      bind: vi.fn(),
      unbind: vi.fn(),
      append: vi.fn(async (evt: Record<string, unknown>) => {
        events.push(evt)
      })
    }
    const auth = new AuthService({
      dbPath,
      metaPath,
      kdfParamOverrides: fastKdf,
      reauthWindowMs: 60_000,
      activity: activity as unknown as ConstructorParameters<typeof AuthService>[0]['activity']
    })
    auth.setup({ masterPassword: 'correct horse battery staple' })
    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))

    expect(() => auth.changeMasterPassword('correct horse battery staple', 'new-master-password-123')).toThrow(/REAUTH_REQUIRED/)

    const failures = events.filter(
      (e) =>
        e.eventType === 'settings' &&
        e.result === 'failure' &&
        (e.metadata as Record<string, unknown> | undefined)?.action === 'master_password_change' &&
        (e.metadata as Record<string, unknown> | undefined)?.reason === 'reauth_required'
    )
    expect(failures.length).toBe(1)
    expect(JSON.stringify(failures)).not.toContain('correct horse battery staple')
    expect(JSON.stringify(failures)).not.toContain('new-master-password-123')
    auth.lock()
  })
})
