import { describe, expect, it, vi } from 'vitest'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'

describe('ClipboardService (P8-T7)', () => {
  it('uses configured default timeout', async () => {
    vi.useFakeTimers()
    const adapter = { writeText: vi.fn(), readText: vi.fn(() => 'secret'), clear: vi.fn() }
    const svc = new ClipboardService(adapter)
    svc.setDefaultTimeoutMs(15_000)
    await svc.copyWithAutoClear('secret')
    await vi.advanceTimersByTimeAsync(14_999)
    expect(adapter.clear).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(adapter.clear).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('falls back to safe default for invalid timeout', () => {
    const svc = new ClipboardService({ writeText: vi.fn(), readText: vi.fn(() => ''), clear: vi.fn() })
    svc.setDefaultTimeoutMs(999 as unknown as number)
    expect(svc.getDefaultTimeoutMs()).toBe(30_000)
  })
})
