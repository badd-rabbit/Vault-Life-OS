import { describe, expect, it, vi } from 'vitest'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import { registerGeneratorHandlers } from '../../src/main/ipc/handlers/generator.handler'

function createMockIpcMain() {
  const handlers = new Map<string, (event: unknown, req: unknown) => Promise<unknown>>()
  return {
    handlers,
    handle: vi.fn((channel: string, fn: (event: unknown, req: unknown) => Promise<unknown>) => {
      handlers.set(channel, fn)
    })
  }
}

describe('generator copy handler (P7-T3)', () => {
  it('copies with auto-clear and appends metadata-only audit (no password)', async () => {
    const ipcMain = createMockIpcMain()
    const clipboard = { copyWithAutoClear: vi.fn() }
    const activity = { append: vi.fn(async () => null) }
    const generator = { generate: vi.fn(() => ({ password: 'x' })) }

    registerGeneratorHandlers(ipcMain as never, {
      generator: generator as never,
      clipboard: clipboard as never,
      activity: activity as never
    })

    const handler = ipcMain.handlers.get(IPC_CHANNELS.generator.copy)
    expect(handler).toBeTypeOf('function')

    const result = await handler!({}, { password: 'Secret123!' })
    expect(result).toEqual({ ok: true })
    expect(clipboard.copyWithAutoClear).toHaveBeenCalledWith('Secret123!')

    expect(activity.append).toHaveBeenCalledWith({
      eventType: 'copy',
      result: 'success',
      metadata: { source: 'generator' }
    })

    const serialized = JSON.stringify(activity.append.mock.calls)
    expect(serialized).not.toContain('Secret123!')
  })
})
