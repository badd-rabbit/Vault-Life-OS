import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AutoLockTimer } from '../../src/renderer/src/lib/auto-lock-timer'

describe('AutoLockTimer (P7-T5)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('fires onTimeout after configured idle period', () => {
    const onTimeout = vi.fn()
    const timer = new AutoLockTimer(5_000, onTimeout)
    timer.start()
    vi.advanceTimersByTime(4_999)
    expect(onTimeout).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    timer.stop()
  })

  it('activity reset delays timeout', () => {
    const onTimeout = vi.fn()
    const timer = new AutoLockTimer(5_000, onTimeout)
    timer.start()
    vi.advanceTimersByTime(3_000)
    timer.recordActivity()
    vi.advanceTimersByTime(3_000)
    expect(onTimeout).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2_000)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    timer.stop()
  })

  it('stop prevents timeout', () => {
    const onTimeout = vi.fn()
    const timer = new AutoLockTimer(5_000, onTimeout)
    timer.start()
    timer.stop()
    vi.advanceTimersByTime(10_000)
    expect(onTimeout).not.toHaveBeenCalled()
  })

  it('updateTimeoutMs applies new timeout and resets schedule', () => {
    const onTimeout = vi.fn()
    const timer = new AutoLockTimer(10_000, onTimeout)
    timer.start()
    vi.advanceTimersByTime(5_000)
    timer.updateTimeoutMs(2_000)
    vi.advanceTimersByTime(1_999)
    expect(onTimeout).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    timer.stop()
  })
})