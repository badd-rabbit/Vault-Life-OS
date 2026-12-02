import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IconService, normalizeWebsiteHost } from '../../src/main/services/icons/icon-service'

const tempDirs: string[] = []
const originalFetch = globalThis.fetch

function makeDeps(enabled = false, cacheDir?: string) {
  const dir = cacheDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-icons-'))
  if (!cacheDir) tempDirs.push(dir)
  const settings = {
    get: vi.fn(async (key: string) => (key === 'security.faviconFetchEnabled' ? enabled : false))
  }
  const vault = {
    getDecryptedForExport: vi.fn(async () => null)
  }
  const svc = new IconService({
    settings: settings as unknown as ConstructorParameters<typeof IconService>[0]['settings'],
    vault: vault as unknown as ConstructorParameters<typeof IconService>[0]['vault'],
    cacheDir: dir
  })
  return { dir, settings, vault, svc }
}

beforeEach(() => {
  globalThis.fetch = vi.fn() as unknown as typeof fetch
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('normalizeWebsiteHost', () => {
  it('normalizes urls and bare domains to hostname', () => {
    expect(normalizeWebsiteHost('https://Example.com/path?q=1')).toBe('example.com')
    expect(normalizeWebsiteHost('example.com')).toBe('example.com')
    expect(normalizeWebsiteHost('http://example.com')).toBe('example.com')
  })

  it('rejects unsafe/invalid hosts', () => {
    expect(normalizeWebsiteHost('')).toBeNull()
    expect(normalizeWebsiteHost('javascript:alert(1)')).toBeNull()
    expect(normalizeWebsiteHost('https://localhost/icon')).toBeNull()
    expect(normalizeWebsiteHost('https://127.0.0.1')).toBeNull()
    expect(normalizeWebsiteHost('https://192.168.1.1')).toBeNull()
  })
})

describe('IconService (P8-T6 / D-027)', () => {
  it('returns disabled and does not fetch when setting is off', async () => {
    const { svc } = makeDeps(false)
    const res = await svc.getForWebsite('https://example.com')
    expect(res).toEqual({ ok: false, reason: 'disabled' })
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('fetches https icon, caches it, and returns data URL', async () => {
    const { svc, dir } = makeDeps(true)
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
    ;(globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }))

    const res1 = await svc.getForWebsite('https://example.com/login')
    expect(res1.ok).toBe(true)
    if (res1.ok) {
      expect(res1.mimeType).toBe('image/png')
      expect(res1.cached).toBe(false)
      expect(res1.dataUrl.startsWith('data:image/png;base64,')).toBe(true)
    }
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(fs.readdirSync(dir).some((f) => f.endsWith('.json'))).toBe(true)

    const res2 = await svc.getForWebsite('example.com')
    expect(res2.ok).toBe(true)
    if (res2.ok) expect(res2.cached).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  it('rejects non-https redirect targets', async () => {
    const { svc } = makeDeps(true)
    ;(globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Response(null, { status: 302, headers: { location: 'http://evil.com/icon.ico' } }))
    const res = await svc.getForWebsite('https://example.com')
    expect(res.ok).toBe(false)
  })

  it('clearCache removes cached entries', async () => {
    const { svc, dir } = makeDeps(true)
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
    ;(globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }))
    await svc.getForWebsite('https://example.com')
    const cleared = await svc.clearCache()
    expect(cleared.clearedEntries).toBeGreaterThanOrEqual(1)
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).length).toBe(0)
  })

  it('getForVaultItem returns disabled when off and does not read vault', async () => {
    const { svc, vault } = makeDeps(false)
    const id = '11111111-1111-4111-8111-111111111111'
    const res = await svc.getForVaultItem(id)
    expect(res).toEqual({ ok: false, reason: 'disabled' })
    expect(vault.getDecryptedForExport).not.toHaveBeenCalled()
  })

  it('getForVaultItem extracts website from password_login payload', async () => {
    const { svc, vault } = makeDeps(true)
    const id = '11111111-1111-4111-8111-111111111111'
    vault.getDecryptedForExport.mockResolvedValue({
      id, type: 'password_login', title: 't', tags: [], folderId: null, isFavorite: false,
      createdAt: '', updatedAt: '', payloadVersion: 1, sensitivePayload: { website: 'example.com', username: 'u', password: 'p' }
    })
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
    ;(globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }))
    const res = await svc.getForVaultItem(id)
    expect(res.ok).toBe(true)
  })
})
