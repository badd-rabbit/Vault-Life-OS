import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'

import { VaultService } from '../../src/main/services/vault/vault-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { ExportService, parseExportEnvelope, decryptExportEnvelope } from '../../src/main/services/backup/export-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-export-'))
  tempDirs.push(dir)
  const dbPath = path.join(dir, 'vault.db')
  const exportPath = path.join(dir, 'vault-export.vlos.json')
  const db = openEncryptedDatabase({ path: dbPath, key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const vault = new VaultService(crypto)
  vault.bind(db, vek)
  const activity = new ActivityService()
  activity.bind(db)
  const svc = new ExportService({ crypto, vault, activity, appVersion: '0.1.0-test' })
  return { dir, db, crypto, vek, vault, activity, svc, exportPath }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('ExportService (T-011)', () => {
  it('exports encrypted envelope and round-trips with correct passphrase', async () => {
    const { vault, svc, exportPath, crypto } = setup()
    await vault.create({ type: 'password_login', title: 'A', sensitivePayload: { website: 'https://a.test', url: 'https://a.test', username: 'u', password: 'p', notes: 'n' } })
    await vault.create({ type: 'secure_note', title: 'N', sensitivePayload: { noteBody: 'secret-note' } })

    const result = await svc.exportToFile({ exportPassphrase: 'export-pass-123', confirmPassphrase: 'export-pass-123', filePath: exportPath })

    expect(result).toEqual({ ok: true, basename: 'vault-export.vlos.json', itemCount: 2 })
    const raw = fs.readFileSync(exportPath, 'utf8')
    expect(raw).not.toContain('secret-note')
    expect(raw).not.toContain('"password":"p"')

    const envelope = parseExportEnvelope(raw)
    expect(envelope.format).toBe('vlos-export')
    expect(envelope.formatVersion).toBe(1)
    expect(envelope.encryption.alg).toBe('AES-256-GCM')
    expect(envelope.kdf.type).toBe('argon2id')

    const payload = decryptExportEnvelope(envelope, 'export-pass-123', crypto)
    expect(payload.itemCount).toBe(2)
    expect(payload.items).toHaveLength(2)
    expect(payload.items.some((i) => i.title === 'N' && i.sensitivePayload.noteBody === 'secret-note')).toBe(true)
  })

  it('rejects wrong passphrase on decrypt and tamper fails safely', async () => {
    const { vault, svc, exportPath, crypto } = setup()
    await vault.create({ type: 'secure_note', title: 'N', sensitivePayload: { noteBody: 'secret-note' } })
    await svc.exportToFile({ exportPassphrase: 'export-pass-123', confirmPassphrase: 'export-pass-123', filePath: exportPath })

    const envelope = parseExportEnvelope(fs.readFileSync(exportPath, 'utf8'))
    expect(() => decryptExportEnvelope(envelope, 'wrong-pass', crypto)).toThrow()

    const tampered = { ...envelope, ciphertext: { ...envelope.ciphertext, ciphertextB64: Buffer.from('tampered').toString('base64') } }
    expect(() => decryptExportEnvelope(tampered, 'export-pass-123', crypto)).toThrow()
  })

  it('rejects short/mismatched passphrase and does not write file', async () => {
    const { svc, exportPath } = setup()
    await expect(svc.exportToFile({ exportPassphrase: 'short', confirmPassphrase: 'short', filePath: exportPath })).rejects.toThrow(/at least 8/i)
    expect(fs.existsSync(exportPath)).toBe(false)
    await expect(svc.exportToFile({ exportPassphrase: 'long-enough', confirmPassphrase: 'different', filePath: exportPath })).rejects.toThrow(/match/i)
    expect(fs.existsSync(exportPath)).toBe(false)
  })

  it('excludes deleted items by default (D-D)', async () => {
    const { vault, svc, exportPath, crypto } = setup()
    const a = await vault.create({ type: 'secure_note', title: 'A', sensitivePayload: { noteBody: 'a' } })
    await vault.create({ type: 'secure_note', title: 'B', sensitivePayload: { noteBody: 'b' } })
    await vault.delete(a.id)
    await svc.exportToFile({ exportPassphrase: 'export-pass-123', confirmPassphrase: 'export-pass-123', filePath: exportPath })
    const payload = decryptExportEnvelope(parseExportEnvelope(fs.readFileSync(exportPath, 'utf8')), 'export-pass-123', crypto)
    expect(payload.itemCount).toBe(1)
    expect(payload.items[0].title).toBe('B')
  })

  it('emits metadata-only export audit events on success/failure', async () => {
    const { vault, svc, activity, exportPath } = setup()
    await vault.create({ type: 'secure_note', title: 'A', sensitivePayload: { noteBody: 'secret-note' } })
    await svc.exportToFile({ exportPassphrase: 'export-pass-123', confirmPassphrase: 'export-pass-123', filePath: exportPath })
    await expect(svc.exportToFile({ exportPassphrase: 'short', confirmPassphrase: 'short', filePath: exportPath })).rejects.toThrow()

    const events = (await activity.listRecent(20)).filter((e) => e.eventType === 'export')
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ result: 'success', metadata: expect.objectContaining({ formatVersion: 1, itemCount: 1, encrypted: true }) }),
      expect.objectContaining({ result: 'failure' })
    ]))
    for (const e of events) {
      const meta = JSON.stringify(e.metadata ?? {})
      expect(meta).not.toContain('secret-note')
      expect(meta).not.toContain('export-pass')
    }
  })
})
