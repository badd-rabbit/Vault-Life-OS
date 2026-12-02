import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { registerActivityHandlers } from '../../src/main/ipc/handlers/activity.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

vi.mock('electron', () => ({
  dialog: {
    showSaveDialog: vi.fn(async () => ({ canceled: true, filePath: undefined }))
  }
}))

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(opts?: { unlocked?: boolean; reauthOk?: boolean }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-activity-clear-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const activity = new ActivityService()
  activity.bind(db)

  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const auth = {
    isUnlocked: () => opts?.unlocked ?? true,
    requireRecentReauth: () => {
      if (opts?.reauthOk === false) throw new Error('REAUTH_REQUIRED')
    }
  }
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

describe('activity:clear IPC (P8-T4 / D-028, D-025)', () => {
  it('clears all activity and appends metadata-only clear audit event', async () => {
    const { handlers, activity } = setup({ reauthOk: true })
    await activity.append({ eventType: 'settings', result: 'success', metadata: { action: 'a' } })
    await activity.append({ eventType: 'export', result: 'failure', metadata: { format: 'csv_plaintext' } })

    const res = (await invoke(handlers, IPC_CHANNELS.activity.clear, { confirmed: true })) as {
      ok: boolean
      clearedCount: number
    }
    expect(res).toEqual({ ok: true, clearedCount: 2 })

    const after = await activity.list({ limit: 10, offset: 0 })
    expect(after.total).toBe(1)
    expect(after.items[0]).toMatchObject({ eventType: 'clear', result: 'success' })
    expect(after.items[0]?.metadata).toMatchObject({ action: 'clear', clearedCount: 2 })
  })

  it('rejects without explicit confirmation', async () => {
    const { handlers } = setup({ reauthOk: true })
    await expect(invoke(handlers, IPC_CHANNELS.activity.clear, {})).rejects.toThrow()
    await expect(invoke(handlers, IPC_CHANNELS.activity.clear, { confirmed: false })).rejects.toThrow()
  })

  it('rejects when reauth is required and audits failure', async () => {
    const { handlers, activity } = setup({ reauthOk: false })
    await activity.append({ eventType: 'settings', result: 'success', metadata: { action: 'a' } })
    await expect(invoke(handlers, IPC_CHANNELS.activity.clear, { confirmed: true })).rejects.toThrow(/REAUTH_REQUIRED/)

    const after = await activity.list({ limit: 10, offset: 0 })
    expect(after.total).toBe(2)
    const clearFailure = after.items.find((e) => e.eventType === 'clear' && e.result === 'failure')
    expect(clearFailure?.metadata).toMatchObject({ action: 'clear', reason: 'reauth_required' })
  })

  it('rejects when vault is locked', async () => {
    const { handlers } = setup({ unlocked: false, reauthOk: true })
    await expect(invoke(handlers, IPC_CHANNELS.activity.clear, { confirmed: true })).rejects.toThrow(/Vault is locked/)
  })

  it('does not accept selective tampering params', async () => {
    const { handlers } = setup({ reauthOk: true })
    await expect(
      invoke(handlers, IPC_CHANNELS.activity.clear, { confirmed: true, ids: ['x'], eventType: 'settings' })
    ).rejects.toThrow()
  })
})
