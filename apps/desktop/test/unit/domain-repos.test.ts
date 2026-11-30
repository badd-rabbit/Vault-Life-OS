import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { SqliteFolderRepository } from '../../src/main/repositories/sqlite/folder-repository'
import { SqliteTaskRepository } from '../../src/main/repositories/sqlite/task-repository'
import { SqliteIncomeRepository } from '../../src/main/repositories/sqlite/income-repository'
import { SqliteProfileRepository } from '../../src/main/repositories/sqlite/profile-repository'
import { SqliteSettingsRepository } from '../../src/main/repositories/sqlite/settings-repository'
import { CalendarProjectionService } from '../../src/main/services/calendar/calendar-projection-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-domain-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  return {
    db,
    folders: new SqliteFolderRepository(db, crypto, vek),
    tasks: new SqliteTaskRepository(db, crypto, vek),
    income: new SqliteIncomeRepository(db, crypto, vek),
    profile: new SqliteProfileRepository(db, crypto, vek),
    settings: new SqliteSettingsRepository(db)
  }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('P2-T1 domain repositories', () => {
  it('folders: create/get/list/update/softDelete with encrypted payload', async () => {
    const { folders, db } = setup()
    const created = await folders.create({
      kind: 'password',
      isFavorite: true,
      colorToken: 'sage',
      payload: { displayName: 'Work', description: 'Passwords' }
    })
    expect(created.kind).toBe('password')
    expect(created.payload.displayName).toBe('Work')
    const raw = db.prepare('SELECT encrypted_payload FROM folders WHERE id=?').get(created.id) as { encrypted_payload: string }
    expect(raw.encrypted_payload).not.toContain('Work')

    const updated = await folders.update(created.id, { isFavorite: false, payload: { displayName: 'Work 2' } })
    expect(updated.isFavorite).toBe(false)
    expect(updated.payload.displayName).toBe('Work 2')

    expect(await folders.list({ kind: 'password' })).toHaveLength(1)
    await folders.softDelete(created.id)
    expect(await folders.list({})).toHaveLength(0)
  })

  it('tasks: persists query metadata, encrypted payload, validation, and filters', async () => {
    const { tasks, db } = setup()
    const created = await tasks.create({
      status: 'todo',
      priority: 'high',
      dueAt: '2026-12-01T00:00:00.000Z',
      payload: { title: 'Ship', description: 'P2' }
    })
    expect(created.status).toBe('todo')
    expect(created.dueAt).toBe('2026-12-01T00:00:00.000Z')
    expect(created.payload.title).toBe('Ship')
    const raw = db.prepare('SELECT encrypted_payload FROM tasks WHERE id=?').get(created.id) as { encrypted_payload: string }
    expect(raw.encrypted_payload).not.toContain('Ship')

    const updated = await tasks.update(created.id, { status: 'completed', completedAt: '2026-12-02T00:00:00.000Z' })
    expect(updated.status).toBe('completed')
    expect(updated.completedAt).toBe('2026-12-02T00:00:00.000Z')

    await tasks.create({
      status: 'todo',
      priority: 'low',
      dueAt: '2026-11-15T00:00:00.000Z',
      isFavorite: true,
      payload: { title: 'Early' }
    })
    expect(await tasks.list({ priority: 'high' })).toHaveLength(1)
    expect(await tasks.list({ favoriteOnly: true })).toHaveLength(1)
    expect(await tasks.list({ dueFrom: '2026-11-20T00:00:00.000Z', dueTo: '2026-12-05T00:00:00.000Z' })).toHaveLength(1)

    await expect(tasks.create({ status: 'todo', payload: { title: '' } as unknown as { title: string } })).rejects.toThrow()
    await expect(tasks.create({ status: 'todo', dueAt: 'bad-date', payload: { title: 'X' } })).rejects.toThrow(/Invalid dueAt/)
  })

  it('income: persists record_date metadata, encrypted payload, validation, and filters', async () => {
    const { income, db } = setup()
    const created = await income.create({
      recordDate: '2026-11-01',
      payload: { amount: '1200.00', currency: 'USD', source: 'Client', category: 'Freelance' }
    })
    expect(created.recordDate).toBe('2026-11-01')
    expect(created.payload.amount).toBe('1200.00')
    expect(created.payload.currency).toBe('USD')
    const raw = db.prepare('SELECT encrypted_payload FROM income_records WHERE id=?').get(created.id) as { encrypted_payload: string }
    expect(raw.encrypted_payload).not.toContain('1200.00')
    expect(raw.encrypted_payload).not.toContain('Client')

    await income.create({ recordDate: '2026-11-15', isFavorite: true, payload: { amount: '50', source: 'Gift' } })
    expect(await income.list({ recordDateFrom: '2026-11-10', recordDateTo: '2026-11-20' })).toHaveLength(1)
    expect(await income.list({ favoriteOnly: true })).toHaveLength(1)

    await expect(income.create({ recordDate: '2026/11/01', payload: { amount: '1', source: 'X' } })).rejects.toThrow(/recordDate/)
    await expect(
      income.create({ recordDate: '2026-11-01', payload: { amount: '1.234', source: 'X' } as unknown as { amount: string; source: string } })
    ).rejects.toThrow()

    await income.softDelete(created.id)
    expect((await income.list()).some((r) => r.id === created.id)).toBe(false)
  })

  it('calendar projection: derived read-only, safe income labels, task title boundary', async () => {
    const { tasks, income } = setup()
    const t = await tasks.create({
      status: 'todo',
      priority: 'medium',
      dueAt: '2026-11-10T12:00:00.000Z',
      payload: { title: 'Pay rent' }
    })
    await tasks.create({
      status: 'completed',
      dueAt: '2026-11-11T12:00:00.000Z',
      payload: { title: 'Done task' }
    })
    await tasks.create({ status: 'todo', payload: { title: 'No due date' } })
    const i = await income.create({
      recordDate: '2026-11-10',
      payload: { amount: '999.99', source: 'Secret Client', category: 'Salary', notes: 'private' }
    })

    const calendar = new CalendarProjectionService(tasks, income)
    const items = await calendar.list({ from: '2026-11-01', to: '2026-11-30' })
    expect(items).toHaveLength(3)
    const incomeItem = items.find((x) => x.source === 'income')
    expect(incomeItem).toMatchObject({ id: `income:${i.id}`, date: '2026-11-10', title: 'Income', isFavorite: false })
    expect(JSON.stringify(incomeItem)).not.toContain('999.99')
    expect(JSON.stringify(incomeItem)).not.toContain('Secret Client')
    expect(JSON.stringify(incomeItem)).not.toContain('Salary')

    const taskItem = items.find((x) => x.sourceId === t.id)
    expect(taskItem?.title).toBe('Pay rent')
    expect(taskItem?.source).toBe('task')

    const noCompleted = await calendar.list({ from: '2026-11-01', to: '2026-11-30', includeCompleted: false })
    expect(noCompleted.some((x) => x.title === 'Done task')).toBe(false)

    const onlyIncome = await calendar.list({ from: '2026-11-01', to: '2026-11-30', sources: ['income'] })
    expect(onlyIncome.every((x) => x.source === 'income')).toBe(true)
  })

  it('profile: upserts singleton encrypted payload', async () => {
    const { profile } = setup()
    expect(await profile.get()).toBeNull()
    const created = await profile.upsert({ payload: { displayName: 'Bad Rabbit' } })
    expect(created.id).toBe('default')
    const updated = await profile.upsert({
      payload: {
        displayName: 'BR',
        avatar: { fileName: 'avatar.png', mimeType: 'image/png', sizeBytes: 123, updatedAt: '2026-11-28T00:00:00.000Z' }
      }
    })
    expect(updated.payload.displayName).toBe('BR')
    expect(updated.payload.avatar?.fileName).toBe('avatar.png')
  })

  it('settings: stores non-sensitive values and blocks secret-like keys', async () => {
    const { settings } = setup()
    const saved = await settings.set('appearance.themeMode', 'dark')
    expect(saved.value).toBe('dark')
    expect((await settings.get('appearance.themeMode'))?.value).toBe('dark')
    await expect(settings.set('auth.masterPassword', 'x')).rejects.toThrow(/secrets/i)
  })
})
