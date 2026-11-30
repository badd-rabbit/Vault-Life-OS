import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { SqliteActivityLogRepository } from '../../src/main/repositories/sqlite/activity-log-repository'
import { ActivityService } from '../../src/main/services/activity/activity-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-audit-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  return { db }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('activity log', () => {
  it('appends and lists metadata-only events', async () => {
    const { db } = setup()
    const repo = new SqliteActivityLogRepository(db)
    await repo.append({ eventType: 'unlock', result: 'success', metadata: { action: 'unlock' } })
    const events = await repo.listRecent(10)
    expect(events).toHaveLength(1)
    expect(events[0].eventType).toBe('unlock')
    expect(events[0].metadata?.action).toBe('unlock')
  })

  it('sanitizes sensitive metadata keys', async () => {
    const { db } = setup()
    const svc = new ActivityService()
    svc.bind(db)
    await svc.append({
      eventType: 'copy',
      result: 'success',
      metadata: { field: 'password', password: 'secret', cardNumber: '1234' }
    })
    const events = await svc.listRecent(10)
    expect(events[0].metadata).toEqual({ field: 'password' })
  })

  it('drops non-primitive metadata values and caps long strings (A2)', async () => {
    const { db } = setup()
    const svc = new ActivityService()
    svc.bind(db)
    const long = 'x'.repeat(500)
    await svc.append({
      eventType: 'settings',
      result: 'success',
      metadata: {
        action: 'biometric_enroll',
        note: long,
        nested: { bad: true } as unknown as string,
        arr: [1, 2, 3] as unknown as string
      }
    })
    const events = await svc.listRecent(10)
    expect(events[0].metadata?.action).toBe('biometric_enroll')
    expect(typeof events[0].metadata?.note).toBe('string')
    expect((events[0].metadata?.note as string).length).toBeLessThanOrEqual(256)
    expect(events[0].metadata?.nested).toBeUndefined()
    expect(events[0].metadata?.arr).toBeUndefined()
  })

  it('redacts sensitive v2 metadata keys including query/content fields (P2-T8)', async () => {
    const { db } = setup()
    const svc = new ActivityService()
    svc.bind(db)
    await svc.append({
      eventType: 'settings',
      result: 'success',
      metadata: {
        action: 'set',
        setting: 'appearance.themeMode',
        q: 'secret query',
        query: 'secret query',
        amount: '100.00',
        source: 'Client',
        category: 'Salary',
        notes: 'private',
        description: 'private',
        title: 'private',
        displayName: 'private',
        payload: 'private',
        passphrase: 'private',
        content: 'private'
      }
    })
    const events = await svc.listRecent(10)
    expect(events[0].metadata).toEqual({ action: 'set', setting: 'appearance.themeMode' })
  })
})
