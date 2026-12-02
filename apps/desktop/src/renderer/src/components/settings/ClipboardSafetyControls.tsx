import { useEffect, useState } from 'react'
import { CLIPBOARD_CLEAR_SECONDS, type ClipboardClearSeconds } from '@shared/domain/settings-registry'
import { ipcClient } from '../../lib/ipc-client'

const OPTIONS: Array<{ value: ClipboardClearSeconds; label: string }> = CLIPBOARD_CLEAR_SECONDS.map((s) => ({
  value: s,
  label: `${s} seconds`
}))

export function ClipboardSafetyControls(): JSX.Element {
  const [value, setValue] = useState<ClipboardClearSeconds>(30)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void ipcClient.settings
      .get('security.clipboardClearSeconds')
      .then((res) => {
        if (cancelled) return
        const v = res.value
        if (typeof v === 'number' && (CLIPBOARD_CLEAR_SECONDS as readonly number[]).includes(v)) {
          setValue(v as ClipboardClearSeconds)
        }
      })
      .catch(() => {
        // Keep default if unavailable.
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleChange(next: ClipboardClearSeconds): Promise<void> {
    if (saving || next === value) return
    setSaving(true)
    setError(null)
    try {
      const res = await ipcClient.settings.set('security.clipboardClearSeconds', next)
      const saved = res.value
      if (typeof saved === 'number' && (CLIPBOARD_CLEAR_SECONDS as readonly number[]).includes(saved)) {
        setValue(saved as ClipboardClearSeconds)
      }
    } catch {
      setError('Failed to update clipboard safety setting.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2" id="clipboard-safety-label">
          Clipboard safety
        </div>
        <p className="text-xs text-text-muted mb-3">
          Copied sensitive fields are automatically cleared after the selected timeout when the clipboard still contains the copied value. Clearing is best-effort.
        </p>
        <div role="radiogroup" aria-labelledby="clipboard-safety-label" className="flex flex-wrap gap-2">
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
