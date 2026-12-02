import { useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'

export function BackupExportControls(): JSX.Element {
  const [exportPassphrase, setExportPassphrase] = useState('')
  const [confirmPassphrase, setConfirmPassphrase] = useState('')
  const [masterPassword, setMasterPassword] = useState('')
  const [needsReauth, setNeedsReauth] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function clearPassphrases(): void {
    setExportPassphrase('')
    setConfirmPassphrase('')
  }

  async function runExport(): Promise<void> {
    const res = await ipcClient.backup.export(exportPassphrase, confirmPassphrase)
    if (res.ok) {
      setStatus(`Exported encrypted backup: ${res.basename}`)
      clearPassphrases()
      setNeedsReauth(false)
      setMasterPassword('')
    } else if (res.cancelled) {
      setStatus('Export cancelled.')
    }
  }

  async function handleExport(): Promise<void> {
    setError(null)
    setStatus(null)
    if (exportPassphrase.length < 8) {
      setError('Export passphrase must be at least 8 characters.')
      return
    }
    if (exportPassphrase !== confirmPassphrase) {
      setError('Export passphrases do not match.')
      return
    }
    setBusy(true)
    try {
      await runExport()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setNeedsReauth(true)
        setError('Re-authentication required to export backup.')
      } else {
        setError('Failed to export encrypted backup.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleReauthAndRetry(): Promise<void> {
    if (!masterPassword) {
      setError('Master password is required for re-authentication.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.reauth(masterPassword)
      setMasterPassword('')
      setNeedsReauth(false)
      await runExport()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setNeedsReauth(true)
        setError('Re-authentication required to export backup.')
      } else if (msg.includes('Invalid master password')) {
        setError('Master password is incorrect.')
      } else {
        setError('Failed to export encrypted backup.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2">Encrypted backup</div>
        <p className="text-xs text-text-muted mb-3">
          Export an encrypted backup file (AES-256-GCM + Argon2id). The export passphrase is not your master password and
          cannot be recovered if lost.
        </p>

        <div className="space-y-3 max-w-md">
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">Export passphrase</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Min 8 characters"
              value={exportPassphrase}
              onChange={(e) => setExportPassphrase(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="block">
            <span className="text-xs text-text-secondary mb-1 block">Confirm export passphrase</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Confirm export passphrase"
              value={confirmPassphrase}
              onChange={(e) => setConfirmPassphrase(e.target.value)}
              autoComplete="new-password"
            />
          </label>

          {needsReauth && (
            <label className="block">
              <span className="text-xs text-text-secondary mb-1 block">Master password (re-authentication required)</span>
              <input
                type="password"
                className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
                placeholder="Master password"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                autoComplete="current-password"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleReauthAndRetry()
                }}
              />
            </label>
          )}

          <div className="flex gap-2">
            {needsReauth ? (
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleReauthAndRetry()}
                disabled={busy}
              >
                {busy ? 'Exporting...' : 'Re-authenticate and export'}
              </button>
            ) : (
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleExport()}
                disabled={busy || !exportPassphrase || !confirmPassphrase}
              >
                {busy ? 'Exporting...' : 'Export encrypted backup'}
              </button>
            )}
          </div>

          {error && (
            <p className="text-xs text-status-danger" role="status">
              {error}
            </p>
          )}
          {status && (
            <p className="text-xs text-text-secondary" role="status">
              {status}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
