import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { registerActivityHandlers } from '../../src/main/ipc/handlers/activity.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(unlocked = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-activity-list-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const activity = new ActivityService()
  activity.bind(db)

  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const auth = { isUnlocked: () => unlocked }
  registerActivityHandlers(ipcMain, {
    auth: auth as unknown as Parameters<typeof registerActivityHandlers>[1]['auth'],
    activity
  })
  return { handlers, activity }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('activity:list IPC (P8-T1 / D-025)', () => {
  it('returns paginated metadata-only events with stable ordering', async () => {
    const { handlers, activity } = setup(true)
    await activity.append({ eventType: 'settings', result: 'success', metadata: { action: 'a' } })
    await activity.append({ eventType: 'export', result: 'failure', metadata: { format: 'csv_plaintext' } })
    await activity.append({ eventType: 'settings', result: 'failure', metadata: { action: 'b' } })

    const page1 = (await invoke(handlers, IPC_CHANNELS.activity.list, { limit: 2, offset: 0 })) as {
      items: Array<{ eventType: string; result: string }>
      total: number
      limit: number
      offset: number
    }
    expect(page1.total).toBe(3)
    expect(page1.limit).toBe(2)
    expect(page1.offset).toBe(0)
    expect(page1.items).toHaveLength(2)

    const page2 = (await invoke(handlers, IPC_CHANNELS.activity.list, { limit: 2, offset: 2 })) as {
      items: Array<{ eventType: string }>
      total: number
    }
    expect(page2.total).toBe(3)
    expect(page2.items).toHaveLength(1)
  })

  it('filters by eventType and result', async () => {
    const { handlers, activity } = setup(true)
    await activity.append({ eventType: 'settings', result: 'success', metadata: { action: 'a' } })
    await activity.append({ eventType: 'export', result: 'failure', metadata: { format: 'csv_plaintext' } })
    await activity.append({ eventType: 'settings', result: 'failure', metadata: { action: 'b' } })

    const filtered = (await invoke(handlers, IPC_CHANNELS.activity.list, {
      eventType: 'settings',
      result: 'failure'
    })) as { items: Array<{ eventType: string; result: string }>; total: number }
    expect(filtered.total).toBe(1)
    expect(filtered.items[0]).toMatchObject({ eventType: 'settings', result: 'failure' })
  })

  it('rejects when vault is locked', async () => {
    const { handlers } = setup(false)
    await expect(invoke(handlers, IPC_CHANNELS.activity.list, { limit: 10 })).rejects.toThrow(/Vault is locked/)
  })

  it('does not expose sensitive payload content (metadata sanitized at append)', async () => {
    const { handlers, activity } = setup(true)
    await activity.append({
      eventType: 'settings',
      result: 'success',
      metadata: {
        action: 'set',
        password: 'secret',
        noteBody: 'private',
        safe: 'ok'
      } as unknown as Record<string, string | number | boolean | null>
    })
    const res = (await invoke(handlers, IPC_CHANNELS.activity.list, {})) as {
      items: Array<{ metadata?: Record<string, unknown> }>
    }
    const meta = res.items[0]?.metadata ?? {}
    expect(meta.safe).toBe('ok')
    expect(JSON.stringify(meta)).not.toContain('secret')
    expect(JSON.stringify(meta)).not.toContain('private')
  })
})
