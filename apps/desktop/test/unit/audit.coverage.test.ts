import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { SqliteVaultItemRepository } from '../../src/main/repositories/sqlite/vault-item-repository'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'
import { registerVaultHandlers } from '../../src/main/ipc/handlers/vault.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []

type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-audit-cov-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const repo = new SqliteVaultItemRepository(db, crypto, vek)
  void repo
  const vault = new VaultService(crypto)
  vault.bind(db, vek)
  const activity = new ActivityService()
  activity.bind(db)
  const clipboard = new ClipboardService({ writeText: () => {}, readText: () => '', clear: () => {} })
  const auth = { requireRecentReauth: () => {} } as unknown as { requireRecentReauth: () => void }

  const handlers = new Map<string, Handler>()
  const ipcMain = {
    handle: (channel: string, fn: Handler) => handlers.set(channel, fn)
  } as unknown as IpcMain
  registerVaultHandlers(ipcMain, { vault, auth, activity, clipboard })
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

describe('audit coverage (A1)', () => {
  it('audits vault create/update/delete success', async () => {
    const { handlers, activity } = setup()
    const created = (await invoke(handlers, IPC_CHANNELS.vault.create, {
      type: 'password_login',
      title: 'A',
      sensitivePayload: { website: '', url: '', username: 'u', password: 'p', notes: '' }
    })) as { id: string }
    await invoke(handlers, IPC_CHANNELS.vault.update, { id: created.id, title: 'B' })
    await invoke(handlers, IPC_CHANNELS.vault.delete, { id: created.id })

    const events = await activity.listRecent(20)
    const types = events.map((e) => e.eventType).sort()
    expect(types).toEqual(['create', 'delete', 'update'])
    expect(events.every((e) => e.result === 'success')).toBe(true)
  })
})
