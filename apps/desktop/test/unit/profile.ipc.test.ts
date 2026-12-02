import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { ProfileService } from '../../src/main/services/profile/profile-service'
import { registerProfileHandlers } from '../../src/main/ipc/handlers/profile.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

vi.mock('electron', () => ({
  dialog: { showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })) },
  nativeImage: {
    createFromBuffer: (buf: Buffer) => {
      const ok = buf[0] === 137 && buf[1] === 80
      return { isEmpty: () => !ok, getSize: () => ({ width: ok ? 64 : 0, height: ok ? 64 : 0 }) }
    }
  }
}))

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(unlocked = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-profile-ipc-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const profile = new ProfileService(crypto, path.join(dir, 'profile', 'avatars'))
  profile.bind(db, vek)
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerProfileHandlers(ipcMain, {
    auth: { isUnlocked: () => unlocked } as unknown as Parameters<typeof registerProfileHandlers>[1]['auth'],
    profile
  })
  return { handlers, profile }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('profile IPC (P8-T5 / T2-10)', () => {
  it('returns null when no profile exists and updates display name safely', async () => {
    const { handlers } = setup(true)
    expect(await invoke(handlers, IPC_CHANNELS.profile.get, undefined)).toBeNull()
    const updated = await invoke(handlers, IPC_CHANNELS.profile.updateDisplayName, { displayName: '  Alice  ' }) as { displayName: string | null }
    expect(updated.displayName).toBe('Alice')
    expect(updated).not.toHaveProperty('payload')
  })

  it('returns avatar as safe data URL, no raw path/filename', async () => {
    const { handlers, profile } = setup(true)
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])
    await profile.setAvatar({ bytes: png, mimeType: 'image/png' })
    const res = await invoke(handlers, IPC_CHANNELS.profile.getAvatar, undefined) as { ok: boolean; dataUrl?: string }
    expect(res.ok).toBe(true)
    expect(res.dataUrl).toMatch(/^data:image\/png;base64,/)
    expect(res).not.toHaveProperty('filePath')
    expect(res).not.toHaveProperty('path')
    expect(JSON.stringify(res)).not.toContain('/profile/avatars')
  })

  it('rejects when locked', async () => {
    const { handlers } = setup(false)
    await expect(invoke(handlers, IPC_CHANNELS.profile.get, undefined)).rejects.toThrow(/Vault is locked/)
  })
})
