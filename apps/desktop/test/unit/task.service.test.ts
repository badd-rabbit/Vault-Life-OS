import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { TaskService } from '../../src/main/services/task/task-service'
import type { ActivityService } from '../../src/main/services/activity/activity-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-task-svc-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = { append: vi.fn(async () => {}), bind: vi.fn(), unbind: vi.fn() }
  const service = new TaskService(crypto, activity as unknown as ActivityService)
  service.bind(db, vek)
  return { db, service, activity }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('TaskService (P5-T1)', () => {
  it('creates, lists, updates, and soft-deletes tasks with D-025 metadata-only audit', async () => {
    const { service, activity } = setup()

    const created = await service.create({
      status: 'todo',
      priority: 'medium',
      dueAt: '2026-12-01T00:00:00.000Z',
      isFavorite: false,
      payload: { title: 'Write tests', description: 'Cover task CRUD' }
    })

    expect(created.payload.title).toBe('Write tests')
    expect(created.status).toBe('todo')
    expect(created.completedAt).toBeNull()

    const listed = await service.list()
    expect(listed).toHaveLength(1)
    expect(listed[0].id).toBe(created.id)

    const updated = await service.update(created.id, {
      status: 'in_progress',
      priority: 'high',
      payload: { title: 'Write more tests', description: 'Cover status workflow' }
    })
    expect(updated.status).toBe('in_progress')
    expect(updated.priority).toBe('high')
    expect(updated.completedAt).toBeNull()

    await service.delete(created.id)
    expect(await service.list()).toHaveLength(0)
    expect(await service.list({ includeDeleted: true })).toHaveLength(1)

    const calls = activity.append.mock.calls as Array<[Record<string, unknown>]>
    const createAudit = calls.find((c) => c[0]?.eventType === 'create')
    expect(createAudit?.[0]?.metadata).toMatchObject({ entity: 'task', status: 'todo' })
    expect(JSON.stringify(createAudit?.[0]?.metadata ?? {})).not.toContain('Write tests')

    const updateAudit = calls.find((c) => c[0]?.eventType === 'update')
    expect(updateAudit?.[0]?.metadata).toMatchObject({ entity: 'task', fromStatus: 'todo', toStatus: 'in_progress' })
    expect(JSON.stringify(updateAudit?.[0]?.metadata ?? {})).not.toContain('Write more tests')

    const deleteAudit = calls.find((c) => c[0]?.eventType === 'delete')
    expect(deleteAudit?.[0]?.metadata).toMatchObject({ entity: 'task' })
  })

  it('auto-sets completedAt on completed and clears it when leaving completed (Q3)', async () => {
    const { service } = setup()
    const created = await service.create({ status: 'todo', payload: { title: 'Finish spec' } })
    expect(created.completedAt).toBeNull()

    const done = await service.update(created.id, { status: 'completed' })
    expect(done.status).toBe('completed')
    expect(done.completedAt).toEqual(expect.any(String))
    expect(Number.isNaN(Date.parse(done.completedAt as string))).toBe(false)

    const reopened = await service.update(created.id, { status: 'in_progress' })
    expect(reopened.status).toBe('in_progress')
    expect(reopened.completedAt).toBeNull()
  })

  it('rejects invalid payload and enforces locked state', async () => {
    const { service } = setup()
    await expect(service.create({ status: 'todo', payload: { title: '   ' } as unknown as { title: string } })).rejects.toThrow()

    service.unbind()
    await expect(service.list()).rejects.toThrow(/locked/i)
  })

  it('validates and normalizes tags in encrypted payload (P5-T2 Option A)', async () => {
    const { service, activity } = setup()
    const created = await service.create({
      status: 'todo',
      payload: { title: 'Tagged', tags: [' Work ', 'work', 'Urgent', ''] }
    })
    expect(created.payload.tags).toEqual(['Work', 'Urgent'])

    const updated = await service.update(created.id, {
      payload: { title: 'Tagged', tags: ['home'] }
    })
    expect(updated.payload.tags).toEqual(['home'])

    const cleared = await service.update(created.id, {
      payload: { title: 'Tagged' }
    })
    expect(cleared.payload.tags).toBeUndefined()

    await expect(
      service.create({ status: 'todo', payload: { title: 'Bad', tags: ['ok', 'x'.repeat(33)] } })
    ).rejects.toThrow()

    const calls = activity.append.mock.calls as Array<[Record<string, unknown>]>
    const serialized = JSON.stringify(calls)
    expect(serialized).not.toContain('Work')
    expect(serialized).not.toContain('Urgent')
    expect(serialized).not.toContain('home')
  })
})

describe('TaskService projections (P5-T3)', () => {
  it('returns correct upcoming/overdue projections from same source with safe DTO shape', async () => {
    const { service } = setup()
    const now = new Date('2026-11-30T12:00:00.000Z')

    await service.create({
      status: 'todo',
      priority: 'high',
      dueAt: '2026-11-29T12:00:00.000Z',
      payload: { title: 'Overdue task', description: 'secret desc', notes: 'secret note', tags: ['secret-tag'] }
    })
    await service.create({
      status: 'in_progress',
      priority: 'medium',
      dueAt: '2026-12-02T12:00:00.000Z',
      payload: { title: 'Upcoming task', description: 'private' }
    })
    await service.create({
      status: 'completed',
      priority: 'low',
      dueAt: '2026-11-28T12:00:00.000Z',
      payload: { title: 'Completed overdue' }
    })
    await service.create({
      status: 'todo',
      dueAt: '2026-12-20T12:00:00.000Z',
      payload: { title: 'Outside window' }
    })
    await service.create({
      status: 'todo',
      payload: { title: 'No due date' }
    })

    const result = await service.projections({ upcomingWindowDays: 7, limitPerGroup: 10 }, now)

    expect(result.overdue).toHaveLength(1)
    expect(result.upcoming).toHaveLength(1)
    expect(result.overdue[0]).toMatchObject({ source: 'task', title: 'Overdue task', status: 'todo', priority: 'high' })
    expect(result.upcoming[0]).toMatchObject({ source: 'task', title: 'Upcoming task', status: 'in_progress', priority: 'medium' })

    // Safe DTO shape - no encrypted payload fields
    for (const item of [...result.overdue, ...result.upcoming]) {
      expect(item).not.toHaveProperty('payload')
      expect(item).not.toHaveProperty('description')
      expect(item).not.toHaveProperty('notes')
      expect(item).not.toHaveProperty('tags')
      expect(item.dueAt).toEqual(expect.any(String))
      expect(item.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }

    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('secret desc')
    expect(serialized).not.toContain('secret note')
    expect(serialized).not.toContain('secret-tag')
  })

  it('sorts and limits overdue/upcoming correctly', async () => {
    const { service } = setup()
    const now = new Date('2026-11-30T12:00:00.000Z')

    for (let i = 1; i <= 3; i++) {
      await service.create({
        status: 'todo',
        dueAt: `2026-11-${20 + i}T12:00:00.000Z`,
        payload: { title: `Overdue ${i}` }
      })
    }
    for (let i = 1; i <= 3; i++) {
      await service.create({
        status: 'todo',
        dueAt: `2026-12-0${i}T12:00:00.000Z`,
        payload: { title: `Upcoming ${i}` }
      })
    }

    const result = await service.projections({ upcomingWindowDays: 7, limitPerGroup: 2 }, now)
    expect(result.overdue).toHaveLength(2)
    expect(result.upcoming).toHaveLength(2)
    expect(result.overdue.map((t) => t.title)).toEqual(['Overdue 1', 'Overdue 2'])
    expect(result.upcoming.map((t) => t.title)).toEqual(['Upcoming 1', 'Upcoming 2'])
  })

  it('enforces bounds and excludes completed/deleted/no-due tasks', async () => {
    const { service } = setup()
    const now = new Date('2026-11-30T12:00:00.000Z')
    const created = await service.create({
      status: 'todo',
      dueAt: '2026-11-29T12:00:00.000Z',
      payload: { title: 'Delete me' }
    })
    await service.delete(created.id)
    await service.create({ status: 'completed', dueAt: '2026-11-29T12:00:00.000Z', payload: { title: 'Done' } })
    await service.create({ status: 'todo', payload: { title: 'No due' } })

    const result = await service.projections({ upcomingWindowDays: 999, limitPerGroup: 999 }, now)
    expect(result.overdue).toHaveLength(0)
    expect(result.upcoming).toHaveLength(0)
  })
})
