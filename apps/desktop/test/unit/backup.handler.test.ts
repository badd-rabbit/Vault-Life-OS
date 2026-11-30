import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const { showSaveDialogMock } = vi.hoisted(() => ({
  showSaveDialogMock: vi.fn()
}))

vi.mock('electron', () => ({
  dialog: { showSaveDialog: showSaveDialogMock }
}))

import { registerBackupHandlers } from '../../src/main/ipc/handlers/backup.handler'

type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(requireRecentReauth: () => void = () => {}) {
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const activity = { append: vi.fn(async () => null) }
  const exportSvc = {
    validatePassphrase: vi.fn((passphrase: string, confirm: string) => {
      if (!passphrase || passphrase.length < 8) throw new Error('Export passphrase must be at least 8 characters')
      if (passphrase !== confirm) throw new Error('Export passphrases do not match')
    }),
    exportToFile: vi.fn(async () => ({ ok: true as const, basename: 'x.vlos.json', itemCount: 1 }))
  }
  registerBackupHandlers(ipcMain, {
    auth: { requireRecentReauth } as unknown as Parameters<typeof registerBackupHandlers>[1]['auth'],
    activity: activity as unknown as Parameters<typeof registerBackupHandlers>[1]['activity'],
    export: exportSvc as unknown as Parameters<typeof registerBackupHandlers>[1]['export']
  })
  return { handlers, activity, exportSvc }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

describe('backup:export handler (T-011)', () => {
  beforeEach(() => {
    showSaveDialogMock.mockReset()
  })

  it('requires recent reauth and audits failure', async () => {
    const { handlers, activity, exportSvc } = setup(() => {
      throw new Error('REAUTH_REQUIRED')
    })
    await expect(
      invoke(handlers, IPC_CHANNELS.backup.export, { exportPassphrase: 'long-enough-pass', confirmPassphrase: 'long-enough-pass' })
    ).rejects.toThrow('REAUTH_REQUIRED')
    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'export', result: 'failure', metadata: expect.objectContaining({ reason: 'reauth_required' }) })
    )
    expect(showSaveDialogMock).not.toHaveBeenCalled()
    expect(exportSvc.exportToFile).not.toHaveBeenCalled()
  })

  it('validates passphrase before save dialog and audits failure', async () => {
    const { handlers, activity, exportSvc } = setup()
    await expect(
      invoke(handlers, IPC_CHANNELS.backup.export, { exportPassphrase: 'asdfghjk', confirmPassphrase: 'asdfg' })
    ).rejects.toThrow('Export passphrases do not match')
    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'export', result: 'failure', metadata: expect.objectContaining({ reason: 'validation_failed' }) })
    )
    expect(showSaveDialogMock).not.toHaveBeenCalled()
    expect(exportSvc.exportToFile).not.toHaveBeenCalled()
  })

  it('returns cancelled when save dialog is cancelled', async () => {
    showSaveDialogMock.mockResolvedValue({ canceled: true, filePath: undefined })
    const { handlers, exportSvc } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.backup.export, { exportPassphrase: 'long-enough-pass', confirmPassphrase: 'long-enough-pass' })
    expect(res).toEqual({ ok: false, cancelled: true })
    expect(exportSvc.exportToFile).not.toHaveBeenCalled()
  })

  it('calls export service on confirmed path', async () => {
    showSaveDialogMock.mockResolvedValue({ canceled: false, filePath: '/tmp/out.vlos.json' })
    const { handlers, exportSvc } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.backup.export, { exportPassphrase: 'long-enough-pass', confirmPassphrase: 'long-enough-pass' })
    expect(exportSvc.exportToFile).toHaveBeenCalledWith({
      exportPassphrase: 'long-enough-pass',
      confirmPassphrase: 'long-enough-pass',
      filePath: '/tmp/out.vlos.json'
    })
    expect(res).toEqual({ ok: true, basename: 'x.vlos.json' })
  })
})
