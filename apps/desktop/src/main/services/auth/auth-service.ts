import fs from 'node:fs'
import path from 'node:path'
import { CryptoService, type KdfParams, type WrappedKey } from '../crypto/crypto-service'
import { DbService } from '../db/db-service'
import { generateRecoveryCode, isValidRecoveryCodeFormat, normalizeRecoveryCode } from './recovery-code'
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
import type { CsvImportExportService } from '../csv/csv-import-export-service'

export interface RecoveryMeta {
  wrappedVek: WrappedKey
  kdf: KdfParams
  createdAt: string
  updatedAt: string
}

export interface RecoveryRateLimitMeta {
  failedAttempts: number
  windowStartedAt: string
  cooldownUntil: string | null
}

export interface AuthMeta {
  version: 1
  kdf: KdfParams
  wrappedVek: WrappedKey
  recovery?: RecoveryMeta
  recoveryRateLimit?: RecoveryRateLimitMeta
  createdAt: string
  updatedAt: string
}

export interface RecoveryStatus {
  configured: boolean
  createdAt: string | null
  updatedAt: string | null
}

export interface AuthServiceOptions {
  dbPath: string
  metaPath: string
  biometricKeyPath?: string
  profileDir?: string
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
  csv?: CsvImportExportService
  /** Test-only override for generated KDF params (setup/recovery/master change). */
  kdfParamOverrides?: Partial<{ m: number; t: number; p: number; dkLen: number }>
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
  private readonly csv?: CsvImportExportService
  private readonly dbPath: string
  private readonly metaPath: string
  private readonly biometricKeyPath?: string
  private readonly profileDir?: string
  private readonly kdfParamOverrides?: Partial<{ m: number; t: number; p: number; dkLen: number }>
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
    this.csv = options.csv
    this.dbPath = options.dbPath
    this.metaPath = options.metaPath
    this.biometricKeyPath = options.biometricKeyPath
    this.profileDir = options.profileDir
    this.kdfParamOverrides = options.kdfParamOverrides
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

    const kdf = this.crypto.generateKdfParams({ ...this.kdfParamOverrides, ...input.kdfOverrides })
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
    this.csv?.clearPendingImports()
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

  async getBiometricStatus() {
    if (!this.biometrics) {
      return { supported: false, enrolled: false, platform: 'unknown' as const, reason: 'Biometric service unavailable' }
    }
    return this.biometrics.getEnrollmentStatus()
  }

  async enrollBiometric(): Promise<void> {
    if (!this.isUnlocked() || !this.vek) throw new Error('Vault is locked')
    if (!this.biometrics) throw new Error('Biometric service unavailable')
    try {
      await this.biometrics.enroll(this.vek)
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

  getRecoveryStatus(): RecoveryStatus {
    if (!this.isInitialized()) {
      return { configured: false, createdAt: null, updatedAt: null }
    }
    const meta = this.readMeta()
    return {
      configured: Boolean(meta.recovery),
      createdAt: meta.recovery?.createdAt ?? null,
      updatedAt: meta.recovery?.updatedAt ?? null
    }
  }

  generateRecoveryCode(): { recoveryCode: string } {
    if (!this.isUnlocked() || !this.vek) throw new Error('Vault is locked')
    const meta = this.readMeta()
    const action = meta.recovery ? 'regenerate' : 'generate'
    try {
      this.requireRecentReauth()
    } catch (err) {
      void this.activity?.append({
        eventType: 'recovery',
        result: 'failure',
        metadata: { action, reason: 'reauth_required' }
      })
      throw err
    }

    const recoveryCode = generateRecoveryCode()
    const normalized = normalizeRecoveryCode(recoveryCode)
    const kdf = this.crypto.generateKdfParams(this.kdfParamOverrides)
    const recoveryKek = this.crypto.deriveKek(normalized, kdf)
    const wrappedVek = this.crypto.wrapKey(this.vek, recoveryKek)

    const now = new Date().toISOString()
    const hadRecovery = Boolean(meta.recovery)
    meta.recovery = {
      wrappedVek,
      kdf,
      createdAt: meta.recovery?.createdAt ?? now,
      updatedAt: now
    }
    meta.updatedAt = now
    this.writeMeta(meta)

    void this.activity?.append({
      eventType: 'recovery',
      result: 'success',
      metadata: { action: hadRecovery ? action : 'generate' }
    })

    return { recoveryCode }
  }

  changeMasterPassword(currentPassword: string, newMasterPassword: string): void {
    if (!this.isUnlocked() || !this.vek) throw new Error('Vault is locked')
    try {
      this.requireRecentReauth()
    } catch (err) {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'master_password_change', reason: 'reauth_required' }
      })
      throw err
    }

    if (!newMasterPassword || newMasterPassword.length < 8) {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'master_password_change', reason: 'validation_failed' }
      })
      throw new Error('Master password must be at least 8 characters')
    }
    if (currentPassword === newMasterPassword) {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'master_password_change', reason: 'validation_failed' }
      })
      throw new Error('New master password must be different')
    }

    const meta = this.readMeta()
    const currentKek = this.crypto.deriveKek(currentPassword, meta.kdf)
    try {
      this.crypto.unwrapKey(meta.wrappedVek, currentKek)
    } catch {
      void this.activity?.append({
        eventType: 'settings',
        result: 'failure',
        metadata: { action: 'master_password_change', reason: 'invalid_current_password' }
      })
      throw new Error('Invalid master password')
    }

    const now = new Date().toISOString()
    const nextKdf = this.crypto.generateKdfParams(this.kdfParamOverrides)
    const nextKek = this.crypto.deriveKek(newMasterPassword, nextKdf)
    const nextWrappedVek = this.crypto.wrapKey(this.vek, nextKek)

    const nextMeta: AuthMeta = {
      ...meta,
      kdf: nextKdf,
      wrappedVek: nextWrappedVek,
      updatedAt: now
    }
    // Q4=A: recovery remains valid (wraps same VEK). Q1=A: biometric enrollment remains valid (VEK unchanged).
    this.writeMeta(nextMeta)

    void this.activity?.append({
      eventType: 'settings',
      result: 'success',
      metadata: { action: 'master_password_change' }
    })
  }

  useRecoveryCode(recoveryCode: string, newMasterPassword: string): void {
    if (!this.isInitialized()) throw new Error('Vault not initialized')
    if (this.isUnlocked()) throw new Error('Vault is already unlocked')

    if (!newMasterPassword || newMasterPassword.length < 8) {
      void this.activity?.append({ eventType: 'recovery', result: 'failure', metadata: { action: 'use', reason: 'invalid_new_password' } })
      throw new Error('Master password must be at least 8 characters')
    }

    const normalized = normalizeRecoveryCode(recoveryCode)
    if (!isValidRecoveryCodeFormat(normalized)) {
      this.recordRecoveryFailure('invalid_format')
      throw new Error('Recovery failed')
    }

    const meta = this.readMeta()
    if (!meta.recovery) {
      this.recordRecoveryFailure('not_configured')
      throw new Error('Recovery failed')
    }

    this.assertRecoveryNotRateLimited(meta)

    const recoveryKek = this.crypto.deriveKek(normalized, meta.recovery.kdf)
    let vek: Buffer
    try {
      vek = this.crypto.unwrapKey(meta.recovery.wrappedVek, recoveryKek)
    } catch {
      this.recordRecoveryFailure('invalid_code')
      throw new Error('Recovery failed')
    }

    try {
      const now = new Date().toISOString()
      const nextKdf = this.crypto.generateKdfParams(this.kdfParamOverrides)
      const nextKek = this.crypto.deriveKek(newMasterPassword, nextKdf)
      const nextWrappedVek = this.crypto.wrapKey(vek, nextKek)

      const nextMeta: AuthMeta = {
        ...meta,
        kdf: nextKdf,
        wrappedVek: nextWrappedVek,
        updatedAt: now
      }
      delete nextMeta.recovery
      delete nextMeta.recoveryRateLimit

      // Write next meta to temp first; only persist after DB opens successfully.
      fs.mkdirSync(path.dirname(this.metaPath), { recursive: true })
      const tmpPath = `${this.metaPath}.tmp`
      fs.writeFileSync(tmpPath, JSON.stringify(nextMeta), { encoding: 'utf8', mode: 0o600 })

      let db
      try {
        db = this.db.open({ path: this.dbPath, key: vek.toString('base64') })
      } catch (e) {
        try { fs.rmSync(tmpPath, { force: true }) } catch { /* ignore */ }
        throw e
      }

      try {
        fs.renameSync(tmpPath, this.metaPath)
      } catch (e) {
        try { this.db.close() } catch { /* ignore */ }
        try { fs.rmSync(tmpPath, { force: true }) } catch { /* ignore */ }
        throw e
      }

      // Q5=A: clear/disable biometric enrollment on successful recovery use.
      try {
        if (this.biometrics?.isEnrolled()) this.biometrics.disable()
      } catch {
        // Best-effort; recovery already succeeded and vault is unlocked.
      }

      this.vek = vek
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

      void this.activity?.append({
        eventType: 'recovery',
        result: 'success',
        metadata: { action: 'use' }
      })
    } catch (err) {
      vek.fill(0)
      throw err
    }
  }

  private assertRecoveryNotRateLimited(meta: AuthMeta): void {
    const rl = meta.recoveryRateLimit
    if (!rl?.cooldownUntil) return
    const until = Date.parse(rl.cooldownUntil)
    if (Number.isFinite(until) && Date.now() < until) {
      void this.activity?.append({ eventType: 'recovery', result: 'failure', metadata: { action: 'use', reason: 'rate_limited' } })
      throw new Error('Recovery temporarily unavailable. Try again later.')
    }
    if (Number.isFinite(until) && Date.now() >= until) {
      delete meta.recoveryRateLimit
      this.writeMeta(meta)
    }
  }

  private recordRecoveryFailure(reason: string): void {
    try {
      const meta = this.readMeta()
      const now = Date.now()
      const maxAttempts = 5
      const cooldownMs = 15 * 60 * 1000
      const windowMs = 15 * 60 * 1000

      const prev = meta.recoveryRateLimit
      const prevWindowStart = prev?.windowStartedAt ? Date.parse(prev.windowStartedAt) : NaN
      const inWindow = Number.isFinite(prevWindowStart) && now - prevWindowStart <= windowMs
      const failedAttempts = (inWindow ? (prev?.failedAttempts ?? 0) : 0) + 1
      const windowStartedAt = inWindow && prev?.windowStartedAt ? prev.windowStartedAt : new Date(now).toISOString()
      const cooldownUntil = failedAttempts >= maxAttempts ? new Date(now + cooldownMs).toISOString() : (prev?.cooldownUntil ?? null)

      meta.recoveryRateLimit = { failedAttempts, windowStartedAt, cooldownUntil }
      this.writeMeta(meta)
    } catch {
      // Best-effort rate-limit persistence; do not leak details.
    }
    void this.activity?.append({ eventType: 'recovery', result: 'failure', metadata: { action: 'use', reason } })
  }

  private writeMeta(meta: AuthMeta): void {
    fs.mkdirSync(path.dirname(this.metaPath), { recursive: true })
    const tmpPath = `${this.metaPath}.tmp`
    const payload = JSON.stringify(meta)
    fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 })
    fs.renameSync(tmpPath, this.metaPath)
  }

  async resetVault(confirmation: string): Promise<void> {
    if (confirmation !== 'RESET VAULT') {
      try {
        await this.activity?.append({
          eventType: 'settings',
          result: 'failure',
          metadata: { action: 'reset_vault', reason: 'invalid_confirmation' }
        })
      } catch {
        // Best-effort.
      }
      throw new Error('INVALID_CONFIRMATION')
    }
    try {
      this.requireRecentReauth()
    } catch (err) {
      try {
        await this.activity?.append({
          eventType: 'settings',
          result: 'failure',
          metadata: { action: 'reset_vault', reason: 'reauth_required' }
        })
      } catch {
        // Best-effort.
      }
      throw err
    }

    // D-030 Q2=A: best-effort pre-reset metadata-only audit before close/delete.
    // Audit history is removed with DB deletion; this is disclosed in UI/spec.
    try {
      await this.activity?.append({
        eventType: 'settings',
        result: 'success',
        metadata: { action: 'reset_vault', phase: 'pre_reset' }
      })
    } catch {
      // Best-effort; continue with reset.
    }

    this.unbindAndClearMemory()

    const errors: string[] = []
    this.secureDeleteKnownPath(this.dbPath, errors)
    this.secureDeleteKnownPath(`${this.dbPath}-wal`, errors, { optional: true })
    this.secureDeleteKnownPath(`${this.dbPath}-shm`, errors, { optional: true })
    this.secureDeleteKnownPath(`${this.dbPath}-journal`, errors, { optional: true })
    this.secureDeleteKnownPath(this.metaPath, errors)
    this.secureDeleteKnownPath(`${this.metaPath}.tmp`, errors, { optional: true })

    if (this.biometricKeyPath) {
      this.secureDeleteKnownPath(this.biometricKeyPath, errors, { optional: true })
    } else {
      try {
        this.biometrics?.disable()
      } catch {
        // Best-effort; key path unknown.
      }
    }

    if (this.profileDir) {
      this.deleteManagedDirectory(this.profileDir, errors)
      const profileRoot = path.dirname(this.profileDir)
      try {
        if (fs.existsSync(profileRoot) && fs.readdirSync(profileRoot).length === 0) {
          fs.rmdirSync(profileRoot)
        }
      } catch {
        // Best-effort.
      }
    }

    this.vek = null
    this.unlockedAt = null
    this.lastReauthAt = null

    if (errors.length > 0) {
      throw new Error('RESET_FAILED')
    }
  }

  private unbindAndClearMemory(): void {
    this.csv?.clearPendingImports()
    try { this.activity?.unbind() } catch { /* ignore */ }
    try { this.vault?.unbind() } catch { /* ignore */ }
    try { this.profile?.unbind() } catch { /* ignore */ }
    try { this.settings?.unbind() } catch { /* ignore */ }
    try { this.folder?.unbind() } catch { /* ignore */ }
    try { this.search?.unbind() } catch { /* ignore */ }
    try { this.task?.unbind() } catch { /* ignore */ }
    try { this.income?.unbind() } catch { /* ignore */ }
    try { this.calendar?.unbind() } catch { /* ignore */ }
    try { this.db.close() } catch { /* ignore */ }
    if (this.vek) this.vek.fill(0)
    this.vek = null
    this.unlockedAt = null
    this.lastReauthAt = null
  }

  private secureDeleteKnownPath(targetPath: string, errors: string[], opts?: { optional?: boolean }): void {
    try {
      if (!fs.existsSync(targetPath)) {
        if (opts?.optional) return
        // Required file missing is acceptable for reset (already gone) but don't error.
        return
      }
      const stat = fs.statSync(targetPath)
      if (stat.isFile()) {
        try {
          const size = stat.size
          if (size > 0 && size <= 10 * 1024 * 1024) {
            const fd = fs.openSync(targetPath, 'r+')
            try {
              fs.writeSync(fd, Buffer.alloc(Math.min(size, 64 * 1024), 0), 0, Math.min(size, 64 * 1024), 0)
              fs.fsyncSync(fd)
            } finally {
              fs.closeSync(fd)
            }
          }
        } catch {
          // Best-effort overwrite; continue to unlink.
        }
        fs.rmSync(targetPath, { force: true })
      } else if (stat.isDirectory()) {
        fs.rmSync(targetPath, { recursive: true, force: true })
      }
    } catch {
      if (!opts?.optional) errors.push('delete_failed')
    }
  }

  private deleteManagedDirectory(dirPath: string, errors: string[]): void {
    try {
      if (!fs.existsSync(dirPath)) return
      const stat = fs.statSync(dirPath)
      if (!stat.isDirectory()) {
        this.secureDeleteKnownPath(dirPath, errors, { optional: true })
        return
      }
      for (const entry of fs.readdirSync(dirPath)) {
        const full = path.join(dirPath, entry)
        const entryStat = fs.statSync(full)
        if (entryStat.isDirectory()) {
          this.deleteManagedDirectory(full, errors)
        } else {
          this.secureDeleteKnownPath(full, errors, { optional: true })
        }
      }
      fs.rmdirSync(dirPath)
    } catch {
      errors.push('delete_failed')
    }
  }

  private readMeta(): AuthMeta {
    const raw = fs.readFileSync(this.metaPath, 'utf8')
    return JSON.parse(raw) as AuthMeta
  }
}
