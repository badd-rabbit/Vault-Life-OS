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

const { showSaveDialogMock } = vi.hoisted(() => ({
  showSaveDialogMock: vi.fn()
}))

vi.mock('electron', () => ({
  dialog: {
    showSaveDialog: showSaveDialogMock
  }
}))

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(opts?: { unlocked?: boolean; reauthOk?: boolean }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-activity-export-'))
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
  return { handlers, activity, dir }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  showSaveDialogMock.mockReset()
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('activity:export IPC (P8-T4 / D-028, D-025)', () => {
  it('exports metadata-only JSON when confirmed path selected', async () => {
    const { handlers, activity, dir } = setup({ reauthOk: true })
    await activity.append({ eventType: 'settings', result: 'success', metadata: { action: 'set', setting: 'appearance.theme' } })
    const outPath = path.join(dir, 'activity-log.json')
    showSaveDialogMock.mockResolvedValue({ canceled: false, filePath: outPath })

    const res = (await invoke(handlers, IPC_CHANNELS.activity.export, undefined)) as {
      ok: boolean
      basename?: string
      itemCount?: number
    }
    expect(res).toEqual({ ok: true, basename: 'activity-log.json', itemCount: 1 })
    const content = fs.readFileSync(outPath, 'utf8')
    expect(content).toContain('vlos-activity-log')
    expect(content).not.toContain('password')
    expect(content).toContain('appearance.theme') // setting key is safe in metadata? sanitized by service; action/set present
  })

  it('returns cancelled when save dialog is cancelled', async () => {
    const { handlers } = setup({ reauthOk: true })
    showSaveDialogMock.mockResolvedValue({ canceled: true, filePath: undefined })
    const res = (await invoke(handlers, IPC_CHANNELS.activity.export, undefined)) as { ok: boolean; cancelled?: boolean }
    expect(res).toEqual({ ok: false, cancelled: true })
  })

  it('requires reauth', async () => {
    const { handlers } = setup({ reauthOk: false })
    await expect(invoke(handlers, IPC_CHANNELS.activity.export, undefined)).rejects.toThrow(/REAUTH_REQUIRED/)
  })
})
