import fs from 'node:fs'
import path from 'node:path'
import { CryptoService, type KdfParams, type WrappedKey } from '../crypto/crypto-service'
import { DbService } from '../db/db-service'
import type { VaultService } from '../vault/vault-service'
import type { ActivityService } from '../activity/activity-service'
import type { BiometricsService } from '../biometrics/biometrics-service'
import type { ProfileService } from '../profile/profile-service'
import type { SettingsService } from '../settings/settings-service'
import type { FolderService } from '../folder/folder-service'
import type { SearchService } from '../search/search-service'
import type { TaskService } from '../task/task-service'
import type { IncomeService } from '../income/income-service'
import type { CalendarService } from '../calendar/calendar-service'

export interface AuthMeta {
  version: 1
  kdf: KdfParams
  wrappedVek: WrappedKey
  createdAt: string
  updatedAt: string
}

export interface AuthServiceOptions {
  dbPath: string
  metaPath: string
  crypto?: CryptoService
  db?: DbService
  vault?: VaultService
  activity?: ActivityService
  biometrics?: BiometricsService
  profile?: ProfileService
  settings?: SettingsService
  folder?: FolderService
  search?: SearchService
  task?: TaskService
  income?: IncomeService
  calendar?: CalendarService
}

export interface SetupInput {
  masterPassword: string
  kdfOverrides?: Partial<{ m: number; t: number; p: number; dkLen: number }>
}

export class AuthService {
  private readonly crypto: CryptoService
  private readonly db: DbService
  private readonly vault?: VaultService
  private readonly activity?: ActivityService
  private readonly biometrics?: BiometricsService
  private readonly profile?: ProfileService
  private readonly settings?: SettingsService
  private readonly folder?: FolderService
  private readonly search?: SearchService
  private readonly task?: TaskService
  private readonly income?: IncomeService
  private readonly calendar?: CalendarService
  private readonly dbPath: string
  private readonly metaPath: string
  private vek: Buffer | null = null
  private unlockedAt: string | null = null
  private lastReauthAt: string | null = null
  private readonly reauthWindowMs: number

  constructor(options: AuthServiceOptions & { reauthWindowMs?: number }) {
    this.crypto = options.crypto ?? new CryptoService()
    this.db = options.db ?? new DbService()
    this.vault = options.vault
    this.activity = options.activity
    this.biometrics = options.biometrics
    this.profile = options.profile
    this.settings = options.settings
    this.folder = options.folder
    this.search = options.search
    this.task = options.task
    this.income = options.income
    this.calendar = options.calendar
    this.dbPath = options.dbPath
    this.metaPath = options.metaPath
    this.reauthWindowMs = options.reauthWindowMs ?? 5 * 60 * 1000
  }

  isInitialized(): boolean {
    return fs.existsSync(this.metaPath)
  }

  isUnlocked(): boolean {
    return this.vek !== null
  }

  setup(input: SetupInput): void {
    if (this.isInitialized()) throw new Error('Vault already initialized')
    if (!input.masterPassword || input.masterPassword.length < 8) {
      throw new Error('Master password must be at least 8 characters')
    }

    const kdf = this.crypto.generateKdfParams(input.kdfOverrides)
    const kek = this.crypto.deriveKek(input.masterPassword, kdf)
    const vek = this.crypto.generateVek()
    const wrappedVek = this.crypto.wrapKey(vek, kek)

    const now = new Date().toISOString()
    const meta: AuthMeta = {
      version: 1,
      kdf,
      wrappedVek,
      createdAt: now,
      updatedAt: now
    }

    fs.mkdirSync(path.dirname(this.metaPath), { recursive: true })
    fs.writeFileSync(this.metaPath, JSON.stringify(meta), { encoding: 'utf8', mode: 0o600 })

    // Open/create encrypted DB with VEK-derived key.
    const db = this.db.open({ path: this.dbPath, key: vek.toString('base64') })
    this.vek = Buffer.from(vek)
    this.unlockedAt = now
    this.lastReauthAt = now
    this.vault?.bind(db, this.vek)
    this.activity?.bind(db)
    this.profile?.bind(db, this.vek)
    this.settings?.bind(db)
    this.folder?.bind(db, this.vek)
    this.search?.bind(db, this.vek)
    this.task?.bind(db, this.vek)
    this.income?.bind(db, this.vek)
    this.calendar?.bind(db, this.vek)
    void this.activity?.append({ eventType: 'unlock', result: 'success', metadata: { action: 'setup' } })
  }

  unlock(masterPassword: string): void {
    if (!this.isInitialized()) throw new Error('Vault not initialized')
    if (this.isUnlocked()) return

    const meta = this.readMeta()
    const kek = this.crypto.deriveKek(masterPassword, meta.kdf)
    let vek: Buffer
    try {
      vek = this.crypto.unwrapKey(meta.wrappedVek, kek)
    } catch {
      throw new Error('Invalid master password')
    }

    const db = this.db.open({ path: this.dbPath, key: vek.toString('base64') })
    this.vek = vek
    const now = new Date().toISOString()
    this.unlockedAt = now
    this.lastReauthAt = now
    this.vault?.bind(db, this.vek)
    this.activity?.bind(db)
    this.profile?.bind(db, this.vek)
    this.settings?.bind(db)
    this.folder?.bind(db, this.vek)
    this.search?.bind(db, this.vek)
    this.task?.bind(db, this.vek)
    this.income?.bind(db, this.vek)
    this.calendar?.bind(db, this.vek)
    void this.activity?.append({ eventType: 'unlock', result: 'success', metadata: { action: 'unlock' } })
  }

  lock(): void {
    void this.activity?.append({ eventType: 'lock', result: 'success' })
    this.activity?.unbind()
    this.vault?.unbind()
    this.profile?.unbind()
    this.settings?.unbind()
    this.folder?.unbind()
    this.search?.unbind()
    this.task?.unbind()
    this.income?.unbind()
    this.calendar?.unbind()
    this.db.close()
    if (this.vek) this.vek.fill(0)
    this.vek = null
    this.unlockedAt = null
    this.lastReauthAt = null
  }

  reauth(masterPassword: string): void {
    if (!this.isUnlocked()) throw new Error('Vault is locked')
    const meta = this.readMeta()
    const kek = this.crypto.deriveKek(masterPassword, meta.kdf)
    try {
      // Verify password by unwrapping VEK; discard result.
      this.crypto.unwrapKey(meta.wrappedVek, kek)
    } catch {
      void this.activity?.append({ eventType: 'reauth', result: 'failure' })
      throw new Error('Invalid master password')
    }
    this.lastReauthAt = new Date().toISOString()
    void this.activity?.append({ eventType: 'reauth', result: 'success' })
  }

  async reauthWithBiometric(): Promise<void> {
    if (!this.isUnlocked()) throw new Error('Vault is locked')
    if (!this.biometrics) throw new Error('Biometric service unavailable')
    if (!this.biometrics.isEnrolled()) throw new Error('Biometric unlock is not enrolled')
    try {
      // Prompt biometric; OS user verification satisfies recent re-auth (D-010/D-016).
      await this.biometrics.prompt('Confirm your identity to continue')
    } catch (err) {
      void this.activity?.append({ eventType: 'reauth', result: 'failure', metadata: { method: 'biometric' } })
      throw err
    }
    this.lastReauthAt = new Date().toISOString()
    void this.activity?.append({ eventType: 'reauth', result: 'success', metadata: { method: 'biometric' } })
  }

  getBiometricStatus() {
    if (!this.biometrics) {
      return { supported: false, enrolled: false, platform: 'unknown' as const, reason: 'Biometric service unavailable' }
    }
    return this.biometrics.getEnrollmentStatus()
  }

  enrollBiometric(): void {
    if (!this.isUnlocked() || !this.vek) throw new Error('Vault is locked')
    if (!this.biometrics) throw new Error('Biometric service unavailable')
    try {
      this.biometrics.enroll(this.vek)
      void this.activity?.append({ eventType: 'settings', result: 'success', metadata: { action: 'biometric_enroll' } })
    } catch (e) {
      void this.activity?.append({ eventType: 'settings', result: 'failure', metadata: { action: 'biometric_enroll' } })
      throw e
    }
  }

  disableBiometric(): void {
    if (!this.biometrics) throw new Error('Biometric service unavailable')
    try {
      this.biometrics.disable()
      void this.activity?.append({ eventType: 'settings', result: 'success', metadata: { action: 'biometric_disable' } })
    } catch (e) {
      void this.activity?.append({ eventType: 'settings', result: 'failure', metadata: { action: 'biometric_disable' } })
      throw e
    }
  }

  async unlockWithBiometric(): Promise<void> {
    if (!this.isInitialized()) throw new Error('Vault not initialized')
    if (this.isUnlocked()) return
    if (!this.biometrics) throw new Error('Biometric service unavailable')

    let vek: Buffer
    try {
      vek = await this.biometrics.unlockVekWithBiometric('Unlock Vault Life OS')
    } catch (err) {
      void this.activity?.append({ eventType: 'unlock', result: 'failure', metadata: { method: 'biometric' } })
      throw err
    }

    try {
      const db = this.db.open({ path: this.dbPath, key: vek.toString('base64') })
      this.vek = vek
      const now = new Date().toISOString()
      this.unlockedAt = now
      this.lastReauthAt = now
      this.vault?.bind(db, this.vek)
      this.activity?.bind(db)
      this.profile?.bind(db, this.vek)
      this.settings?.bind(db)
      this.folder?.bind(db, this.vek)
      this.search?.bind(db, this.vek)
      this.task?.bind(db, this.vek)
    this.income?.bind(db, this.vek)
    this.calendar?.bind(db, this.vek)
      void this.activity?.append({ eventType: 'unlock', result: 'success', metadata: { method: 'biometric' } })
    } catch (err) {
      vek.fill(0)
      throw err
    }
  }

  hasRecentReauth(windowMs = this.reauthWindowMs): boolean {
    if (!this.isUnlocked() || !this.lastReauthAt) return false
    const age = Date.now() - new Date(this.lastReauthAt).getTime()
    return age >= 0 && age <= windowMs
  }

  requireRecentReauth(windowMs = this.reauthWindowMs): void {
    if (!this.hasRecentReauth(windowMs)) {
      throw new Error('REAUTH_REQUIRED')
    }
  }

  getUnlockedAt(): string | null {
    return this.unlockedAt
  }

  getLastReauthAt(): string | null {
    return this.lastReauthAt
  }

  getReauthWindowMs(): number {
    return this.reauthWindowMs
  }

  getDb(): DbService {
    if (!this.isUnlocked()) throw new Error('Vault is locked')
    return this.db
  }

  private readMeta(): AuthMeta {
    const raw = fs.readFileSync(this.metaPath, 'utf8')
    return JSON.parse(raw) as AuthMeta
  }
}
