import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { FolderService } from '../../src/main/services/folder/folder-service'
import { SqliteTaskRepository } from '../../src/main/repositories/sqlite/task-repository'
import { SqliteIncomeRepository } from '../../src/main/repositories/sqlite/income-repository'
import { SearchService } from '../../src/main/services/search/search-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-search-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const vault = new VaultService(crypto)
  const folder = new FolderService(crypto)
  const tasks = new SqliteTaskRepository(db, crypto, vek)
  const income = new SqliteIncomeRepository(db, crypto, vek)
  const search = new SearchService(crypto)
  vault.bind(db, vek)
  folder.bind(db, vek)
  search.bind(db, vek)
  return { db, vault, folder, tasks, income, search }
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('SearchService (P2-T7, D-032)', () => {
  it('rejects invalid queries and enforces lock', async () => {
    const { search } = setup()
    await expect(search.search({ q: '' })).rejects.toThrow(/required/i)
    await expect(search.search({ q: 'a'.repeat(121) })).rejects.toThrow(/too long/i)
    await expect(search.search({ q: 'ok', modules: ['nope' as never] })).rejects.toThrow(/Invalid search module/)
    await expect(search.search({ q: 'ok', limit: 0 })).rejects.toThrow(/Invalid search limit/)

    const locked = new SearchService(new CryptoService())
    await expect(locked.search({ q: 'test' })).rejects.toThrow(/locked/i)
  })

  it('searches vault metadata and allowed decrypted fields without leaking secrets', async () => {
    const { vault, search } = setup()
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    await vault.create({
      type: 'password_login',
      title: 'GitHub',
      tags: ['work'],
      sensitivePayload: { username: 'alice', password: 'SUPER_SECRET_PW', website: 'github.com', notes: 'use token' }
    })
    await vault.create({
      type: 'payment_card',
      title: 'Visa',
      sensitivePayload: { cardholderName: 'Alice', cardNumber: '4111111111111111', cvv: '123', expiryMonth: '12', expiryYear: '30' }
    })
    await vault.create({
      type: 'secure_note',
      title: 'Recovery',
      sensitivePayload: { noteBody: 'my-secret-note-body' }
    })

    const byUsername = await search.search({ q: 'alice', modules: ['vault'] })
    expect(byUsername.items.some((i) => i.title === 'GitHub')).toBe(true)
    const safeFields = byUsername.items.map((i) => ({
      title: i.title,
      snippet: i.snippet,
      matchedFields: i.matchedFields,
      type: i.type,
      module: i.module
    }))
    expect(JSON.stringify(safeFields)).not.toContain('SUPER_SECRET_PW')
    expect(JSON.stringify(safeFields)).not.toContain('4111111111111111')
    expect(JSON.stringify(safeFields)).not.toContain('123')

    const byPassword = await search.search({ q: 'SUPER_SECRET_PW', modules: ['vault'] })
    expect(byPassword.items).toHaveLength(0)

    const byCardNumber = await search.search({ q: '4111111111111111', modules: ['vault'] })
    expect(byCardNumber.items).toHaveLength(0)

    const byNoteBody = await search.search({ q: 'my-secret-note-body', modules: ['vault'] })
    expect(byNoteBody.items).toHaveLength(1)
    expect(byNoteBody.items[0]?.title).toBe('Recovery')
    expect(byNoteBody.items[0]?.snippet ?? '').not.toContain('my-secret-note-body')

    const sensitiveQuery = 'SUPER_SECRET_PW'
    const logged = [...logSpy.mock.calls, ...warnSpy.mock.calls, ...errSpy.mock.calls].flat().join(' ')
    expect(logged).not.toContain(sensitiveQuery)
  })

  it('searches folders and tasks in-memory and respects favorite filter', async () => {
    const { folder, tasks, search } = setup()
    await folder.create({ kind: 'password', isFavorite: true, payload: { displayName: 'Work', description: 'Team secrets' } })
    await folder.create({ kind: 'note', isFavorite: false, payload: { displayName: 'Personal' } })
    await tasks.create({ status: 'todo', isFavorite: false, payload: { title: 'Ship search', description: 'P2-T7' } })
    await tasks.create({ status: 'todo', isFavorite: true, payload: { title: 'Another', notes: 'find this note' } })

    const folderRes = await search.search({ q: 'work', modules: ['folder'] })
    expect(folderRes.items).toHaveLength(1)
    expect(folderRes.items[0]?.title).toBe('Work')

    const favOnly = await search.search({ q: 'a', modules: ['folder', 'task'], favoriteOnly: true })
    expect(favOnly.items.every((i) => i.isFavorite)).toBe(true)

    const taskRes = await search.search({ q: 'p2-t7', modules: ['task'] })
    expect(taskRes.items[0]?.matchedFields).toContain('description')
  })

  it('matches income with D-032 Option A redaction (P6-T2): no amount match, no raw sensitive values in DTO', async () => {
    const { income, search } = setup()
    await income.create({
      recordDate: '2026-11-10',
      payload: { amount: '9999.99', currency: 'USD', source: 'SecretClient', category: 'Salary', notes: 'private-note' }
    })

    const amountRes = await search.search({ q: '9999.99', modules: ['income'] })
    expect(amountRes.items).toHaveLength(0)

    for (const q of ['SecretClient', 'Salary', 'private-note', '2026-11-10']) {
      const res = await search.search({ q, modules: ['income'] })
      expect(res.items).toHaveLength(1)
      expect(res.items[0]?.title).toBe('Income record')
      expect(res.items[0]?.snippet).toBe('Record date: 2026-11-10')
      const serialized = JSON.stringify(res)
      expect(serialized).not.toContain('9999.99')
      expect(serialized).not.toContain('USD')
      expect(serialized).not.toContain('SecretClient')
      expect(serialized).not.toContain('Salary')
      expect(serialized).not.toContain('private-note')
    }
  })
})