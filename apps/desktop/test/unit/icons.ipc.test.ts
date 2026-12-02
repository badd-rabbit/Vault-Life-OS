import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { registerIconsHandlers } from '../../src/main/ipc/handlers/icons.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

vi.mock('electron', () => ({}))

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(unlocked = true, enabled = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-icons-ipc-'))
  tempDirs.push(dir)
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const icons = {
    getForVaultItem: vi.fn(async () => (enabled ? { ok: true, dataUrl: 'data:image/png;base64,AA==', mimeType: 'image/png', cached: false } : { ok: false, reason: 'disabled' })),
    clearCache: vi.fn(async () => ({ clearedEntries: 2 }))
  }
  registerIconsHandlers(ipcMain, {
    auth: { isUnlocked: () => unlocked } as unknown as Parameters<typeof registerIconsHandlers>[1]['auth'],
    icons: icons as unknown as Parameters<typeof registerIconsHandlers>[1]['icons']
  })
  return { handlers, icons }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('icons IPC (P8-T6 / D-027)', () => {
  it('rejects when locked', async () => {
    const { handlers } = setup(false)
    await expect(invoke(handlers, IPC_CHANNELS.icons.getForVaultItem, { itemId: '11111111-1111-4111-8111-111111111111' })).rejects.toThrow(/Vault is locked/)
  })

  it('returns disabled/ok results as safe DTO', async () => {
    const { handlers } = setup(true, false)
    const res = await invoke(handlers, IPC_CHANNELS.icons.getForVaultItem, { itemId: '11111111-1111-4111-8111-111111111111' }) as { ok: boolean; reason?: string }
    expect(res).toEqual({ ok: false, reason: 'disabled' })
  })

  it('clears cache with metadata-only response', async () => {
    const { handlers, icons } = setup(true, true)
    const res = await invoke(handlers, IPC_CHANNELS.icons.clearCache, undefined) as { ok: boolean; clearedEntries: number }
    expect(res).toEqual({ ok: true, clearedEntries: 2 })
    expect(icons.clearCache).toHaveBeenCalled()
  })
})
