import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'
import { registerVaultHandlers } from '../../src/main/ipc/handlers/vault.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(opts?: { reauthOk?: boolean }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-edit-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const vault = new VaultService(crypto)
  vault.bind(db, vek)
  const activity = new ActivityService()
  activity.bind(db)
  const clipboard = new ClipboardService({ writeText: () => {}, readText: () => '', clear: () => {} })
  const auth = {
    requireRecentReauth: () => {
      if (opts?.reauthOk === false) throw new Error('REAUTH_REQUIRED')
    }
  } as unknown as { requireRecentReauth: () => void }

  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerVaultHandlers(ipcMain, { vault, auth, activity, clipboard })
  return { handlers, activity, vault }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('vault:getForEdit (P3-T2 E2)', () => {
  it('requires recent reauth and returns decrypted payload on success', async () => {
    const { handlers, activity, vault } = setup({ reauthOk: true })
    const created = await vault.create({
      type: 'password_login',
      title: 'GitHub',
      sensitivePayload: { website: 'github.com', url: '', username: 'alice', password: 'secret', notes: '' }
    })

    const res = (await invoke(handlers, IPC_CHANNELS.vault.getForEdit, { id: created.id })) as {
      id: string
      type: string
      title: string
      sensitivePayload: Record<string, unknown>
    }
    expect(res.id).toBe(created.id)
    expect(res.type).toBe('password_login')
    expect(res.title).toBe('GitHub')
    expect(res.sensitivePayload.password).toBe('secret')

    const events = await activity.listRecent(10)
    const editEvent = events.find((e) => e.metadata?.action === 'edit_load' && e.result === 'success')
    expect(editEvent).toBeTruthy()
    expect(JSON.stringify(editEvent?.metadata)).not.toContain('secret')
  })

  it('fails with REAUTH_REQUIRED and audits failure without secrets', async () => {
    const { handlers, activity, vault } = setup({ reauthOk: false })
    const created = await vault.create({
      type: 'secure_note',
      title: 'Note',
      sensitivePayload: { noteBody: 'top-secret' }
    })

    await expect(invoke(handlers, IPC_CHANNELS.vault.getForEdit, { id: created.id })).rejects.toThrow('REAUTH_REQUIRED')
    const events = await activity.listRecent(10)
    const fail = events.find((e) => e.metadata?.action === 'edit_load' && e.result === 'failure')
    expect(fail).toBeTruthy()
    expect(fail?.metadata?.reason).toBe('reauth_required')
    expect(JSON.stringify(events)).not.toContain('top-secret')
  })
})