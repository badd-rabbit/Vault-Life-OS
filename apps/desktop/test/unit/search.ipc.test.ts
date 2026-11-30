import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { SearchService } from '../../src/main/services/search/search-service'
import { registerSearchHandlers } from '../../src/main/ipc/handlers/search.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-search-ipc-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const vault = new VaultService(crypto)
  vault.bind(db, vek)
  const search = new SearchService(crypto)
  search.bind(db, vek)
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerSearchHandlers(ipcMain, search)
  return { handlers, vault }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('search IPC (P3-T9, D-032)', () => {
  it('returns safe note search results via IPC', async () => {
    const { handlers, vault } = setup()
    await vault.create({
      type: 'secure_note',
      title: 'Alpha Note',
      sensitivePayload: { noteBody: 'secret-body-content' }
    })

    const res = (await invoke(handlers, IPC_CHANNELS.search.query, {
      q: 'Alpha',
      modules: ['vault'],
      vaultTypes: ['secure_note']
    })) as { items: Array<{ title: string; snippet?: string }> }

    expect(res.items).toHaveLength(1)
    expect(res.items[0]?.title).toBe('Alpha Note')

    const secretRes = (await invoke(handlers, IPC_CHANNELS.search.query, {
      q: 'secret-body-content',
      modules: ['vault'],
      vaultTypes: ['secure_note']
    })) as { items: Array<{ snippet?: string }> }
    expect(secretRes.items).toHaveLength(1)
    expect(secretRes.items[0]?.snippet ?? '').not.toContain('secret-body-content')
  })
})