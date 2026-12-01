import { useEffect, useRef } from 'react'
import { AutoLockTimer } from './auto-lock-timer'

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'pointerdown']
const ACTIVITY_THROTTLE_MS = 1000

export interface UseAutoLockOptions {
  enabled: boolean
  timeoutMinutes: number
  onTimeout: () => void
}

export function useAutoLock({ enabled, timeoutMinutes, onTimeout }: UseAutoLockOptions): void {
  const onTimeoutRef = useRef(onTimeout)
  onTimeoutRef.current = onTimeout

  useEffect(() => {
    if (!enabled) return
    if (!Number.isFinite(timeoutMinutes) || timeoutMinutes <= 0) return

    let lastActivityAt = 0
    const timer = new AutoLockTimer(timeoutMinutes * 60_000, () => {
      onTimeoutRef.current()
    })

    const handleActivity = (): void => {
      const now = Date.now()
      if (now - lastActivityAt < ACTIVITY_THROTTLE_MS) return
      lastActivityAt = now
      timer.recordActivity()
    }

    timer.start()
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, { passive: true })
    }

    return () => {
      timer.stop()
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity)
      }
    }
  }, [enabled, timeoutMinutes])
}