import { useEffect, useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'

type ViewState = 'idle' | 'reauth' | 'show-code'

export function RecoveryControls(): JSX.Element {
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [view, setView] = useState<ViewState>('idle')
  const [masterPassword, setMasterPassword] = useState('')
  const [pendingAction, setPendingAction] = useState<'generate' | null>(null)
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function refreshStatus(): Promise<void> {
    try {
      const status = await ipcClient.auth.recoveryStatus()
      setConfigured(status.configured)
      setStatusError(null)
    } catch {
      setStatusError('Unable to load recovery status.')
    }
  }

  useEffect(() => {
    void refreshStatus()
  }, [])

  function resetTransient(): void {
    setMasterPassword('')
    setError(null)
    setMessage(null)
  }

  async function runGenerate(): Promise<void> {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const res = await ipcClient.auth.recoveryGenerate()
      setRecoveryCode(res.recoveryCode)
      setView('show-code')
      setMasterPassword('')
      await refreshStatus()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setPendingAction('generate')
        setView('reauth')
      } else {
        setError('Failed to generate recovery code.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleGenerateClick(): Promise<void> {
    resetTransient()
    await runGenerate()
  }

  async function handleReauthSubmit(): Promise<void> {
    if (!masterPassword || busy) return
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.reauth(masterPassword)
      setMasterPassword('')
      setView('idle')
      if (pendingAction === 'generate') {
        setPendingAction(null)
        await runGenerate()
      }
    } catch {
      setError('Re-authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopy(): Promise<void> {
    if (!recoveryCode) return
    try {
      await navigator.clipboard.writeText(recoveryCode)
      setMessage('Recovery code copied. Store it securely.')
    } catch {
      setMessage('Copy failed. Please copy the code manually.')
    }
  }

  function handleAcknowledged(): void {
    setRecoveryCode(null)
    setView('idle')
    setMessage(null)
    setError(null)
  }

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-2">Recovery code</div>
        <p className="text-xs text-text-muted mb-3">
          Generate a recovery code in case you forget your master password. The code is shown once and can be used to set
          a new master password.
        </p>

        {statusError && (
          <p className="text-xs text-status-danger mb-2" role="status">
            {statusError}
          </p>
        )}

        {configured !== null && (
          <p className="text-xs text-text-secondary mb-3" role="status">
            {configured ? 'Recovery code is configured.' : 'No recovery code configured.'}
          </p>
        )}

        {view === 'show-code' && recoveryCode ? (
          <div className="rounded-lg border border-border-subtle bg-surface-elevated p-4 space-y-3">
            <p className="text-sm text-text-primary font-medium">Save this recovery code now</p>
            <p className="text-xs text-text-muted">
              This code is shown only once. Store it in a safe place. Anyone with this code and access to this vault can
              recover it.
            </p>
            <div className="rounded-md bg-surface-bg border border-border-subtle px-3 py-2 font-mono text-sm tracking-wide break-all">
              {recoveryCode}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm bg-surface-card hover:bg-surface-bg"
                onClick={() => void handleCopy()}
              >
                Copy code
              </button>
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm"
                onClick={handleAcknowledged}
              >
                I saved it
              </button>
            </div>
            {message && (
              <p className="text-xs text-text-secondary" role="status">
                {message}
              </p>
            )}
          </div>
        ) : view === 'reauth' ? (
          <div className="rounded-lg border border-border-subtle bg-surface-elevated p-4 space-y-3 max-w-md">
            <p className="text-sm text-text-primary font-medium">Confirm your master password</p>
            <p className="text-xs text-text-muted">Re-authentication is required before generating a recovery code.</p>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-card px-3 py-2 text-sm"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              placeholder="Master password"
              aria-label="Master password for re-authentication"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleReauthSubmit()
              }}
            />
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleReauthSubmit()}
                disabled={busy || !masterPassword}
              >
                Continue
              </button>
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
                onClick={() => {
                  setView('idle')
                  setPendingAction(null)
                  setMasterPassword('')
                  setError(null)
                }}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
            {error && (
              <p className="text-xs text-status-danger" role="status">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm bg-surface-elevated hover:bg-surface-bg disabled:opacity-50"
              onClick={() => void handleGenerateClick()}
              disabled={busy}
            >
              {configured ? 'Regenerate recovery code' : 'Generate recovery code'}
            </button>
          </div>
        )}

        {error && view !== 'reauth' && (
          <p className="text-xs text-status-danger mt-2" role="status">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
