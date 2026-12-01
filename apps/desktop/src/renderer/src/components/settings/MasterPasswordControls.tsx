import { useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'

export function MasterPasswordControls(): JSX.Element {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  function clearSensitiveFields(): void {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
  }

  async function submitChange(): Promise<void> {
    await ipcClient.auth.changeMasterPassword(currentPassword, newPassword)
  }

  async function handleSubmit(): Promise<void> {
    setError(null)
    setSuccess(null)

    if (!currentPassword) {
      setError('Current master password is required.')
      return
    }
    if (newPassword.length < 8) {
      setError('New master password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setError('New master passwords do not match.')
      return
    }
    if (currentPassword === newPassword) {
      setError('New master password must be different.')
      return
    }

    setBusy(true)
    try {
      try {
        await submitChange()
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        if (msg.includes('REAUTH_REQUIRED')) {
          await ipcClient.auth.reauth(currentPassword)
          await submitChange()
        } else {
          throw e
        }
      }
      clearSensitiveFields()
      setSuccess('Master password changed successfully.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('Invalid master password')) {
        setError('Current master password is incorrect.')
      } else if (msg.toLowerCase().includes('different')) {
        setError('New master password must be different.')
      } else {
        setError('Failed to change master password.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2">Master password</div>
        <p className="text-xs text-text-muted mb-3">
          Change your master password. Your vault data stays encrypted and preserved. Consider creating an encrypted
          backup before changing your master password.
        </p>

        <div className="space-y-3 max-w-md">
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">Current master password</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">New master password</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">Confirm new master password</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              autoComplete="new-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSubmit()
              }}
            />
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleSubmit()}
              disabled={busy}
            >
              {busy ? 'Changing...' : 'Change master password'}
            </button>
          </div>

          {error && (
            <p className="text-xs text-status-danger" role="status">
              {error}
            </p>
          )}
          {success && (
            <p className="text-xs text-status-success" role="status">
              {success}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
