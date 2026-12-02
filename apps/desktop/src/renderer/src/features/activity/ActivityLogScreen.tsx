import { useEffect, useMemo, useState } from 'react'
import { AUDIT_EVENT_TYPES, type AuditEventType } from '@shared/domain/audit'
import type { ActivityListResponse, AuditEventDto } from '@shared/ipc/contracts'
import { ipcClient } from '../../lib/ipc-client'
import {
  getActivityEventIcon,
  getActivityEventTypeLabel,
  getActivityItemIcon,
  getActivityItemLabel,
  getActivityLabel
} from './activity-labels'

const PAGE_SIZE = 25

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

function formatMetadataValue(value: string | number | boolean | null): string {
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

function MetadataDetails({ metadata }: { metadata: AuditEventDto['metadata'] }): JSX.Element | null {
  const entries = Object.entries(metadata ?? {})
  if (entries.length === 0) return null
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs text-text-muted hover:text-text-secondary">
        Details ({entries.length})
      </summary>
      <dl className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {entries.map(([key, value]) => {
          const rendered = formatMetadataValue(value)
          const capped = rendered.length > 120 ? `${rendered.slice(0, 120)}…` : rendered
          return (
            <div key={key} className="flex gap-2 min-w-0">
              <dt className="text-text-muted shrink-0">{key}:</dt>
              <dd className="text-text-secondary break-words min-w-0">{capped}</dd>
            </div>
          )
        })}
      </dl>
    </details>
  )
}

export function ActivityLogScreen(): JSX.Element {
  const [items, setItems] = useState<AuditEventDto[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [eventType, setEventType] = useState<AuditEventType | ''>('')
  const [result, setResult] = useState<'success' | 'failure' | ''>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearConfirmed, setClearConfirmed] = useState(false)
  const [clearBusy, setClearBusy] = useState(false)
  const [clearError, setClearError] = useState<string | null>(null)
  const [clearNeedsReauth, setClearNeedsReauth] = useState(false)
  const [clearMasterPassword, setClearMasterPassword] = useState('')
  const [refreshToken, setRefreshToken] = useState(0)

  const page = Math.floor(offset / PAGE_SIZE) + 1
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const query = useMemo(
    () => ({
      limit: PAGE_SIZE,
      offset,
      ...(eventType ? { eventType } : {}),
      ...(result ? { result } : {})
    }),
    [offset, eventType, result]
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    void ipcClient.activity
      .list(query)
      .then((res: ActivityListResponse) => {
        if (cancelled) return
        setItems(res.items)
        setTotal(res.total)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        const msg = e instanceof Error ? e.message : String(e)
        if (msg.includes('Vault is locked')) {
          setError('Vault is locked. Unlock to view activity.')
        } else {
          setError('Failed to load activity log.')
        }
        setItems([])
        setTotal(0)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [query, refreshToken])

  function onFilterChange(nextEventType: AuditEventType | '', nextResult: 'success' | 'failure' | ''): void {
    setOffset(0)
    setEventType(nextEventType)
    setResult(nextResult)
  }

  function openClearDialog(): void {
    setClearError(null)
    setClearConfirmed(false)
    setClearNeedsReauth(false)
    setClearMasterPassword('')
    setClearOpen(true)
  }

  function closeClearDialog(): void {
    if (clearBusy) return
    setClearOpen(false)
    setClearError(null)
    setClearConfirmed(false)
    setClearNeedsReauth(false)
    setClearMasterPassword('')
  }

  useEffect(() => {
    if (!clearOpen) return
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape' && !clearBusy) {
        setClearOpen(false)
        setClearError(null)
        setClearConfirmed(false)
        setClearNeedsReauth(false)
        setClearMasterPassword('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clearOpen, clearBusy])

  async function handleExportBeforeClear(): Promise<void> {
    setClearError(null)
    setClearBusy(true)
    try {
      const res = await ipcClient.activity.export()
      if (!res.ok && !res.cancelled) {
        setClearError('Failed to export activity log.')
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED') || msg.includes('Vault is locked')) {
        setClearNeedsReauth(true)
        setClearError('Re-authentication required before exporting the activity log.')
      } else {
        setClearError('Failed to export activity log.')
      }
    } finally {
      setClearBusy(false)
    }
  }

  async function runClear(): Promise<void> {
    await ipcClient.activity.clear(true)
    setClearOpen(false)
    setClearConfirmed(false)
    setClearNeedsReauth(false)
    setClearMasterPassword('')
    setClearError(null)
    setOffset(0)
    setRefreshToken((t) => t + 1)
  }

  async function handleClear(): Promise<void> {
    setClearError(null)
    if (!clearConfirmed) {
      setClearError('Please confirm that you understand this action is irreversible.')
      return
    }
    setClearBusy(true)
    try {
      await runClear()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setClearNeedsReauth(true)
        setClearError('Re-authentication required to clear the activity log.')
      } else if (msg.includes('CONFIRMATION_REQUIRED')) {
        setClearError('Please confirm that you understand this action is irreversible.')
      } else {
        setClearError('Failed to clear activity log.')
      }
    } finally {
      setClearBusy(false)
    }
  }

  async function handleClearReauthAndRetry(): Promise<void> {
    if (!clearMasterPassword) {
      setClearError('Master password is required for re-authentication.')
      return
    }
    if (!clearConfirmed) {
      setClearError('Please confirm that you understand this action is irreversible.')
      return
    }
    setClearBusy(true)
    setClearError(null)
    try {
      await ipcClient.auth.reauth(clearMasterPassword)
      setClearMasterPassword('')
      setClearNeedsReauth(false)
      await runClear()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        setClearNeedsReauth(true)
        setClearError('Re-authentication required to clear the activity log.')
      } else if (msg.includes('Invalid master password')) {
        setClearError('Master password is incorrect.')
      } else {
        setClearError('Failed to clear activity log.')
      }
    } finally {
      setClearBusy(false)
    }
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Activity log</h1>
          <p className="text-sm text-text-muted mt-1">
            Metadata-only audit events. Sensitive values, secrets, and file paths are not shown.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-status-danger/40 px-3 py-2 text-sm text-status-danger hover:bg-status-danger/10 disabled:opacity-50"
          onClick={openClearDialog}
          disabled={loading || clearBusy}
        >
          Clear activity log
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end" aria-label="Activity filters">
        <label className="block">
          <span className="text-xs text-text-secondary mb-1 block">Event type</span>
          <select
            className="rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm min-w-48"
            value={eventType}
            onChange={(e) => onFilterChange(e.target.value as AuditEventType | '', result)}
            aria-label="Filter by event type"
          >
            <option value="">All event types</option>
            {AUDIT_EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {getActivityEventTypeLabel(t)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs text-text-secondary mb-1 block">Result</span>
          <select
            className="rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm min-w-40"
            value={result}
            onChange={(e) => onFilterChange(eventType, e.target.value as 'success' | 'failure' | '')}
            aria-label="Filter by result"
          >
            <option value="">All results</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
          </select>
        </label>
      </div>

      <div aria-live="polite" className="text-xs text-text-muted" role="status">
        {loading ? 'Loading activity…' : `${total} event${total === 1 ? '' : 's'}`}
      </div>

      {error && (
        <p className="text-sm text-status-danger" role="status">
          {error}
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-lg border border-border-subtle p-4 text-sm text-text-muted">
          No activity found for the selected filters.
        </div>
      )}

      {!error && items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="w-full text-sm">
            <thead className="bg-surface-elevated text-text-secondary">
              <tr>
                <th className="text-left font-medium px-3 py-2">Time</th>
                <th className="text-left font-medium px-3 py-2">Event</th>
                <th className="text-left font-medium px-3 py-2">Result</th>
                <th className="text-left font-medium px-3 py-2">Item</th>
              </tr>
            </thead>
            <tbody>
              {items.map((event) => {
                const label = getActivityLabel(event)
                const EventIcon = getActivityEventIcon(event.eventType)
                const ItemIcon = getActivityItemIcon(event)
                const itemLabel = getActivityItemLabel(event)
                const shortId = event.itemId ? `${event.itemId.slice(0, 8)}…` : null
                return (
                <tr key={event.id} className="border-t border-border-subtle align-top">
                  <td className="px-3 py-2 text-text-secondary whitespace-nowrap">{formatTimestamp(event.createdAt)}</td>
                  <td className="px-3 py-2 text-text-primary">
                    <div className="flex items-start gap-2">
                      <EventIcon className="h-4 w-4 mt-0.5 text-text-muted shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div>{label.primary}</div>
                        {label.secondary && <div className="text-xs text-text-muted mt-0.5">{label.secondary}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={event.result === 'success' ? 'text-status-success' : 'text-status-danger'}
                      aria-label={event.result === 'success' ? 'Success' : 'Failure'}
                    >
                      {event.result === 'success' ? 'Success' : 'Failure'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-text-secondary min-w-64">
                    <div className="space-y-1">
                      {(itemLabel || shortId) && (
                        <div className="flex items-center gap-2 text-xs">
                          <ItemIcon className="h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
                          <span className="text-text-secondary">
                            {itemLabel ?? 'Item'}
                            {shortId && <span className="text-text-muted font-mono"> · {shortId}</span>}
                          </span>
                        </div>
                      )}
                      <MetadataDetails metadata={event.metadata} />
                      {!itemLabel && !shortId && !event.metadata && (
                        <span className="text-xs text-text-muted">No details</span>
                      )}
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-text-muted">
          Page {page} of {pageCount}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            disabled={loading || offset === 0}
          >
            Previous
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => setOffset(offset + PAGE_SIZE)}
            disabled={loading || offset + PAGE_SIZE >= total}
          >
            Next
          </button>
        </div>
      </div>

      {clearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-activity-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-border-subtle bg-surface-elevated p-5 space-y-4 shadow-lg">
            <div>
              <h2 id="clear-activity-title" className="text-lg font-semibold text-text-primary">
                Clear activity log
              </h2>
              <p className="text-sm text-text-muted mt-2">
                This will permanently delete all metadata-only activity log history from this device. This action cannot
                be undone. A metadata-only clear event will be recorded after the clear completes.
              </p>
              <p className="text-xs text-text-muted mt-2">
                Optional: export a metadata-only JSON copy before clearing. The export contains only the same safe
                metadata already shown in the Activity Log (no secrets, passwords, recovery codes, keys, or file paths).
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
                onClick={() => void handleExportBeforeClear()}
                disabled={clearBusy}
              >
                Export metadata-only JSON
              </button>
            </div>

            <label className="flex items-start gap-2 text-sm text-text-primary">
              <input
                type="checkbox"
                className="mt-1"
                checked={clearConfirmed}
                onChange={(e) => setClearConfirmed(e.target.checked)}
                disabled={clearBusy}
              />
              <span>I understand this will permanently clear activity log history and cannot be undone.</span>
            </label>

            {clearNeedsReauth && (
              <label className="block">
                <span className="text-xs text-text-secondary mb-1 block">Master password (re-authentication required)</span>
                <input
                  type="password"
                  className="w-full rounded-lg border border-border-subtle bg-surface-base px-3 py-2 text-sm"
                  placeholder="Master password"
                  value={clearMasterPassword}
                  onChange={(e) => setClearMasterPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={clearBusy}
                />
              </label>
            )}

            {clearError && (
              <p className="text-sm text-status-danger" role="status">
                {clearError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
                onClick={closeClearDialog}
                disabled={clearBusy}
              >
                Cancel
              </button>
              {clearNeedsReauth ? (
                <button
                  type="button"
                  className="rounded-lg bg-status-danger px-3 py-2 text-sm text-white disabled:opacity-50"
                  onClick={() => void handleClearReauthAndRetry()}
                  disabled={clearBusy || !clearConfirmed}
                >
                  {clearBusy ? 'Clearing…' : 'Re-auth and clear'}
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded-lg bg-status-danger px-3 py-2 text-sm text-white disabled:opacity-50"
                  onClick={() => void handleClear()}
                  disabled={clearBusy || !clearConfirmed}
                >
                  {clearBusy ? 'Clearing…' : 'Clear activity log'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
