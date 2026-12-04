import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type {
  AuthBiometricStatusResponse,
  AuthReauthStatusResponse,
  AuthStatusResponse,
  IncomeAggregationsResponse,
  TaskProjectionsResponse,
  VaultItemSummaryDto
} from '@shared/ipc/contracts'
import { DashboardWidget } from './DashboardWidget'
import { WorldClocksWidget } from './WorldClocksWidget'
import { IncomeActivityChart } from './IncomeActivityChart'
import { ScrollReveal } from '../../components/ui/ScrollReveal'
import { getPrimaryCopyActionLabel, getPrimaryCopyField, getRecentCredentialSummaries } from './dashboard-utils'

function statusLabel(status: string): string {
  if (status === 'todo') return 'To Do'
  if (status === 'in_progress') return 'In Progress'
  if (status === 'completed') return 'Completed'
  return status
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function currencyLabel(currency: string): string {
  return currency === 'NO_CURRENCY' ? 'No currency' : currency
}

function vaultTypeLabel(type: VaultItemSummaryDto['type']): string {
  if (type === 'password_login') return 'Password / Login'
  if (type === 'secure_note') return 'Secure Note'
  if (type === 'payment_card') return 'Payment Card'
  if (type === 'identity') return 'Identity'
  return type
}

function formatUpdatedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

function TaskProjectionList({ items }: { items: TaskProjectionsResponse['upcoming'] }): JSX.Element {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border border-border-subtle bg-surface-elevated p-2">
          <p className="text-sm text-text-primary break-words">{item.title}</p>
          <div className="mt-1 flex flex-wrap gap-1 text-xs text-text-secondary">
            <span className="rounded-full border border-border-subtle px-2 py-0.5">{item.date}</span>
            <span className="rounded-full border border-border-subtle px-2 py-0.5">{statusLabel(item.status)}</span>
            {item.priority && <span className="rounded-full border border-border-subtle px-2 py-0.5">Priority: {item.priority}</span>}
          </div>
        </li>
      ))}
    </ul>
  )
}

interface ProtectionStatus {
  auth: AuthStatusResponse
  biometric: AuthBiometricStatusResponse
  reauth: AuthReauthStatusResponse
}

export function DashboardScreen(): JSX.Element {
  const [projections, setProjections] = useState<TaskProjectionsResponse | null>(null)
  const [taskLoading, setTaskLoading] = useState(true)
  const [taskError, setTaskError] = useState<string | null>(null)

  const [incomeAgg, setIncomeAgg] = useState<IncomeAggregationsResponse | null>(null)
  const [incomeLoading, setIncomeLoading] = useState(true)
  const [incomeError, setIncomeError] = useState<string | null>(null)
  const [selectedChartCurrency, setSelectedChartCurrency] = useState<string | null>(null)

  const [recentCredentials, setRecentCredentials] = useState<VaultItemSummaryDto[]>([])
  const [recentLoading, setRecentLoading] = useState(true)
  const [recentError, setRecentError] = useState<string | null>(null)

  const [protection, setProtection] = useState<ProtectionStatus | null>(null)
  const [protectionLoading, setProtectionLoading] = useState(true)
  const [protectionError, setProtectionError] = useState<string | null>(null)

  const navigate = useNavigate()
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)
  const [reauthOpen, setReauthOpen] = useState(false)
  const [reauthPassword, setReauthPassword] = useState('')
  const [reauthError, setReauthError] = useState<string | null>(null)
  const [pendingCopy, setPendingCopy] = useState<{ id: string; fieldKey: string; title: string } | null>(null)
  const reauthDialogRef = useRef<HTMLDivElement | null>(null)
  const reauthTriggerRef = useRef<HTMLElement | null>(null)

  const loadProjections = useCallback(async () => {
    setTaskLoading(true)
    setTaskError(null)
    try {
      const res = await ipcClient.task.projections({ upcomingWindowDays: 7, limitPerGroup: 5 })
      setProjections(res)
    } catch (e) {
      setTaskError(cleanErrorMessage(e))
    } finally {
      setTaskLoading(false)
    }
  }, [])

  const loadIncomeAggregations = useCallback(async () => {
    setIncomeLoading(true)
    setIncomeError(null)
    try {
      const res = await ipcClient.income.aggregations()
      setIncomeAgg(res)
      setSelectedChartCurrency((prev) => {
        if (prev && res.totalsByCurrency.some((b) => b.currency === prev)) return prev
        const defaultBucket = [...res.totalsByCurrency].sort((a, b) => {
          if (b.recordCountAllTime !== a.recordCountAllTime) return b.recordCountAllTime - a.recordCountAllTime
          return a.currency.localeCompare(b.currency)
        })[0]
        return defaultBucket?.currency ?? null
      })
    } catch (e) {
      setIncomeError(cleanErrorMessage(e))
    } finally {
      setIncomeLoading(false)
    }
  }, [])

  const loadRecentCredentials = useCallback(async () => {
    setRecentLoading(true)
    setRecentError(null)
    try {
      const items = await ipcClient.vault.list()
      setRecentCredentials(getRecentCredentialSummaries(items, 5))
    } catch (e) {
      setRecentError(cleanErrorMessage(e))
    } finally {
      setRecentLoading(false)
    }
  }, [])

  const loadProtectionStatus = useCallback(async () => {
    setProtectionLoading(true)
    setProtectionError(null)
    try {
      const [auth, biometric, reauth] = await Promise.all([
        ipcClient.auth.status(),
        ipcClient.auth.biometricStatus(),
        ipcClient.auth.reauthStatus()
      ])
      setProtection({ auth, biometric, reauth })
    } catch (e) {
      setProtectionError(cleanErrorMessage(e))
    } finally {
      setProtectionLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadProjections()
  }, [loadProjections])

  useEffect(() => {
    void loadIncomeAggregations()
  }, [loadIncomeAggregations])

  useEffect(() => {
    void loadRecentCredentials()
  }, [loadRecentCredentials])

  useEffect(() => {
    void loadProtectionStatus()
  }, [loadProtectionStatus])

  function openCredential(item: VaultItemSummaryDto) {
    setActionFeedback(null)
    navigate(`/locker?open=${encodeURIComponent(item.id)}`)
  }

  async function performCopy(id: string, fieldKey: string, title: string) {
    await ipcClient.vault.copyField(id, fieldKey)
    setActionFeedback(`Copied ${primaryCopyLabelForField(fieldKey)} for "${title}" to clipboard.`)
  }

  function primaryCopyLabelForField(fieldKey: string): string {
    if (fieldKey === 'password') return 'password'
    if (fieldKey === 'cardNumber') return 'card number'
    if (fieldKey === 'idNumber') return 'ID number'
    return 'field'
  }

  function openReauthDialog(pending: { id: string; fieldKey: string; title: string }) {
    reauthTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPendingCopy(pending)
    setReauthPassword('')
    setReauthError(null)
    setReauthOpen(true)
  }

  const closeReauthDialog = useCallback(() => {
    setReauthOpen(false)
    setPendingCopy(null)
    setReauthPassword('')
    setReauthError(null)
    const trigger = reauthTriggerRef.current
    reauthTriggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }, [])

  async function handleCopyCredential(item: VaultItemSummaryDto) {
    const fieldKey = getPrimaryCopyField(item.type)
    if (!fieldKey) return
    setActionFeedback(null)
    try {
      await performCopy(item.id, fieldKey, item.title)
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) {
        openReauthDialog({ id: item.id, fieldKey, title: item.title })
        return
      }
      setActionFeedback(msg)
    }
  }

  async function submitReauth() {
    if (!pendingCopy) return
    setReauthError(null)
    try {
      await ipcClient.auth.reauth(reauthPassword)
      const pending = pendingCopy
      closeReauthDialog()
      await performCopy(pending.id, pending.fieldKey, pending.title)
    } catch (e) {
      setReauthError(cleanErrorMessage(e))
    }
  }

  async function submitReauthBiometric() {
    if (!pendingCopy) return
    setReauthError(null)
    try {
      await ipcClient.auth.reauthBiometric()
      const pending = pendingCopy
      closeReauthDialog()
      await performCopy(pending.id, pending.fieldKey, pending.title)
    } catch (e) {
      setReauthError(cleanErrorMessage(e))
    }
  }

  useEffect(() => {
    if (!reauthOpen) return
    const dialog = reauthDialogRef.current
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
    ;(focusable?.[0] ?? dialog)?.focus()
  }, [reauthOpen])

  useEffect(() => {
    if (!reauthOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeReauthDialog()
        return
      }
      if (e.key !== 'Tab') return
      const dialog = reauthDialogRef.current
      const focusable = Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
      if (focusable.length === 0) {
        e.preventDefault()
        dialog?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey) {
        if (active === first || !dialog?.contains(active)) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [reauthOpen, closeReauthDialog])

  const overdueState = taskLoading ? 'loading' : taskError ? 'error' : projections && projections.overdue.length > 0 ? 'ready' : 'empty'
  const upcomingState = taskLoading ? 'loading' : taskError ? 'error' : projections && projections.upcoming.length > 0 ? 'ready' : 'empty'

  const totalsState = incomeLoading ? 'loading' : incomeError ? 'error' : incomeAgg && incomeAgg.totalsByCurrency.length > 0 ? 'ready' : 'empty'
  const incomeActivityState = incomeLoading ? 'loading' : incomeError ? 'error' : incomeAgg && incomeAgg.totalsByCurrency.length > 0 ? 'ready' : 'empty'

  const recentState = recentLoading ? 'loading' : recentError ? 'error' : recentCredentials.length > 0 ? 'ready' : 'empty'
  const protectionState = protectionLoading ? 'loading' : protectionError ? 'error' : protection ? 'ready' : 'empty'

  const chartPoints = useMemo(() => {
    if (!incomeAgg || !selectedChartCurrency) return []
    return incomeAgg.monthlyActivity.filter((p) => p.currency === selectedChartCurrency)
  }, [incomeAgg, selectedChartCurrency])

  return (
    <div className="space-y-6">
      <ScrollReveal className="h-full [&>section]:h-full">
        <header>
          <h1 className="text-2xl font-semibold text-text-primary">Dashboard</h1>
          <p className="text-sm text-text-secondary mt-1">Quick overview of your workspace.</p>
        </header>
      </ScrollReveal>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Dashboard widgets">
        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Totals"
          description="Income totals by currency."
          state={totalsState}
          loadingLabel="Loading income totals"
          emptyMessage="No income records yet. Add income to see totals."
          errorMessage={incomeError ?? 'Unable to load income totals.'}
          onRetry={incomeError ? () => void loadIncomeAggregations() : undefined}
        >
          {incomeAgg && incomeAgg.totalsByCurrency.length > 0 && (
            <div className="space-y-3">
              {incomeAgg.totalsByCurrency.map((bucket) => (
                <div key={bucket.currency} className="rounded-lg border border-border-subtle bg-surface-elevated p-3">
                  <p className="text-xs font-medium text-text-secondary mb-2">{currencyLabel(bucket.currency)}</p>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-text-muted text-xs">This month</dt>
                      <dd className="font-semibold text-text-primary">{bucket.thisMonthTotal}</dd>
                      <dd className="text-xs text-text-secondary">{bucket.recordCountThisMonth} record(s)</dd>
                    </div>
                    <div>
                      <dt className="text-text-muted text-xs">All time</dt>
                      <dd className="font-semibold text-text-primary">{bucket.allTimeTotal}</dd>
                      <dd className="text-xs text-text-secondary">{bucket.recordCountAllTime} record(s)</dd>
                    </div>
                  </dl>
                </div>
              ))}
              <p className="text-xs text-text-muted">As of {incomeAgg.asOfDate} · {incomeAgg.thisMonth}</p>
            </div>
          )}
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Overdue tasks"
          description="Tasks that need attention."
          state={overdueState}
          loadingLabel="Loading overdue tasks"
          emptyMessage="No overdue tasks."
          errorMessage={taskError ?? 'Unable to load overdue tasks.'}
          onRetry={taskError ? () => void loadProjections() : undefined}
        >
          {projections && <TaskProjectionList items={projections.overdue} />}
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Income activity"
          description="Monthly income activity (last 12 months)."
          state={incomeActivityState}
          loadingLabel="Loading income activity"
          emptyMessage="No income activity yet. Add income records to see trends."
          errorMessage={incomeError ?? 'Unable to load income activity.'}
          onRetry={incomeError ? () => void loadIncomeAggregations() : undefined}
        >
          {incomeAgg && incomeAgg.totalsByCurrency.length > 0 && (
            <div className="space-y-3">
              {incomeAgg.totalsByCurrency.length > 1 && (
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Currency</span>
                  <select
                    className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
                    value={selectedChartCurrency ?? ''}
                    onChange={(e) => setSelectedChartCurrency(e.target.value)}
                    aria-label="Select currency for income activity chart"
                  >
                    {incomeAgg.totalsByCurrency.map((b) => (
                      <option key={b.currency} value={b.currency}>
                        {currencyLabel(b.currency)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selectedChartCurrency && <IncomeActivityChart points={chartPoints} currency={selectedChartCurrency} />}
            </div>
          )}
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Recent credentials"
          description="Recently updated credential items. Secrets are never shown in dashboard previews."
          state={recentState}
          loadingLabel="Loading recent credentials"
          emptyMessage="No recent credentials yet."
          errorMessage={recentError ?? 'Unable to load recent credentials.'}
          onRetry={recentError ? () => void loadRecentCredentials() : undefined}
        >
          {recentCredentials.length > 0 && (
            <div className="space-y-2">
              <p className="sr-only" aria-live="polite">{actionFeedback ?? ''}</p>
              {actionFeedback && <p className="text-xs text-text-secondary">{actionFeedback}</p>}
              <ul className="space-y-2">
                {recentCredentials.map((item) => {
                  const copyField = getPrimaryCopyField(item.type)
                  return (
                    <li key={item.id} className="rounded-lg border border-border-subtle bg-surface-elevated p-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm text-text-primary truncate">{item.title}</p>
                          <p className="text-xs text-text-secondary">{vaultTypeLabel(item.type)}</p>
                        </div>
                        {item.maskedPreview && (
                          <span className="text-xs text-text-muted shrink-0" aria-label="Masked preview">
                            {item.maskedPreview}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-text-muted">Updated {formatUpdatedAt(item.updatedAt)}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="rounded-lg border border-border-subtle px-2 py-1 text-xs text-text-primary inline-flex items-center gap-1"
                          onClick={() => openCredential(item)}
                          aria-label={`Open ${item.title} in Locker`}
                        >
                          <ExternalLink size={12} aria-hidden="true" /> Open
                        </button>
                        {copyField && (
                          <button
                            type="button"
                            className="rounded-lg border border-border-subtle px-2 py-1 text-xs text-text-primary inline-flex items-center gap-1"
                            onClick={() => void handleCopyCredential(item)}
                            aria-label={`${getPrimaryCopyActionLabel(item.type)} for ${item.title}`}
                          >
                            <Copy size={12} aria-hidden="true" /> {getPrimaryCopyActionLabel(item.type)}
                          </button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Upcoming tasks"
          description="What is coming up next."
          state={upcomingState}
          loadingLabel="Loading upcoming tasks"
          emptyMessage="No upcoming tasks in the next 7 days."
          errorMessage={taskError ?? 'Unable to load upcoming tasks.'}
          onRetry={taskError ? () => void loadProjections() : undefined}
        >
          {projections && <TaskProjectionList items={projections.upcoming} />}
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget title="World clocks" description="Local-only time zones." state="ready">
          <WorldClocksWidget />
        </DashboardWidget></ScrollReveal>

        <ScrollReveal className="h-full [&>section]:h-full"><DashboardWidget
          title="Vault protection status"
          description="Local vault security overview."
          state={protectionState}
          loadingLabel="Loading vault protection status"
          emptyMessage="Vault protection status unavailable."
          errorMessage={protectionError ?? 'Unable to load vault protection status.'}
          onRetry={protectionError ? () => void loadProtectionStatus() : undefined}
        >
          {protection && (
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Vault initialized</dt>
                <dd className="text-text-primary font-medium">{protection.auth.initialized ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Vault unlocked</dt>
                <dd className="text-text-primary font-medium">{protection.auth.unlocked ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Biometric supported</dt>
                <dd className="text-text-primary font-medium">{protection.biometric.supported ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Biometric enrolled</dt>
                <dd className="text-text-primary font-medium">{protection.biometric.enrolled ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Biometric platform</dt>
                <dd className="text-text-primary font-medium">{protection.biometric.platform}</dd>
              </div>
              {protection.biometric.reason && (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-text-secondary">Biometric note</dt>
                  <dd className="text-text-primary text-right">{protection.biometric.reason}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Recent re-auth</dt>
                <dd className="text-text-primary font-medium">{protection.reauth.recent ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Re-auth window</dt>
                <dd className="text-text-primary font-medium">{Math.round(protection.reauth.windowMs / 60000)} min</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Clipboard auto-clear</dt>
                <dd className="text-text-primary font-medium">30 seconds</dd>
              </div>
            </dl>
          )}
        </DashboardWidget></ScrollReveal>
      </div>

      {reauthOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => closeReauthDialog()} />
          <div
            ref={reauthDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-reauth-dialog-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-xl rounded-2xl bg-surface-card border border-status-warn/30 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="dashboard-reauth-dialog-title" className="font-semibold mb-2">Re-authentication required</h3>
            <p className="text-sm text-text-secondary mb-3">
              Recent re-auth is required before copying sensitive fields (D-011). Your master password is used only for verification and is never shown.
            </p>
            <label className="block text-sm">
              <span className="mb-1 block text-text-secondary">Master password</span>
              <input
                type="password"
                className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitReauth()
                }}
                autoComplete="current-password"
              />
            </label>
            {reauthError && <p className="mt-2 text-sm text-status-danger">{reauthError}</p>}
            <div className="mt-4 flex flex-wrap gap-2 justify-end">
              <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => closeReauthDialog()}>
                Cancel
              </button>
              {protection?.biometric.supported && protection.biometric.enrolled && (
                <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => void submitReauthBiometric()}>
                  Use biometrics
                </button>
              )}
              <button type="button" className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void submitReauth()}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
