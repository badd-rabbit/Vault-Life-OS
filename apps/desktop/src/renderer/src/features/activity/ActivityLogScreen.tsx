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
  }, [query])

  function onFilterChange(nextEventType: AuditEventType | '', nextResult: 'success' | 'failure' | ''): void {
    setOffset(0)
    setEventType(nextEventType)
    setResult(nextResult)
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">Activity log</h1>
        <p className="text-sm text-text-muted mt-1">
          Metadata-only audit events. Sensitive values, secrets, and file paths are not shown.
        </p>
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
    </div>
  )
}
