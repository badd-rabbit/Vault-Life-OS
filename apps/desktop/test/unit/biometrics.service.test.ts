import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BiometricsService, type BiometricDeps } from '../../src/main/services/biometrics/biometrics-service'

const tempDirs: string[] = []

function makeKeyPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-bio-'))
  tempDirs.push(dir)
  return path.join(dir, 'biometric.key.json')
}

function makeDeps(overrides: Partial<BiometricDeps> = {}): BiometricDeps {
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

describe('BiometricsService', () => {
  it('reports linux unsupported in v1 (D-014)', () => {
    const svc = new BiometricsService({ keyPath: makeKeyPath(), deps: makeDeps({ platform: 'linux' }) })
    const cap = svc.getCapability()
    expect(cap.supported).toBe(false)
    expect(cap.platform).toBe('linux')
    expect(cap.reason).toMatch(/Linux/i)
  })

  it('reports unsupported when secure storage unavailable', () => {
    const svc = new BiometricsService({
      keyPath: makeKeyPath(),
      deps: makeDeps({ isEncryptionAvailable: () => false })
    })
    expect(svc.getCapability().supported).toBe(false)
  })

  it('reports macOS supported when Touch ID and secure storage available', () => {
    const svc = new BiometricsService({ keyPath: makeKeyPath(), deps: makeDeps() })
    expect(svc.getCapability()).toEqual({ supported: true, platform: 'macos' })
  })

  it('enrolls, reports status, and unlocks VEK with biometric prompt', async () => {
    const keyPath = makeKeyPath()
    const promptTouchID = vi.fn(async () => {})
    const svc = new BiometricsService({ keyPath, deps: makeDeps({ promptTouchID }) })
    const vek = Buffer.alloc(32, 7)

    svc.enroll(vek)
    expect(svc.isEnrolled()).toBe(true)
    expect(svc.getEnrollmentStatus().enrolled).toBe(true)

    const unlocked = await svc.unlockVekWithBiometric('Unlock')
    expect(promptTouchID).toHaveBeenCalledWith('Unlock')
    expect(unlocked.equals(vek)).toBe(true)
  })

  it('disable removes enrolled key material', () => {
    const keyPath = makeKeyPath()
    const svc = new BiometricsService({ keyPath, deps: makeDeps() })
    svc.enroll(Buffer.alloc(32, 1))
    expect(svc.isEnrolled()).toBe(true)
    svc.disable()
    expect(svc.isEnrolled()).toBe(false)
    expect(fs.existsSync(keyPath)).toBe(false)
  })

  it('does not enroll when unsupported', () => {
    const svc = new BiometricsService({ keyPath: makeKeyPath(), deps: makeDeps({ platform: 'linux' }) })
    expect(() => svc.enroll(Buffer.alloc(32, 1))).toThrow(/not supported/i)
  })
})
