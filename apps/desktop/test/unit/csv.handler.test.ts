import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const { showSaveDialogMock, showOpenDialogMock } = vi.hoisted(() => ({
  showSaveDialogMock: vi.fn(),
  showOpenDialogMock: vi.fn()
}))

vi.mock('electron', () => ({
  dialog: { showSaveDialog: showSaveDialogMock, showOpenDialog: showOpenDialogMock }
}))

import { registerCsvHandlers } from '../../src/main/ipc/handlers/csv.handler'

type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup(requireRecentReauth: () => void = () => {}) {
  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  const activity = { append: vi.fn(async () => null) }
  const csv = {
    getTemplateCsv: vi.fn(() => 'type,title\npassword_login,Example\n'),
    exportPlaintextToFile: vi.fn(async () => ({ ok: true as const, basename: 'export.csv', itemCount: 2 })),
    previewImportFile: vi.fn(async () => ({ ok: true as const, importId: 'imp-1', totalRows: 3, validCount: 2, invalidCount: 1 })),
    commitImport: vi.fn(async () => ({ ok: true as const, importedCount: 2, skippedInvalidCount: 1 }))
  }
  registerCsvHandlers(ipcMain, {
    auth: { requireRecentReauth } as unknown as Parameters<typeof registerCsvHandlers>[1]['auth'],
    activity: activity as unknown as Parameters<typeof registerCsvHandlers>[1]['activity'],
    csv: csv as unknown as Parameters<typeof registerCsvHandlers>[1]['csv']
  })
  return { handlers, activity, csv }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

describe('csv handlers (P7-T9 / D-026)', () => {
  beforeEach(() => {
    showSaveDialogMock.mockReset()
    showOpenDialogMock.mockReset()
  })

  it('returns non-sensitive template without reauth', async () => {
    const { handlers, csv } = setup(() => {
      throw new Error('REAUTH_REQUIRED')
    })
    const res = await invoke(handlers, IPC_CHANNELS.csv.template, undefined)
    expect(res).toEqual({ csv: 'type,title\npassword_login,Example\n' })
    expect(csv.getTemplateCsv).toHaveBeenCalled()
  })

  it('blocks plaintext export when reauth required and audits metadata-only failure', async () => {
    const { handlers, activity, csv } = setup(() => {
      throw new Error('REAUTH_REQUIRED')
    })
    await expect(
      invoke(handlers, IPC_CHANNELS.csv.exportPlaintext, { confirmedPlaintext: true, acknowledgeWarning: true })
    ).rejects.toThrow('REAUTH_REQUIRED')
    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'export',
        result: 'failure',
        metadata: expect.objectContaining({ format: 'csv_plaintext', reason: 'reauth_required' })
      })
    )
    expect(showSaveDialogMock).not.toHaveBeenCalled()
    expect(csv.exportPlaintextToFile).not.toHaveBeenCalled()
  })

  it('exports plaintext CSV only after confirmation and confirmed save dialog', async () => {
    showSaveDialogMock.mockResolvedValue({ canceled: false, filePath: '/tmp/export.csv' })
    const { handlers, csv } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.csv.exportPlaintext, { confirmedPlaintext: true, acknowledgeWarning: true })
    expect(csv.exportPlaintextToFile).toHaveBeenCalledWith({ filePath: '/tmp/export.csv' })
    expect(res).toEqual({ ok: true, basename: 'export.csv', itemCount: 2 })
  })

  it('returns cancelled when plaintext export dialog cancelled', async () => {
    showSaveDialogMock.mockResolvedValue({ canceled: true, filePath: undefined })
    const { handlers, csv } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.csv.exportPlaintext, { confirmedPlaintext: true, acknowledgeWarning: true })
    expect(res).toEqual({ ok: false, cancelled: true })
    expect(csv.exportPlaintextToFile).not.toHaveBeenCalled()
  })

  it('blocks import preview when reauth required', async () => {
    const { handlers, activity, csv } = setup(() => {
      throw new Error('REAUTH_REQUIRED')
    })
    await expect(invoke(handlers, IPC_CHANNELS.csv.importPreview, undefined)).rejects.toThrow('REAUTH_REQUIRED')
    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'import', result: 'failure', metadata: expect.objectContaining({ phase: 'preview', reason: 'reauth_required' }) })
    )
    expect(showOpenDialogMock).not.toHaveBeenCalled()
    expect(csv.previewImportFile).not.toHaveBeenCalled()
  })

  it('previews CSV import and returns counts only', async () => {
    showOpenDialogMock.mockResolvedValue({ canceled: false, filePaths: ['/tmp/in.csv'] })
    const { handlers, csv } = setup()
    const res = await invoke(handlers, IPC_CHANNELS.csv.importPreview, undefined)
    expect(csv.previewImportFile).toHaveBeenCalledWith('/tmp/in.csv')
    expect(res).toEqual({ ok: true, importId: 'imp-1', totalRows: 3, validCount: 2, invalidCount: 1 })
  })

  it('commits CSV import with reauth gate', async () => {
    const { handlers, activity, csv } = setup(() => {
      throw new Error('REAUTH_REQUIRED')
    })
    await expect(invoke(handlers, IPC_CHANNELS.csv.importCommit, { importId: 'imp-1' })).rejects.toThrow('REAUTH_REQUIRED')
    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: 'import', result: 'failure', metadata: expect.objectContaining({ phase: 'commit', reason: 'reauth_required' }) })
    )
    expect(csv.commitImport).not.toHaveBeenCalled()
  })
})
