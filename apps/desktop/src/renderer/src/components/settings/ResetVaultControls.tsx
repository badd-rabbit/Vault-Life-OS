import { useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'

const RESET_PHRASE = 'RESET VAULT' as const

export function ResetVaultControls(): JSX.Element {
  const [confirmation, setConfirmation] = useState('')
  const [masterPassword, setMasterPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canReset = confirmation === RESET_PHRASE && masterPassword.length > 0 && !busy

  async function runReset(): Promise<void> {
    await ipcClient.auth.resetVault(RESET_PHRASE, true)
    setConfirmation('')
    setMasterPassword('')
    // Full reload ensures all sensitive renderer state is cleared and app re-enters setup flow.
    window.location.reload()
  }

  async function handleReset(): Promise<void> {
    setError(null)
    if (confirmation !== RESET_PHRASE) {
      setError(`Type "${RESET_PHRASE}" exactly to confirm.`)
      return
    }
    if (!masterPassword) {
      setError('Master password is required to reset the vault.')
      return
    }
    setBusy(true)
    try {
      await ipcClient.auth.reauth(masterPassword)
      await runReset()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('Invalid master password')) {
        setError('Master password is incorrect.')
      } else if (msg.includes('INVALID_CONFIRMATION')) {
        setError(`Type "${RESET_PHRASE}" exactly to confirm.`)
      } else if (msg.includes('REAUTH_REQUIRED')) {
        setError('Re-authentication required. Please check your master password and try again.')
      } else {
        setError('Failed to reset vault. No partial reset guarantee; check app state before retrying.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 max-w-2xl rounded-lg border border-status-danger/40 bg-status-danger/5 p-4">
      <div>
        <div className="text-sm font-medium text-status-danger mb-2">Reset vault (destructive)</div>
        <p className="text-xs text-text-muted mb-2">
          This permanently deletes local vault data from this device, including vault items, notes, tasks, income records,
          folders, profile, app settings stored in the database, recovery configuration, biometric enrollment, and local
          key material. This action cannot be undone.
        </p>
        <p className="text-xs text-text-muted mb-2">
          <strong className="text-text-primary">Recommended before reset:</strong> export an encrypted backup using the
          &quot;Encrypted backup&quot; section above. Export is recommended but not required.
        </p>
        <p className="text-xs text-text-muted mb-3">
          Audit history is removed as part of vault reset. Secure deletion is best-effort, and some old data traces may still remain on your device.
        </p>

        <div className="space-y-3 max-w-md">
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">
              Type <span className="font-mono">{RESET_PHRASE}</span> to confirm
            </span>
            <input
              type="text"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder={RESET_PHRASE}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>

          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">Master password</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Enter your master password"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              autoComplete="current-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleReset()
              }}
            />
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg bg-status-danger text-white px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleReset()}
              disabled={!canReset}
            >
              {busy ? 'Resetting...' : 'Reset vault permanently'}
            </button>
          </div>

          {error && (
            <p className="text-xs text-status-danger" role="status">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
