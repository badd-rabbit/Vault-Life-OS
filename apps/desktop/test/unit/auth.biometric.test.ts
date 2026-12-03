import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from '../../src/main/services/auth/auth-service'
import { BiometricsService, type BiometricDeps } from '../../src/main/services/biometrics/biometrics-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'

const tempDirs: string[] = []
const fastKdf = { m: 1024, t: 1, p: 1, dkLen: 32 }

function makePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-auth-bio-'))
  tempDirs.push(dir)
  return {
    dbPath: path.join(dir, 'vault.db'),
    metaPath: path.join(dir, 'vault.meta.json'),
    biometricKeyPath: path.join(dir, 'biometric.key.json')
  }
}

function makeBioDeps(overrides: Partial<BiometricDeps> = {}): BiometricDeps {
  const store = new Map<string, string>()
  return {
    platform: 'darwin',
    isEncryptionAvailable: () => true,
    encryptString: (plainText: string) => {
      const enc = Buffer.from(`enc:${plainText}`, 'utf8')
      store.set(enc.toString('base64'), plainText)
      return enc
    },
    decryptString: (encrypted: Buffer) => {
      const plain = store.get(encrypted.toString('base64'))
      if (!plain) throw new Error('decrypt failed')
      return plain
    },
    canPromptTouchID: () => true,
    promptTouchID: vi.fn(async () => {}),
    ...overrides
  }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('AuthService biometrics (D-010/D-016)', () => {
  it('enrolls and unlocks with biometric', async () => {
    const paths = makePaths()
    const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: makeBioDeps() })
    const auth = new AuthService({ ...paths, biometrics })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })

    await auth.enrollBiometric()
    expect(biometrics.isEnrolled()).toBe(true)
    auth.lock()
    expect(auth.isUnlocked()).toBe(false)

    await auth.unlockWithBiometric()
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('biometric reauth satisfies recent reauth window', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const paths = makePaths()
    const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: makeBioDeps() })
    const auth = new AuthService({ ...paths, biometrics, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    await auth.enrollBiometric()

    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    expect(auth.hasRecentReauth()).toBe(false)
    await auth.reauthWithBiometric()
    expect(auth.hasRecentReauth()).toBe(true)
    auth.lock()
    vi.useRealTimers()
  })

  it('disable biometric prevents biometric unlock', async () => {
    const paths = makePaths()
    const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: makeBioDeps() })
    const auth = new AuthService({ ...paths, biometrics })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    await auth.enrollBiometric()
    auth.disableBiometric()
    auth.lock()
    await expect(auth.unlockWithBiometric()).rejects.toThrow(/not enrolled/i)
  })

  it('reports linux unsupported status', async () => {
    const paths = makePaths()
    const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: makeBioDeps({ platform: 'linux' }) })
    const auth = new AuthService({ ...paths, biometrics })
    const status = await auth.getBiometricStatus()
    expect(status.supported).toBe(false)
    expect(status.platform).toBe('linux')
  })

  it('audits biometric enroll/disable as settings events (A1/O2)', async () => {
    const paths = makePaths()
    const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: makeBioDeps() })
    const activity = new ActivityService()
    const auth = new AuthService({ ...paths, biometrics, activity })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    await auth.enrollBiometric()
    auth.disableBiometric()
    const events = await activity.listRecent(20)
    const settings = events.filter((e) => e.eventType === 'settings')
    expect(settings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ result: 'success', metadata: expect.objectContaining({ action: 'biometric_disable' }) }),
        expect.objectContaining({ result: 'success', metadata: expect.objectContaining({ action: 'biometric_enroll' }) })
      ])
    )
    auth.lock()
  })
})
