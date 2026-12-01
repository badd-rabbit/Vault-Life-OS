import { useEffect, useState } from 'react'
import { AUTO_LOCK_MINUTES, type AutoLockMinutes } from '@shared/domain/settings-registry'
import { ipcClient } from '../../lib/ipc-client'

const OPTIONS: Array<{ value: AutoLockMinutes; label: string }> = AUTO_LOCK_MINUTES.map((m) => ({
  value: m,
  label: m === 1 ? '1 minute' : `${m} minutes`
}))

export function AutoLockControls(): JSX.Element {
  const [value, setValue] = useState<AutoLockMinutes>(15)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void ipcClient.settings
      .get('security.autoLockMinutes')
      .then((res) => {
        if (cancelled) return
        const v = res.value
        if (typeof v === 'number' && (AUTO_LOCK_MINUTES as readonly number[]).includes(v)) {
          setValue(v as AutoLockMinutes)
        }
      })
      .catch(() => {
        // Keep default if unavailable.
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleChange(next: AutoLockMinutes): Promise<void> {
    if (saving || next === value) return
    setSaving(true)
    setError(null)
    try {
      const res = await ipcClient.settings.set('security.autoLockMinutes', next)
      const saved = res.value
      if (typeof saved === 'number' && (AUTO_LOCK_MINUTES as readonly number[]).includes(saved)) {
        const minutes = saved as AutoLockMinutes
        setValue(minutes)
        window.dispatchEvent(new CustomEvent('vlos:auto-lock-setting-changed', { detail: { value: minutes } }))
      }
    } catch {
      setError('Failed to update auto-lock setting.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="auto-lock-label">
          Auto-lock timeout
        </div>
        <p className="text-xs text-text-muted mb-3">
          Lock the vault automatically after inactivity. Sensitive unlocked-screen state is cleared when locked.
        </p>
        <div role="radiogroup" aria-labelledby="auto-lock-label" className="flex flex-wrap gap-2">
          {OPTIONS.map((opt) => {
            const selected = value === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                  selected
                    ? 'bg-accent-primary text-accent-contrast border-accent-primary'
                    : 'bg-surface-elevated text-text-primary border-border-subtle hover:bg-surface-bg'
                }`}
                onClick={() => void handleChange(opt.value)}
                disabled={saving}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
        {error && (
          <p className="text-xs text-status-danger mt-2" role="status">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}