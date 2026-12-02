import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { SettingsService } from '../settings/settings-service'
import type { VaultService } from '../vault/vault-service'

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/webp'
])
const MAX_ICON_BYTES = 128 * 1024
const FETCH_TIMEOUT_MS = 4000
const MAX_REDIRECTS = 3
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000
const MAX_CACHE_ENTRIES = 500

export type IconGetReason = 'disabled' | 'not_found' | 'invalid' | 'fetch_failed' | 'unsupported'

export type IconGetResult =
  | { ok: true; dataUrl: string; mimeType: string; cached: boolean }
  | { ok: false; reason: IconGetReason }

interface CacheEntry {
  host: string
  mimeType: string
  fetchedAt: string
  dataBase64: string
}

export interface IconServiceDeps {
  settings: SettingsService
  vault: VaultService
  cacheDir: string
}

function isPrivateIpv4(hostname: string): boolean {
  const m = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return false
  const parts = m.slice(1).map((n) => Number(n))
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b] = parts
  if (a === 10 || a === 127 || a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().trim()
  if (!h) return true
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (h === '::1' || h === '[::1]') return true
  if (h.startsWith('fe80:') || h.startsWith('[fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true
  if (isPrivateIpv4(h)) return true
  return false
}

export function normalizeWebsiteHost(input: string): string | null {
  if (typeof input !== 'string') return null
  let raw = input.trim()
  if (!raw) return null
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    raw = `https://${raw}`
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const hostname = url.hostname.toLowerCase()
  if (!hostname || isBlockedHostname(hostname)) return null
  if (!/^[a-z0-9.-]+$/.test(hostname)) return null
  if (hostname.length > 255) return null
  return hostname
}

function cacheFilePath(cacheDir: string, host: string): string {
  const hash = crypto.createHash('sha256').update(host).digest('hex')
  return path.join(cacheDir, `${hash}.json`)
}

function ensureCacheDir(cacheDir: string): void {
  fs.mkdirSync(cacheDir, { recursive: true })
}

function readCacheEntry(cacheDir: string, host: string): CacheEntry | null {
  try {
    const p = cacheFilePath(cacheDir, host)
    if (!fs.existsSync(p)) return null
    const raw = fs.readFileSync(p, 'utf8')
    const parsed = JSON.parse(raw) as Partial<CacheEntry>
    if (parsed.host !== host) return null
    if (typeof parsed.mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(parsed.mimeType)) return null
    if (typeof parsed.fetchedAt !== 'string' || typeof parsed.dataBase64 !== 'string') return null
    const fetchedAt = Date.parse(parsed.fetchedAt)
    if (!Number.isFinite(fetchedAt)) return null
    if (Date.now() - fetchedAt > CACHE_TTL_MS) {
      try { fs.unlinkSync(p) } catch { /* ignore */ }
      return null
    }
    const buf = Buffer.from(parsed.dataBase64, 'base64')
    if (buf.byteLength === 0 || buf.byteLength > MAX_ICON_BYTES) return null
    return {
      host,
      mimeType: parsed.mimeType,
      fetchedAt: parsed.fetchedAt,
      dataBase64: parsed.dataBase64
    }
  } catch {
    return null
  }
}

function writeCacheEntry(cacheDir: string, entry: CacheEntry): void {
  ensureCacheDir(cacheDir)
  const p = cacheFilePath(cacheDir, entry.host)
  const tmp = `${p}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(entry), 'utf8')
  fs.renameSync(tmp, p)
}

function pruneCache(cacheDir: string): void {
  try {
    ensureCacheDir(cacheDir)
    const files = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.json')).map((f) => path.join(cacheDir, f))
    if (files.length <= MAX_CACHE_ENTRIES) return
    const entries = files.map((file) => {
      try {
        const stat = fs.statSync(file)
        return { file, mtimeMs: stat.mtimeMs }
      } catch {
        return { file, mtimeMs: 0 }
      }
    })
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs)
    const toDelete = entries.slice(0, Math.max(0, entries.length - MAX_CACHE_ENTRIES))
    for (const e of toDelete) {
      try { fs.unlinkSync(e.file) } catch { /* ignore */ }
    }
  } catch {
    // Best-effort pruning.
  }
}

async function readResponseBytes(response: Response, maxBytes: number): Promise<Buffer | null> {
  const contentLength = response.headers.get('content-length')
  if (contentLength) {
    const n = Number(contentLength)
    if (Number.isFinite(n) && n > maxBytes) return null
  }
  if (!response.body) return null
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        total += value.byteLength
        if (total > maxBytes) {
          try { await reader.cancel() } catch { /* ignore */ }
          return null
        }
        chunks.push(value)
      }
    }
  } finally {
    try { reader.releaseLock() } catch { /* ignore */ }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)))
}

function sniffMime(buf: Buffer, contentTypeHeader: string | null): string | null {
  const header = (contentTypeHeader ?? '').split(';')[0].trim().toLowerCase()
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon'
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x02 && buf[3] === 0x00) return 'image/x-icon'
  if (header && ALLOWED_MIME_TYPES.has(header)) {
    const prefix = buf.subarray(0, 256).toString('utf8').trim().toLowerCase()
    if (prefix.startsWith('<!doctype') || prefix.startsWith('<html') || prefix.startsWith('<svg')) return null
    return header === 'image/vnd.microsoft.icon' ? 'image/x-icon' : header
  }
  return null
}

async function fetchIconFromHost(host: string): Promise<{ mimeType: string; dataBase64: string } | null> {
  const candidates = [
    `https://${host}/favicon.ico`,
    `https://${host}/favicon.png`,
    `https://${host}/apple-touch-icon.png`
  ]

  for (const candidate of candidates) {
    let current = candidate
    for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
      let parsed: URL
      try {
        parsed = new URL(current)
      } catch {
        break
      }
      if (parsed.protocol !== 'https:') break
      if (isBlockedHostname(parsed.hostname.toLowerCase())) break

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
      try {
        const res = await fetch(parsed.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'accept': 'image/x-icon,image/png,image/jpeg,image/webp,image/*;q=0.5,*/*;q=0.1',
            'user-agent': 'VaultLifeOS-IconFetcher/1.0'
          }
        })

        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location')
          if (!loc) break
          try {
            const next = new URL(loc, parsed)
            if (next.protocol !== 'https:' || isBlockedHostname(next.hostname.toLowerCase())) break
            current = next.toString()
            continue
          } catch {
            break
          }
        }

        if (!res.ok) break
        const buf = await readResponseBytes(res, MAX_ICON_BYTES)
        if (!buf || buf.byteLength === 0) break
        const mimeType = sniffMime(buf, res.headers.get('content-type'))
        if (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) break
        return { mimeType, dataBase64: buf.toString('base64') }
      } catch {
        break
      } finally {
        clearTimeout(timer)
      }
    }
  }
  return null
}

export class IconService {
  private readonly settings: SettingsService
  private readonly vault: VaultService
  private readonly cacheDir: string
  private readonly inflight = new Map<string, Promise<IconGetResult>>()

  constructor(deps: IconServiceDeps) {
    this.settings = deps.settings
    this.vault = deps.vault
    this.cacheDir = deps.cacheDir
  }

  async isEnabled(): Promise<boolean> {
    try {
      const value = await this.settings.get('security.faviconFetchEnabled')
      return value === true
    } catch {
      return false
    }
  }

  async clearCache(): Promise<{ clearedEntries: number }> {
    ensureCacheDir(this.cacheDir)
    let clearedEntries = 0
    try {
      const files = fs.readdirSync(this.cacheDir)
      for (const f of files) {
        if (!f.endsWith('.json') && !f.endsWith('.tmp')) continue
        try {
          fs.unlinkSync(path.join(this.cacheDir, f))
          if (f.endsWith('.json')) clearedEntries += 1
        } catch {
          // ignore individual failures
        }
      }
    } catch {
      // ignore
    }
    return { clearedEntries }
  }

  async getForWebsite(website: string): Promise<IconGetResult> {
    const enabled = await this.isEnabled()
    if (!enabled) return { ok: false, reason: 'disabled' }

    const host = normalizeWebsiteHost(website)
    if (!host) return { ok: false, reason: 'invalid' }

    const cached = readCacheEntry(this.cacheDir, host)
    if (cached) {
      return { ok: true, dataUrl: `data:${cached.mimeType};base64,${cached.dataBase64}`, mimeType: cached.mimeType, cached: true }
    }

    const existing = this.inflight.get(host)
    if (existing) return existing

    const promise = this.fetchAndCache(host).finally(() => {
      this.inflight.delete(host)
    })
    this.inflight.set(host, promise)
    return promise
  }

  async getForVaultItem(itemId: string): Promise<IconGetResult> {
    const enabled = await this.isEnabled()
    if (!enabled) return { ok: false, reason: 'disabled' }
    if (typeof itemId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(itemId)) {
      return { ok: false, reason: 'invalid' }
    }
    try {
      const item = await this.vault.getDecryptedForExport(itemId)
      if (!item) return { ok: false, reason: 'not_found' }
      if (item.type !== 'password_login') return { ok: false, reason: 'not_found' }
      const payload = item.sensitivePayload as Record<string, unknown>
      const website = typeof payload.website === 'string' ? payload.website : ''
      const url = typeof payload.url === 'string' ? payload.url : ''
      const candidate = website.trim() || url.trim()
      if (!candidate) return { ok: false, reason: 'not_found' }
      return this.getForWebsite(candidate)
    } catch {
      return { ok: false, reason: 'fetch_failed' }
    }
  }

  private async fetchAndCache(host: string): Promise<IconGetResult> {
    const fetched = await fetchIconFromHost(host)
    if (!fetched) return { ok: false, reason: 'not_found' }
    const entry: CacheEntry = {
      host,
      mimeType: fetched.mimeType,
      fetchedAt: new Date().toISOString(),
      dataBase64: fetched.dataBase64
    }
    try {
      writeCacheEntry(this.cacheDir, entry)
      pruneCache(this.cacheDir)
    } catch {
      // Cache write failure should not block returning the icon.
    }
    return { ok: true, dataUrl: `data:${fetched.mimeType};base64,${fetched.dataBase64}`, mimeType: fetched.mimeType, cached: false }
  }
}
