import fs from 'node:fs'
import path from 'node:path'
import type { CryptoService, KdfParams, WrappedKey } from '../crypto/crypto-service'
import type { VaultService } from '../vault/vault-service'
import type { ActivityService } from '../activity/activity-service'

export interface ExportEnvelopeV1 {
  format: 'vlos-export'
  formatVersion: 1
  exportedAt: string
  appVersion: string
  kdf: KdfParams
  encryption: { alg: 'AES-256-GCM' }
  ciphertext: WrappedKey
}

export interface ExportItem {
  id: string
  type: string
  title: string
  tags: string[]
  createdAt: string
  updatedAt: string
  payloadVersion: number
  sensitivePayload: Record<string, unknown>
}

export interface ExportPayloadV1 {
  schemaVersion: 1
  itemCount: number
  items: ExportItem[]
}

export interface ExportToFileInput {
  exportPassphrase: string
  confirmPassphrase: string
  filePath: string
}

export interface ExportToFileResult {
  ok: true
  basename: string
  itemCount: number
}

export class ExportService {
  constructor(
    private readonly deps: {
      crypto: CryptoService
      vault: VaultService
      activity: ActivityService
      appVersion: string
    }
  ) {}

  async exportToFile(input: ExportToFileInput): Promise<ExportToFileResult> {
    const { exportPassphrase, confirmPassphrase, filePath } = input
    try {
      this.validatePassphrase(exportPassphrase, confirmPassphrase)
      const items = await this.collectActiveItems()
      const payload: ExportPayloadV1 = {
        schemaVersion: 1,
        itemCount: items.length,
        items
      }

      const kdf = this.deps.crypto.generateKdfParams()
      const key = this.deps.crypto.deriveKek(exportPassphrase, kdf)
      try {
        const ciphertext = this.deps.crypto.encryptString(JSON.stringify(payload), key)
        const envelope: ExportEnvelopeV1 = {
          format: 'vlos-export',
          formatVersion: 1,
          exportedAt: new Date().toISOString(),
          appVersion: this.deps.appVersion,
          kdf,
          encryption: { alg: 'AES-256-GCM' },
          ciphertext
        }
        fs.mkdirSync(path.dirname(filePath), { recursive: true })
        fs.writeFileSync(filePath, JSON.stringify(envelope, null, 2), { encoding: 'utf8', mode: 0o600 })
      } finally {
        key.fill(0)
      }

      void this.deps.activity.append({
        eventType: 'export',
        result: 'success',
        metadata: { formatVersion: 1, itemCount: items.length, encrypted: true }
      })

      return { ok: true, basename: path.basename(filePath), itemCount: items.length }
    } catch (err) {
      void this.deps.activity.append({
        eventType: 'export',
        result: 'failure',
        metadata: { formatVersion: 1, encrypted: true }
      })
      throw err
    }
  }

  validatePassphrase(passphrase: string, confirm: string): void {
    if (!passphrase || passphrase.length < 8) {
      throw new Error('Export passphrase must be at least 8 characters')
    }
    if (passphrase !== confirm) {
      throw new Error('Export passphrases do not match')
    }
  }

  private async collectActiveItems(): Promise<ExportItem[]> {
    const summaries = await this.deps.vault.list({ includeDeleted: false })
    const items: ExportItem[] = []
    for (const summary of summaries) {
      const detail = await this.deps.vault.getDecryptedForExport(summary.id)
      if (!detail) continue
      items.push({
        id: detail.id,
        type: detail.type,
        title: detail.title,
        tags: detail.tags,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt,
        payloadVersion: detail.payloadVersion,
        sensitivePayload: detail.sensitivePayload
      })
    }
    return items
  }
}

export function parseExportEnvelope(raw: string): ExportEnvelopeV1 {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Invalid export file')
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid export file')
  const env = parsed as Record<string, unknown>
  if (env.format !== 'vlos-export' || env.formatVersion !== 1) throw new Error('Unsupported export format')
  if (!env.kdf || !env.ciphertext || !env.encryption) throw new Error('Invalid export file')
  const encryption = env.encryption as Record<string, unknown>
  if (encryption.alg !== 'AES-256-GCM') throw new Error('Unsupported export encryption')
  return env as unknown as ExportEnvelopeV1
}

export function decryptExportEnvelope(envelope: ExportEnvelopeV1, passphrase: string, crypto: CryptoService): ExportPayloadV1 {
  const key = crypto.deriveKek(passphrase, envelope.kdf)
  try {
    const plaintext = crypto.decryptString(envelope.ciphertext, key)
    const payload = JSON.parse(plaintext) as ExportPayloadV1
    if (payload.schemaVersion !== 1 || !Array.isArray(payload.items)) throw new Error('Invalid export payload')
    return payload
  } finally {
    key.fill(0)
  }
}
