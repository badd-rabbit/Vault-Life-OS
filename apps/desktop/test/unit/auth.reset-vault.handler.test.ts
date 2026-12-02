import { describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'
import { registerAuthHandlers } from '../../src/main/ipc/handlers/auth.handler'

type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const auth = {
    resetVault: vi.fn(async () => undefined)
  }
  registerAuthHandlers(ipcMain, auth as unknown as Parameters<typeof registerAuthHandlers>[1])
  return { handlers, auth }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

describe('auth.resetVault handler (P7-T10 / D-030)', () => {
  it('rejects invalid confirmation at schema boundary', async () => {
    const { handlers, auth } = setup()
    await expect(invoke(handlers, IPC_CHANNELS.auth.resetVault, { confirmation: 'nope', acknowledgeIrreversible: true })).rejects.toThrow()
    expect(auth.resetVault).not.toHaveBeenCalled()
  })

  it('calls auth.resetVault for valid gated request', async () => {
    const { handlers, auth } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.auth.resetVault, { confirmation: 'RESET VAULT', acknowledgeIrreversible: true })
    expect(auth.resetVault).toHaveBeenCalledWith('RESET VAULT')
    expect(res).toEqual({ ok: true })
  })
})
