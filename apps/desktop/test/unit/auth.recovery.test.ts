import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from '../../src/main/services/auth/auth-service'

const tempDirs: string[] = []
const fastKdf = { m: 1024, t: 1, p: 1, dkLen: 32 }

function makePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-auth-recovery-'))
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

describe('AuthService recovery (P7-T6 / D-030)', () => {
  it('reports recovery status and generates recovery code with re-auth', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    expect(auth.getRecoveryStatus()).toEqual({ configured: false, createdAt: null, updatedAt: null })

    const { recoveryCode } = auth.generateRecoveryCode()
    expect(recoveryCode).toMatch(/^[A-F0-9]{4}(-[A-F0-9]{4}){7}$/)

    const status = auth.getRecoveryStatus()
    expect(status.configured).toBe(true)
    expect(status.createdAt).toBeTruthy()
    expect(status.updatedAt).toBeTruthy()

    const metaRaw = fs.readFileSync(metaPath, 'utf8')
    expect(metaRaw).not.toContain(recoveryCode)
    expect(metaRaw).not.toContain(recoveryCode.replace(/-/g, ''))
    const meta = JSON.parse(metaRaw)
    expect(meta.recovery.wrappedVek).toBeTruthy()
    expect(meta.recovery.kdf).toBeTruthy()

    auth.lock()
  })

  it('requires recent re-auth for generate/regenerate', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    expect(() => auth.generateRecoveryCode()).toThrow(/REAUTH_REQUIRED/)

    auth.reauth('correct horse battery staple')
    expect(() => auth.generateRecoveryCode()).not.toThrow()
    auth.lock()
  })

  it('regenerate invalidates old recovery code', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    const first = auth.generateRecoveryCode().recoveryCode
    const second = auth.generateRecoveryCode().recoveryCode
    expect(second).not.toBe(first)
    auth.lock()

    expect(() => auth.useRecoveryCode(first, 'new-master-password-123')).toThrow(/Recovery failed|temporarily unavailable/i)
    expect(auth.isUnlocked()).toBe(false)

    auth.useRecoveryCode(second, 'new-master-password-123')
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('uses recovery code to set new master password and unlocks (Q3=A), invalidates recovery (Q4=A), clears biometric (Q5=A)', () => {
    const { dbPath, metaPath } = makePaths()
    const biometrics = {
      isEnrolled: vi.fn(() => true),
      disable: vi.fn()
    }
    const auth = new AuthService({
      dbPath,
      metaPath,
      kdfParamOverrides: fastKdf,
      reauthWindowMs: 60_000,
      biometrics: biometrics as unknown as ConstructorParameters<typeof AuthService>[0]['biometrics']
    })
    auth.setup({ masterPassword: 'correct horse battery staple' })
    const { recoveryCode } = auth.generateRecoveryCode()
    auth.lock()

    auth.useRecoveryCode(recoveryCode, 'new-master-password-123')

    expect(auth.isUnlocked()).toBe(true)
    expect(auth.getRecoveryStatus().configured).toBe(false)
    expect(biometrics.disable).toHaveBeenCalledTimes(1)

    auth.lock()
    expect(() => auth.unlock('correct horse battery staple')).toThrow(/Invalid master password/)
    auth.unlock('new-master-password-123')
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('rejects invalid recovery code with generic error and does not unlock', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, kdfParamOverrides: fastKdf, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple' })
    auth.generateRecoveryCode()
    auth.lock()

    expect(() => auth.useRecoveryCode('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111', 'new-master-password-123')).toThrow(
      /Recovery failed/
    )
    expect(auth.isUnlocked()).toBe(false)
  })

  it('rate limits recovery failures and records metadata-only audit (Q2=A)', () => {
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
    auth.generateRecoveryCode()
    auth.lock()

    for (let i = 0; i < 5; i++) {
      expect(() => auth.useRecoveryCode('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111', 'new-master-password-123')).toThrow(
        /Recovery failed/
      )
    }
    expect(() => auth.useRecoveryCode('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111', 'new-master-password-123')).toThrow(
      /temporarily unavailable/i
    )

    const recoveryFailures = events.filter((e) => e.eventType === 'recovery' && e.result === 'failure')
    expect(recoveryFailures.length).toBeGreaterThanOrEqual(6)
    const serialized = JSON.stringify(recoveryFailures)
    expect(serialized).not.toContain('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111')
    expect(serialized).not.toContain('new-master-password-123')

    // After cooldown expires, attempts allowed again (still fail with wrong code)
    vi.setSystemTime(new Date('2026-11-27T00:16:00Z'))
    expect(() => auth.useRecoveryCode('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111', 'new-master-password-123')).toThrow(
      /Recovery failed/
    )
  })

  it('audits reauth-required generate/regenerate failure as metadata-only recovery action (P7-T11)', () => {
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

    expect(() => auth.generateRecoveryCode()).toThrow(/REAUTH_REQUIRED/)

    const failures = events.filter(
      (e) =>
        e.eventType === 'recovery' &&
        e.result === 'failure' &&
        (e.metadata as Record<string, unknown> | undefined)?.reason === 'reauth_required'
    )
    expect(failures.length).toBe(1)
    expect((failures[0].metadata as Record<string, unknown>).action).toBe('generate')
    expect(JSON.stringify(failures)).not.toContain('correct horse battery staple')
    auth.lock()
  })
})
