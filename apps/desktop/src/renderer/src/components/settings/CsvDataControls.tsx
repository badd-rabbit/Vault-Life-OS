import { useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'

type PendingImportPreview = {
  importId: string
  totalRows: number
  validCount: number
  invalidCount: number
}

export function CsvDataControls(): JSX.Element {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [exportAcknowledge, setExportAcknowledge] = useState(false)
  const [exportNeedsReauth, setExportNeedsReauth] = useState(false)
  const [exportMasterPassword, setExportMasterPassword] = useState('')

  const [importNeedsReauth, setImportNeedsReauth] = useState(false)
  const [importMasterPassword, setImportMasterPassword] = useState('')
  const [pendingImport, setPendingImport] = useState<PendingImportPreview | null>(null)
  const [importCommitNeedsReauth, setImportCommitNeedsReauth] = useState(false)
  const [importCommitMasterPassword, setImportCommitMasterPassword] = useState('')

  async function handleDownloadTemplate(): Promise<void> {
    setError(null)
    setStatus(null)
    setBusy(true)
    try {
      const res = await ipcClient.csv.template()
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'vault-life-os-import-template.csv'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setStatus('CSV template downloaded. Template contains example headers only, no user data.')
    } catch {
      setError('Failed to generate CSV template.')
    } finally {
      setBusy(false)
    }
  }

  async function runExportPlaintext(): Promise<void> {
    const res = await ipcClient.csv.exportPlaintext(true, true)
    if (res.ok) {
      setStatus(`Plaintext CSV exported: ${res.basename} (${res.itemCount} items). Store it securely and delete it when no longer needed.`)
      setExportAcknowledge(false)
      setExportNeedsReauth(false)
      setExportMasterPassword('')
    } else if (res.cancelled) {
      setStatus('CSV export cancelled.')
    }
  }

  async function handleExportPlaintext(): Promise<void> {
    setError(null)
    setStatus(null)
    if (!exportAcknowledge) {
      setError('You must acknowledge the plaintext export warning before continuing.')
      return
    }
    setBusy(true)
    try {
      await runExportPlaintext()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setExportNeedsReauth(true)
        setError('Re-authentication required to export plaintext CSV.')
      } else {
        setError('Failed to export plaintext CSV.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleExportReauthAndRetry(): Promise<void> {
    if (!exportMasterPassword) {
      setError('Master password is required for re-authentication.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.reauth(exportMasterPassword)
      setExportMasterPassword('')
      setExportNeedsReauth(false)
      await runExportPlaintext()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setExportNeedsReauth(true)
        setError('Re-authentication required to export plaintext CSV.')
      } else if (msg.includes('Invalid master password')) {
        setError('Master password is incorrect.')
      } else {
        setError('Failed to export plaintext CSV.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function runImportPreview(): Promise<void> {
    const res = await ipcClient.csv.importPreview()
    if (res.ok) {
      setPendingImport({
        importId: res.importId,
        totalRows: res.totalRows,
        validCount: res.validCount,
        invalidCount: res.invalidCount
      })
      setImportNeedsReauth(false)
      setImportMasterPassword('')
      setStatus('CSV preview ready. Review counts before importing. Imported rows will be added as new items and encrypted immediately.')
    } else if (res.cancelled) {
      setStatus('CSV import cancelled.')
    }
  }

  async function handleImportPreview(): Promise<void> {
    setError(null)
    setStatus(null)
    setPendingImport(null)
    setImportCommitNeedsReauth(false)
    setImportCommitMasterPassword('')
    setBusy(true)
    try {
      await runImportPreview()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setImportNeedsReauth(true)
        setError('Re-authentication required to import CSV.')
      } else if (msg.includes('CSV_IMPORT_TOO_LARGE')) {
        setError('CSV file is too large (max 5 MB).')
      } else if (msg.includes('CSV_IMPORT_TOO_MANY_ROWS')) {
        setError('CSV has too many rows (max 5,000 data rows).')
      } else if (msg.includes('CSV_IMPORT_INVALID_TYPE')) {
        setError('Only .csv files are supported.')
      } else {
        setError('Failed to preview CSV import.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleImportReauthAndRetry(): Promise<void> {
    if (!importMasterPassword) {
      setError('Master password is required for re-authentication.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.reauth(importMasterPassword)
      setImportMasterPassword('')
      setImportNeedsReauth(false)
      await runImportPreview()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setImportNeedsReauth(true)
        setError('Re-authentication required to import CSV.')
      } else if (msg.includes('Invalid master password')) {
        setError('Master password is incorrect.')
      } else if (msg.includes('CSV_IMPORT_TOO_LARGE')) {
        setError('CSV file is too large (max 5 MB).')
      } else if (msg.includes('CSV_IMPORT_TOO_MANY_ROWS')) {
        setError('CSV has too many rows (max 5,000 data rows).')
      } else if (msg.includes('CSV_IMPORT_INVALID_TYPE')) {
        setError('Only .csv files are supported.')
      } else {
        setError('Failed to preview CSV import.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function runImportCommit(): Promise<void> {
    if (!pendingImport) return
    const res = await ipcClient.csv.importCommit(pendingImport.importId)
    setStatus(`CSV import complete: ${res.importedCount} imported, ${res.skippedInvalidCount} invalid rows skipped. Imported items were encrypted immediately.`)
    setPendingImport(null)
    setImportCommitNeedsReauth(false)
    setImportCommitMasterPassword('')
  }

  async function handleImportCommit(): Promise<void> {
    if (!pendingImport) return
    setBusy(true)
    setError(null)
    try {
      await runImportCommit()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setImportCommitNeedsReauth(true)
        setError('Re-authentication required to commit CSV import.')
      } else if (msg.includes('CSV_IMPORT_NOT_FOUND')) {
        setError('Import preview expired or was not found. Please preview the CSV again.')
        setPendingImport(null)
      } else {
        setError('Failed to import CSV.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleImportCommitReauthAndRetry(): Promise<void> {
    if (!importCommitMasterPassword) {
      setError('Master password is required for re-authentication.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await ipcClient.auth.reauth(importCommitMasterPassword)
      setImportCommitMasterPassword('')
      setImportCommitNeedsReauth(false)
      await runImportCommit()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setImportCommitNeedsReauth(true)
        setError('Re-authentication required to commit CSV import.')
      } else if (msg.includes('Invalid master password')) {
        setError('Master password is incorrect.')
      } else if (msg.includes('CSV_IMPORT_NOT_FOUND')) {
        setError('Import preview expired or was not found. Please preview the CSV again.')
        setPendingImport(null)
      } else {
        setError('Failed to import CSV.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="rounded-lg border border-border-subtle p-4 space-y-3">
        <div className="text-sm font-medium text-text-primary">CSV template</div>
        <p className="text-xs text-text-muted">
          Download a non-sensitive CSV template with example headers only. It contains no vault data or secrets.
        </p>
        <button
          type="button"
          className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
          onClick={() => void handleDownloadTemplate()}
          disabled={busy}
        >
          {busy ? 'Working...' : 'Download CSV template'}
        </button>
      </div>

      <div className="rounded-lg border border-status-warning/40 bg-status-warning/5 p-4 space-y-3">
        <div className="text-sm font-medium text-text-primary">Plaintext CSV export (gated escape hatch)</div>
        <p className="text-xs text-text-muted">
          Encrypted backup is the recommended backup format. Plaintext CSV export creates an unencrypted file containing
          vault secrets on disk. Export only when necessary, store it securely, and delete it when no longer needed.
          Master password, recovery codes, and vault keys are never exported.
        </p>
        <label className="flex items-start gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={exportAcknowledge}
            onChange={(e) => setExportAcknowledge(e.target.checked)}
            disabled={busy}
          />
          <span>I understand this exports secrets in plaintext and I am responsible for protecting the exported file.</span>
        </label>

        {exportNeedsReauth && (
          <label className="block max-w-md">
            <span className="text-xs text-text-secondary mb-1 block">Master password (re-authentication required)</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Master password"
              value={exportMasterPassword}
              onChange={(e) => setExportMasterPassword(e.target.value)}
              autoComplete="current-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleExportReauthAndRetry()
              }}
            />
          </label>
        )}

        <div className="flex gap-2">
          {exportNeedsReauth ? (
            <button
              type="button"
              className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleExportReauthAndRetry()}
              disabled={busy}
            >
              {busy ? 'Exporting...' : 'Re-authenticate and export CSV'}
            </button>
          ) : (
            <button
              type="button"
              className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleExportPlaintext()}
              disabled={busy || !exportAcknowledge}
            >
              {busy ? 'Exporting...' : 'Export plaintext CSV'}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border-subtle p-4 space-y-3">
        <div className="text-sm font-medium text-text-primary">CSV import (gated)</div>
        <p className="text-xs text-text-muted">
          Import vault items from a CSV file. Import is gated: re-authentication required, strict validation, dry-run
          preview (counts only), max 5 MB / 5,000 rows, .csv only. Imported rows are added as new items with new IDs and
          never overwrite existing items. Valid rows are encrypted immediately through the normal vault path.
        </p>

        {importNeedsReauth && (
          <label className="block max-w-md">
            <span className="text-xs text-text-secondary mb-1 block">Master password (re-authentication required)</span>
            <input
              type="password"
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Master password"
              value={importMasterPassword}
              onChange={(e) => setImportMasterPassword(e.target.value)}
              autoComplete="current-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleImportReauthAndRetry()
              }}
            />
          </label>
        )}

        <div className="flex gap-2">
          {importNeedsReauth ? (
            <button
              type="button"
              className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleImportReauthAndRetry()}
              disabled={busy}
            >
              {busy ? 'Checking...' : 'Re-authenticate and preview CSV'}
            </button>
          ) : (
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleImportPreview()}
              disabled={busy}
            >
              {busy ? 'Checking...' : 'Select CSV and preview import'}
            </button>
          )}
        </div>

        {pendingImport && (
          <div className="rounded-md border border-border-subtle bg-surface-elevated p-3 space-y-2 text-xs text-text-secondary">
            <div className="font-medium text-text-primary">Dry-run preview (counts only)</div>
            <div>Total rows: {pendingImport.totalRows}</div>
            <div>Valid rows to import as new items: {pendingImport.validCount}</div>
            <div>Invalid rows (will be skipped): {pendingImport.invalidCount}</div>
            <p className="text-text-muted">No existing items will be overwritten. Imported items receive new IDs.</p>

            {importCommitNeedsReauth && (
              <label className="block max-w-md pt-1">
                <span className="text-xs text-text-secondary mb-1 block">Master password (re-authentication required)</span>
                <input
                  type="password"
                  className="w-full rounded-lg border border-border-subtle bg-surface-base px-3 py-2 text-sm"
                  placeholder="Master password"
                  value={importCommitMasterPassword}
                  onChange={(e) => setImportCommitMasterPassword(e.target.value)}
                  autoComplete="current-password"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleImportCommitReauthAndRetry()
                  }}
                />
              </label>
            )}

            <div className="flex gap-2 pt-1">
              {importCommitNeedsReauth ? (
                <button
                  type="button"
                  className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
                  onClick={() => void handleImportCommitReauthAndRetry()}
                  disabled={busy}
                >
                  {busy ? 'Importing...' : 'Re-authenticate and import'}
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded-lg bg-accent-primary text-accent-contrast px-3 py-2 text-sm disabled:opacity-50"
                  onClick={() => void handleImportCommit()}
                  disabled={busy || pendingImport.validCount === 0}
                >
                  {busy ? 'Importing...' : 'Confirm import'}
                </button>
              )}
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
                onClick={() => setPendingImport(null)}
                disabled={busy}
              >
                Cancel
              </button>
            </div>
          </div>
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
  )
}
