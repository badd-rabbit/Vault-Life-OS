import { Fingerprint, CheckCircle2, XCircle } from 'lucide-react'

export type BiometricScanState = 'idle' | 'scanning' | 'success' | 'error'

interface BiometricScanPromptProps {
  state: BiometricScanState
  label?: string
  errorMessage?: string | null
  onRetry?: () => void
  onCancel?: () => void
  showCancel?: boolean
}

export function BiometricScanPrompt({
  state,
  label = 'Biometric unlock',
  errorMessage,
  onRetry,
  onCancel,
  showCancel = false
}: BiometricScanPromptProps): JSX.Element {
  const isScanning = state === 'scanning'
  const isSuccess = state === 'success'
  const isError = state === 'error'

  return (
    <div className="rounded-xl border border-border-subtle bg-surface-elevated p-4" role="status" aria-live="polite">
      <div className="flex items-center gap-4">
        <div
          className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border ${
            isSuccess
              ? 'border-status-success/40 bg-status-success/10 text-status-success'
              : isError
                ? 'border-status-danger/40 bg-status-danger/10 text-status-danger'
                : 'border-accent-primary/30 bg-accent-primary/10 text-accent-primary'
          }`}
          aria-hidden="true"
        >
          {isScanning && (
            <span className="absolute inset-0 rounded-full border-2 border-accent-primary/40 animate-[ping_2.2s_ease-in-out_infinite] motion-reduce:animate-none" />
          )}
          {isSuccess ? <CheckCircle2 size={28} /> : isError ? <XCircle size={28} /> : <Fingerprint size={28} className={isScanning ? 'animate-[pulse_2s_ease-in-out_infinite] motion-reduce:animate-none' : ''} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-text-primary">{label}</div>
          <div className="text-xs text-text-muted mt-1">
            {isScanning && 'Scanning fingerprint… Confirm with your device biometric prompt.'}
            {isSuccess && 'Biometric verification successful.'}
            {isError && (errorMessage || 'Biometric verification failed.')}
            {state === 'idle' && 'Use your device biometric to unlock.'}
          </div>
        </div>
      </div>
      {(isError || state === 'idle') && (onRetry || (showCancel && onCancel)) && (
        <div className="mt-3 flex gap-2">
          {onRetry && (
            <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm" onClick={onRetry}>
              Try biometrics again
            </button>
          )}
          {showCancel && onCancel && (
            <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  )
}
