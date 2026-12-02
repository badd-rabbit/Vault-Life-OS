import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from '../../src/main/services/auth/auth-service'

const tempDirs: string[] = []
const fastKdf = { m: 1024, t: 1, p: 1, dkLen: 32 }

function makePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-auth-reset-'))
  tempDirs.push(dir)
  return {
    dir,
    dbPath: path.join(dir, 'vault.db'),
    metaPath: path.join(dir, 'vault.meta.json'),
    biometricKeyPath: path.join(dir, 'biometric.key.json'),
    profileDir: path.join(dir, 'profile', 'avatars')
  }
}

function mkAuth(
  paths: ReturnType<typeof makePaths>,
  opts?: {
    activity?: { append: ReturnType<typeof vi.fn>; bind: ReturnType<typeof vi.fn>; unbind: ReturnType<typeof vi.fn> }
    biometrics?: { isEnrolled: ReturnType<typeof vi.fn>; disable: ReturnType<typeof vi.fn> }
  }
) {
  return new AuthService({
    dbPath: paths.dbPath,
    metaPath: paths.metaPath,
    biometricKeyPath: paths.biometricKeyPath,
    profileDir: paths.profileDir,
    kdfParamOverrides: fastKdf,
    reauthWindowMs: 60_000,
    activity: opts?.activity as unknown as ConstructorParameters<typeof AuthService>[0]['activity'],
    biometrics: opts?.biometrics as unknown as ConstructorParameters<typeof AuthService>[0]['biometrics']
  })
}

afterEach(() => {
  vi.useRealTimers()
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('AuthService resetVault (P7-T10 / D-030)', () => {
  it('rejects invalid confirmation', async () => {
    const paths = makePaths()
    const auth = mkAuth(paths)
    auth.setup({ masterPassword: 'correct horse battery staple' })
    await expect(auth.resetVault('reset vault')).rejects.toThrow('INVALID_CONFIRMATION')
    expect(auth.isInitialized()).toBe(true)
    auth.lock()
  })

  it('requires recent re-auth', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const paths = makePaths()
    const auth = mkAuth(paths)
    auth.setup({ masterPassword: 'correct horse battery staple' })
    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))

    await expect(auth.resetVault('RESET VAULT')).rejects.toThrow(/REAUTH_REQUIRED/)
    expect(auth.isInitialized()).toBe(true)
    expect(fs.existsSync(paths.metaPath)).toBe(true)
    auth.lock()
  })

  it('resets vault: deletes known targets, clears memory, returns to uninitialized setup state', async () => {
    const paths = makePaths()
    const activity = { append: vi.fn(async () => null), bind: vi.fn(), unbind: vi.fn() }
    const biometrics = { isEnrolled: vi.fn(() => true), disable: vi.fn() }
    const auth = mkAuth(paths, { activity, biometrics })

    auth.setup({ masterPassword: 'correct horse battery staple' })
    fs.mkdirSync(paths.profileDir, { recursive: true })
    fs.writeFileSync(path.join(paths.profileDir, 'avatar.png'), Buffer.from('png'))
    fs.writeFileSync(paths.biometricKeyPath, '{"version":1}')
    fs.writeFileSync(`${paths.dbPath}-wal`, 'wal')
    fs.writeFileSync(`${paths.dbPath}-shm`, 'shm')
    fs.writeFileSync(`${paths.metaPath}.tmp`, '{}')

    await auth.resetVault('RESET VAULT')

    expect(auth.isInitialized()).toBe(false)
    expect(auth.isUnlocked()).toBe(false)
    expect(fs.existsSync(paths.dbPath)).toBe(false)
    expect(fs.existsSync(`${paths.dbPath}-wal`)).toBe(false)
    expect(fs.existsSync(`${paths.dbPath}-shm`)).toBe(false)
    expect(fs.existsSync(paths.metaPath)).toBe(false)
    expect(fs.existsSync(`${paths.metaPath}.tmp`)).toBe(false)
    expect(fs.existsSync(paths.biometricKeyPath)).toBe(false)
    expect(fs.existsSync(paths.profileDir)).toBe(false)

    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'settings',
        result: 'success',
        metadata: expect.objectContaining({ action: 'reset_vault', phase: 'pre_reset' })
      })
    )
    const auditCall = activity.append.mock.calls.find(
      (c: unknown[]) => (c[0] as { metadata?: { action?: string } } | undefined)?.metadata?.action === 'reset_vault'
    )?.[0]
    expect(JSON.stringify(auditCall)).not.toContain(paths.dbPath)
    expect(JSON.stringify(auditCall)).not.toContain('masterPassword')

    auth.setup({ masterPassword: 'new master password 123' })
    expect(auth.isInitialized()).toBe(true)
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('does not delete arbitrary paths outside known targets', async () => {
    const paths = makePaths()
    const auth = mkAuth(paths)
    auth.setup({ masterPassword: 'correct horse battery staple' })
    const outside = path.join(paths.dir, 'should-remain.txt')
    fs.writeFileSync(outside, 'keep')

    await auth.resetVault('RESET VAULT')

    expect(fs.existsSync(outside)).toBe(true)
  })

  it('audits invalid confirmation and reauth-required failures as metadata-only settings actions (P7-T11)', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const paths = makePaths()
    const activity = { append: vi.fn(async () => null), bind: vi.fn(), unbind: vi.fn() }
    const auth = mkAuth(paths, { activity })
    auth.setup({ masterPassword: 'correct horse battery staple' })

    await expect(auth.resetVault('nope')).rejects.toThrow('INVALID_CONFIRMATION')

    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    await expect(auth.resetVault('RESET VAULT')).rejects.toThrow(/REAUTH_REQUIRED/)

    const failures = activity.append.mock.calls
      .map((c: unknown[]) => c[0] as { eventType: string; result: string; metadata?: Record<string, unknown> })
      .filter((e) => e.eventType === 'settings' && e.result === 'failure' && e.metadata?.action === 'reset_vault')
    expect(failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ metadata: expect.objectContaining({ reason: 'invalid_confirmation' }) }),
        expect.objectContaining({ metadata: expect.objectContaining({ reason: 'reauth_required' }) })
      ])
    )
    expect(JSON.stringify(failures)).not.toContain(paths.dbPath)
    auth.lock()
  })
})
