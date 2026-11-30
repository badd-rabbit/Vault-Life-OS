import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { SqliteVaultItemRepository } from '../../src/main/repositories/sqlite/vault-item-repository'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-vault-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const repo = new SqliteVaultItemRepository(db, crypto, vek)
  return { db, repo }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('SqliteVaultItemRepository', () => {
  it('creates, lists, updates, and soft-deletes items', async () => {
    const { repo } = setup()
    const created = await repo.create({
      type: 'password_login',
      title: 'Example',
      tags: ['work', 'Work', '  personal  '],
      folderId: '11111111-1111-4111-8111-111111111111',
      isFavorite: true,
      sensitivePayload: { username: 'u', password: 'secret', url: 'https://example.com' }
    })

    expect(created.title).toBe('Example')
    expect(created.tags).toEqual(['work', 'personal'])
    expect(created.folderId).toBe('11111111-1111-4111-8111-111111111111')
    expect(created.isFavorite).toBe(true)
    expect(created.safeMetadata.hasPassword).toBe(true)
    expect(created.safeMetadata.username).toBe('u')

    const list = await repo.list({})
    expect(list).toHaveLength(1)
    expect(list[0].isFavorite).toBe(true)
    expect(list[0].folderId).toBe('11111111-1111-4111-8111-111111111111')

    const updated = await repo.update(created.id, { title: 'Example 2', isFavorite: false, folderId: null, tags: ['updated'] })
    expect(updated.title).toBe('Example 2')
    expect(updated.isFavorite).toBe(false)
    expect(updated.folderId).toBeNull()
    expect(updated.tags).toEqual(['updated'])

    await repo.softDelete(created.id)
    expect(await repo.list({})).toHaveLength(0)
  })

  it('supports folder/favorite filters and validates org fields', async () => {
    const { repo } = setup()
    const folderA = '11111111-1111-4111-8111-111111111111'
    const folderB = '22222222-2222-4222-8222-222222222222'
    await repo.create({
      type: 'password_login',
      title: 'A',
      folderId: folderA,
      isFavorite: true,
      sensitivePayload: { username: 'u', password: 'p' }
    })
    await repo.create({
      type: 'secure_note',
      title: 'B',
      folderId: folderB,
      isFavorite: false,
      sensitivePayload: { noteBody: 'n' }
    })

    expect((await repo.list({ favoriteOnly: true })).map((i) => i.title)).toEqual(['A'])
    expect((await repo.list({ folderId: folderA })).map((i) => i.title)).toEqual(['A'])
    expect((await repo.list({ folderId: null })).length).toBe(0)

    await expect(
      repo.create({
        type: 'secure_note',
        title: 'Bad',
        folderId: '../bad',
        sensitivePayload: { noteBody: 'n' }
      })
    ).rejects.toThrow(/Invalid folderId/)
    await expect(
      repo.create({
        type: 'secure_note',
        title: 'Bad tags',
        tags: Array.from({ length: 21 }, (_, i) => `t${i}`),
        sensitivePayload: { noteBody: 'n' }
      })
    ).rejects.toThrow(/Too many tags/)
  })
})
