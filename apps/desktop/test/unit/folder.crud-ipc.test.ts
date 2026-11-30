import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { FolderService } from '../../src/main/services/folder/folder-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { registerFolderHandlers } from '../../src/main/ipc/handlers/folder.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-folder-crud-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = new ActivityService()
  activity.bind(db)
  const folder = new FolderService(crypto, activity)
  folder.bind(db, vek)
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerFolderHandlers(ipcMain, folder)
  return { handlers, activity, folder }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('folder CRUD IPC (P4-T1 prereq)', () => {
  it('creates, updates, favorites, and deletes note folders with metadata-only audit', async () => {
    const { handlers, activity } = setup()

    const created = (await invoke(handlers, IPC_CHANNELS.folder.create, {
      kind: 'note',
      payload: { displayName: 'Work Notes' }
    })) as { id: string; kind: string; displayName: string; isFavorite: boolean }

    expect(created.kind).toBe('note')
    expect(created.displayName).toBe('Work Notes')
    expect(created.isFavorite).toBe(false)

    const updated = (await invoke(handlers, IPC_CHANNELS.folder.update, {
      id: created.id,
      payload: { displayName: 'Renamed Notes' },
      isFavorite: true
    })) as { id: string; displayName: string; isFavorite: boolean }
    expect(updated.displayName).toBe('Renamed Notes')
    expect(updated.isFavorite).toBe(true)

    const fav = (await invoke(handlers, IPC_CHANNELS.folder.setFavorite, {
      id: created.id,
      isFavorite: false
    })) as { isFavorite: boolean }
    expect(fav.isFavorite).toBe(false)

    const del = (await invoke(handlers, IPC_CHANNELS.folder.delete, { id: created.id })) as { ok: boolean }
    expect(del.ok).toBe(true)

    const list = (await invoke(handlers, IPC_CHANNELS.folder.list, { kind: 'note' })) as Array<{ id: string }>
    expect(list.find((f) => f.id === created.id)).toBeUndefined()

    const events = await activity.listRecent(20)
    expect(events.some((e) => e.eventType === 'create' && e.result === 'success' && e.itemId === created.id)).toBe(true)
    expect(events.some((e) => e.eventType === 'update' && e.result === 'success' && e.itemId === created.id)).toBe(true)
    expect(events.some((e) => e.eventType === 'favorite' && e.result === 'success' && e.itemId === created.id)).toBe(true)
    expect(events.some((e) => e.eventType === 'delete' && e.result === 'success' && e.itemId === created.id)).toBe(true)
    expect(JSON.stringify(events)).not.toContain('Work Notes')
  })
})