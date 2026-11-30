import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from '../../src/main/services/auth/auth-service'

const tempDirs: string[] = []
const fastKdf = { m: 1024, t: 1, p: 1, dkLen: 32 }

function makePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-auth-'))
  tempDirs.push(dir)
  return {
    dir,
    dbPath: path.join(dir, 'vault.db'),
    metaPath: path.join(dir, 'vault.meta.json')
  }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('AuthService', () => {
  it('sets up vault and stores wrapped metadata without raw password', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath })

    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })

    expect(auth.isInitialized()).toBe(true)
    expect(auth.isUnlocked()).toBe(true)
    expect(fs.existsSync(metaPath)).toBe(true)

    const metaRaw = fs.readFileSync(metaPath, 'utf8')
    expect(metaRaw).not.toContain('correct horse battery staple')
    const meta = JSON.parse(metaRaw)
    expect(meta.kdf.type).toBe('argon2id')
    expect(meta.wrappedVek.nonceB64).toBeTruthy()

    auth.lock()
  })

  it('unlocks with correct password and rejects wrong password', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    auth.lock()

    expect(auth.isUnlocked()).toBe(false)
    expect(() => auth.unlock('wrong-password')).toThrow(/Invalid master password/)
    expect(auth.isUnlocked()).toBe(false)

    auth.unlock('correct horse battery staple')
    expect(auth.isUnlocked()).toBe(true)
    auth.lock()
  })

  it('lock clears unlocked state', () => {
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    expect(auth.getUnlockedAt()).toBeTruthy()
    auth.lock()
    expect(auth.isUnlocked()).toBe(false)
    expect(auth.getUnlockedAt()).toBeNull()
    expect(() => auth.getDb()).toThrow(/locked/)
  })

  it('reauth succeeds with correct password and refreshes recent reauth', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    expect(auth.hasRecentReauth()).toBe(false)
    expect(() => auth.reauth('wrong-password')).toThrow(/Invalid master password/)
    auth.reauth('correct horse battery staple')
    expect(auth.hasRecentReauth()).toBe(true)
    auth.lock()
    vi.useRealTimers()
  })

  it('requireRecentReauth throws when window expired', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T00:00:00Z'))
    const { dbPath, metaPath } = makePaths()
    const auth = new AuthService({ dbPath, metaPath, reauthWindowMs: 60_000 })
    auth.setup({ masterPassword: 'correct horse battery staple', kdfOverrides: fastKdf })
    expect(() => auth.requireRecentReauth()).not.toThrow()
    vi.setSystemTime(new Date('2026-11-27T00:02:00Z'))
    expect(() => auth.requireRecentReauth()).toThrow(/REAUTH_REQUIRED/)
    auth.lock()
    vi.useRealTimers()
  })
})
