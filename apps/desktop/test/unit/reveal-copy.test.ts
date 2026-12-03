import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { SqliteVaultItemRepository } from '../../src/main/repositories/sqlite/vault-item-repository'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'

const tempDirs: string[] = []

function setupRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-reveal-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const repo = new SqliteVaultItemRepository(db, crypto, vek)
  return { repo }
}

afterEach(() => {
  vi.useRealTimers()
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('reveal/copy safeguards', () => {
  it('returns allowed sensitive field and rejects disallowed field', async () => {
    const { repo } = setupRepo()
    const item = await repo.create({
      type: 'password_login',
      title: 'Ex',
      sensitivePayload: { website: '', url: '', username: 'u', password: 'secret', notes: 'n' }
    })
    await expect(repo.getSensitiveField(item.id, 'password')).resolves.toBe('secret')
    await expect(repo.getSensitiveField(item.id, 'username')).rejects.toThrow(/FIELD_NOT_ALLOWED/)
  })

  it('clipboard auto-clears after timeout when value unchanged', async () => {
    vi.useFakeTimers()
    let value = ''
    const adapter = {
      writeText: (text: string) => { value = text },
      readText: () => value,
      clear: () => { value = '' }
    }
    const svc = new ClipboardService(adapter)
    await svc.copyWithAutoClear('secret', 1000)
    expect(value).toBe('secret')
    await vi.advanceTimersByTimeAsync(1001)
    expect(value).toBe('')
  })

  it('clipboard does not clear if value changed', async () => {
    vi.useFakeTimers()
    let value = ''
    const adapter = {
      writeText: (text: string) => { value = text },
      readText: () => value,
      clear: () => { value = '' }
    }
    const svc = new ClipboardService(adapter)
    await svc.copyWithAutoClear('secret', 1000)
    value = 'other'
    await vi.advanceTimersByTimeAsync(1001)
    expect(value).toBe('other')
  })
})
