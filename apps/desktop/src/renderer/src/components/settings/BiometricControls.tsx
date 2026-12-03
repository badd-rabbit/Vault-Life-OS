import { useCallback, useEffect, useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'
import type { AuthBiometricStatusResponse } from '@shared/ipc/contracts'
import { BiometricScanPrompt, type BiometricScanState } from '../auth/BiometricScanPrompt'

export function BiometricControls(): JSX.Element {
  const [status, setStatus] = useState<AuthBiometricStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scanState, setScanState] = useState<BiometricScanState>('idle')
  const [scanError, setScanError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setStatus(await ipcClient.auth.biometricStatus())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load biometric status')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function handleEnroll(): Promise<void> {
    setBusy(true)
    setError(null)
    setScanError(null)
    setScanState('scanning')
    try {
      await ipcClient.auth.biometricEnroll()
      setScanState('success')
      await new Promise((r) => setTimeout(r, 500))
      setScanState('idle')
      await refresh()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to enable biometrics'
      setScanError(msg)
      setScanState('error')
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function handleDisable(): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.biometricDisable()
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to disable biometrics')
    } finally {
      setBusy(false)
    }
  }

  const platformLabel =
    status?.platform === 'macos' ? 'Touch ID / macOS biometrics' : status?.platform === 'windows' ? 'Windows Hello / biometrics' : 'Biometrics'

  return (
    <div className="space-y-3 max-w-2xl">
      <div>
        <div className="text-sm font-medium text-text-primary mb-1">Biometric unlock</div>
        <p className="text-xs text-text-muted mb-3">
          Use your device biometrics to unlock the vault where supported. Master password remains available as fallback.
        </p>

        {loading ? (
          <p className="text-sm text-text-secondary" role="status">Loading biometric status…</p>
        ) : status ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-border-subtle bg-surface-elevated p-3 text-sm">
              <div><span className="text-text-muted">Platform:</span> {platformLabel}</div>
              <div><span className="text-text-muted">Supported:</span> {status.supported ? 'Yes' : 'No'}</div>
              <div><span className="text-text-muted">Enrolled:</span> {status.enrolled ? 'Yes' : 'No'}</div>
              {!status.supported && status.reason && (
                <p className="text-xs text-text-muted mt-2">{status.reason}</p>
              )}
            </div>

            {status.supported && !status.enrolled && (scanState === 'scanning' || scanState === 'success' || scanState === 'error') && (
              <BiometricScanPrompt
                state={scanState}
                label="Enable biometrics"
                errorMessage={scanError}
                onRetry={() => void handleEnroll()}
              />
            )}

            {status.supported && !status.enrolled && scanState !== 'scanning' && scanState !== 'success' && (
              <button
                type="button"
                className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleEnroll()}
                disabled={busy}
              >
                {busy ? 'Enabling…' : 'Enable biometrics'}
              </button>
            )}

            {status.supported && status.enrolled && (
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-4 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleDisable()}
                disabled={busy}
              >
                {busy ? 'Disabling…' : 'Disable biometrics'}
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-text-secondary">Biometric status unavailable.</p>
        )}

        {error && (
          <p className="text-xs text-status-danger mt-2" role="status">{error}</p>
        )}
      </div>
    </div>
  )
}
