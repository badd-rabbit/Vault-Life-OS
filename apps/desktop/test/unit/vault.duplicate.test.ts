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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-dup-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = new ActivityService()
  activity.bind(db)
  const vault = new VaultService(crypto, activity)
  vault.bind(db, vek)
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

describe('vault:duplicate (P3-T7 Option A)', () => {
  it('requires recent reauth and duplicates secure note as new encrypted item', async () => {
    const { handlers, vault, activity } = setup({ reauthOk: true })
    const created = await vault.create({
      type: 'secure_note',
      title: 'My Note',
      tags: ['work'],
      folderId: null,
      isFavorite: true,
      sensitivePayload: { noteBody: 'top-secret-body' }
    })

    const dup = (await invoke(handlers, IPC_CHANNELS.vault.duplicate, { id: created.id })) as {
      id: string
      type: string
      title: string
      tags: string[]
      folderId: string | null
      isFavorite: boolean
    }

    expect(dup.id).not.toBe(created.id)
    expect(dup.type).toBe('secure_note')
    expect(dup.title).toBe('My Note (Copy)')
    expect(dup.tags).toEqual(['work'])
    expect(dup.folderId).toBeNull()
    expect(dup.isFavorite).toBe(false)

    const exported = await vault.getDecryptedForExport(dup.id)
    expect(exported?.sensitivePayload.noteBody).toBe('top-secret-body')

    const events = await activity.listRecent(20)
    const dupEvent = events.find((e) => e.eventType === 'create' && e.result === 'success' && e.itemId === dup.id)
    expect(dupEvent).toBeTruthy()
    expect(dupEvent?.metadata?.action).toBe('duplicate')
    expect(dupEvent?.metadata?.originItemId).toBe(created.id)
    expect(JSON.stringify(events)).not.toContain('top-secret-body')
  })

  it('fails with REAUTH_REQUIRED and audits failure without secrets', async () => {
    const { handlers, vault, activity } = setup({ reauthOk: false })
    const created = await vault.create({
      type: 'secure_note',
      title: 'Secret',
      sensitivePayload: { noteBody: 'top-secret-body' }
    })

    await expect(invoke(handlers, IPC_CHANNELS.vault.duplicate, { id: created.id })).rejects.toThrow('REAUTH_REQUIRED')
    const events = await activity.listRecent(10)
    const fail = events.find((e) => e.eventType === 'create' && e.result === 'failure' && e.itemId === created.id)
    expect(fail).toBeTruthy()
    expect(fail?.metadata?.reason).toBe('reauth_required')
    expect(fail?.metadata?.action).toBe('duplicate')
    expect(JSON.stringify(events)).not.toContain('top-secret-body')
  })
})
