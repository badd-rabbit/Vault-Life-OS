import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { FolderService } from '../../src/main/services/folder/folder-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'
import { registerVaultHandlers } from '../../src/main/ipc/handlers/vault.handler'
import { registerFolderHandlers } from '../../src/main/ipc/handlers/folder.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-org-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = new ActivityService()
  activity.bind(db)
  const vault = new VaultService(crypto, activity)
  vault.bind(db, vek)
  const folder = new FolderService(crypto, activity)
  folder.bind(db, vek)
  const clipboard = new ClipboardService({ writeText: () => {}, readText: () => '', clear: () => {} })
  const auth = { requireRecentReauth: () => {} } as unknown as { requireRecentReauth: () => void }

  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerVaultHandlers(ipcMain, { vault, auth, activity, clipboard })
  registerFolderHandlers(ipcMain, folder)
  return { handlers, activity, vault, folder }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('P3-T3 vault organization IPC (Option A)', () => {
  it('folder:list returns safe DTOs with displayName and supports kind filter', async () => {
    const { handlers, folder } = setup()
    await folder.create({ kind: 'password', payload: { displayName: 'Work Logins' } })
    await folder.create({ kind: 'note', payload: { displayName: 'Private Notes' } })

    const all = (await invoke(handlers, IPC_CHANNELS.folder.list, undefined)) as Array<Record<string, unknown>>
    expect(all).toHaveLength(2)
    for (const item of all) {
      expect(item).toHaveProperty('id')
      expect(item).toHaveProperty('kind')
      expect(item).toHaveProperty('isFavorite')
      expect(item).toHaveProperty('colorToken')
      expect(item).toHaveProperty('displayName')
      expect(item).not.toHaveProperty('payload')
      expect(item).not.toHaveProperty('payloadVersion')
      expect(item).not.toHaveProperty('syncVersion')
    }
    expect(all.map((f) => f.displayName).sort()).toEqual(['Private Notes', 'Work Logins'])

    const pwOnly = (await invoke(handlers, IPC_CHANNELS.folder.list, { kind: 'password' })) as Array<Record<string, unknown>>
    expect(pwOnly).toHaveLength(1)
    expect(pwOnly[0]?.displayName).toBe('Work Logins')
  })

  it('vault:setFavorite toggles favorite and returns detail', async () => {
    const { handlers, vault, activity } = setup()
    const created = await vault.create({
      type: 'password_login',
      title: 'GitHub',
      sensitivePayload: { website: '', url: '', username: 'a', password: 'secret', notes: '' }
    })

    const updated = (await invoke(handlers, IPC_CHANNELS.vault.setFavorite, { id: created.id, isFavorite: true })) as { id: string; isFavorite: boolean }
    expect(updated.id).toBe(created.id)
    expect(updated.isFavorite).toBe(true)

    const events = await activity.listRecent(20)
    const fav = events.find((e) => e.eventType === 'favorite' && e.result === 'success' && e.itemId === created.id)
    expect(fav).toBeTruthy()
    expect(JSON.stringify(fav?.metadata)).not.toContain('secret')
  })

  it('vault:setFolder assigns compatible folder, clears folder, and rejects incompatible kind', async () => {
    const { handlers, vault, folder, activity } = setup()
    const pwFolder = await folder.create({ kind: 'password', payload: { displayName: 'PW' } })
    const noteFolder = await folder.create({ kind: 'note', payload: { displayName: 'Notes' } })
    const item = await vault.create({
      type: 'password_login',
      title: 'GitHub',
      sensitivePayload: { website: '', url: '', username: 'a', password: 'secret', notes: '' }
    })

    const assigned = (await invoke(handlers, IPC_CHANNELS.vault.setFolder, { id: item.id, folderId: pwFolder.id })) as { folderId: string | null }
    expect(assigned.folderId).toBe(pwFolder.id)

    const cleared = (await invoke(handlers, IPC_CHANNELS.vault.setFolder, { id: item.id, folderId: null })) as { folderId: string | null }
    expect(cleared.folderId).toBeNull()

    await expect(invoke(handlers, IPC_CHANNELS.vault.setFolder, { id: item.id, folderId: noteFolder.id })).rejects.toThrow()
    const events = await activity.listRecent(30)
    const moveFail = events.find((e) => e.eventType === 'move' && e.result === 'failure' && e.itemId === item.id)
    expect(moveFail).toBeTruthy()
    expect(JSON.stringify(events)).not.toContain('secret')
  })

  it('vault:create/update reject incompatible folder kind (P4-T4)', async () => {
    const { handlers, vault, folder } = setup()
    const noteFolder = await folder.create({ kind: 'note', payload: { displayName: 'Notes' } })
    const pwFolder = await folder.create({ kind: 'password', payload: { displayName: 'PW' } })

    await expect(
      invoke(handlers, IPC_CHANNELS.vault.create, {
        type: 'password_login',
        title: 'Bad',
        folderId: noteFolder.id,
        sensitivePayload: { website: '', url: '', username: 'a', password: 'secret', notes: '' }
      })
    ).rejects.toThrow()

    const created = (await invoke(handlers, IPC_CHANNELS.vault.create, {
      type: 'password_login',
      title: 'Ok',
      folderId: pwFolder.id,
      sensitivePayload: { website: '', url: '', username: 'a', password: 'secret', notes: '' }
    })) as { id: string; folderId: string | null }
    expect(created.folderId).toBe(pwFolder.id)

    await expect(invoke(handlers, IPC_CHANNELS.vault.update, { id: created.id, folderId: noteFolder.id })).rejects.toThrow()
    const after = await vault.get(created.id)
    expect(after?.folderId).toBe(pwFolder.id)
  })
})