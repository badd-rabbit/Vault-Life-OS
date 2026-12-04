import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { ipcClient } from '../../lib/ipc-client'
import type { IncomeDto } from '@shared/ipc/contracts'

type IncomeType = 'income' | 'expense'

interface IncomeFormState {
  mode: 'create' | 'edit'
  id?: string
  recordDate: string
  amount: string
  currency: string
  source: string
  category: string
  notes: string
  type: IncomeType
  isFavorite: boolean
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function emptyForm(): IncomeFormState {
  return {
    mode: 'create',
    recordDate: todayDate(),
    amount: '',
    currency: 'PHP',
    source: '',
    category: '',
    notes: '',
    type: 'income',
    isFavorite: false
  }
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function formatAmount(amount: string, currency?: string): string {
  const code = currency?.trim().toUpperCase()
  if (code && /^[A-Z]{3}$/.test(code)) {
    const num = Number(amount)
    if (Number.isFinite(num)) {
      if (code === 'PHP') return `₱${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(num)
      } catch {
        // fallback for unsupported currency codes
      }
    }
    return `${amount} ${code}`
  }
  return amount
}

export function IncomeScreen(): JSX.Element {
  const [items, setItems] = useState<IncomeDto[]>([])
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<Array<{ entityId: string; title: string; snippet?: string; matchedFields: string[] }>>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<IncomeFormState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<IncomeDto | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const deleteDialogRef = useRef<HTMLDivElement | null>(null)

  async function refresh() {
    const list = await ipcClient.income.list()
    setItems(list)
  }

  useEffect(() => {
    void refresh().catch((e) => setError(cleanErrorMessage(e)))
  }, [])

  useEffect(() => {
    const q = search.trim()
    if (!q) {
      setSearchResults([])
      setSearching(false)
      return
    }
    let cancelled = false
    setSearching(true)
    void ipcClient.search
      .query({ q, modules: ['income'], limit: 20 })
      .then((res) => {
        if (cancelled) return
        setSearchResults(res.items.map((i) => ({ entityId: i.entityId, title: i.title, snippet: i.snippet, matchedFields: i.matchedFields })))
      })
      .catch((e) => {
        if (!cancelled) setError(cleanErrorMessage(e))
      })
      .finally(() => {
        if (!cancelled) setSearching(false)
      })
    return () => {
      cancelled = true
    }
  }, [search])

  function getFocusable(container: HTMLElement | null): HTMLElement[] {
    if (!container) return []
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
  }

  function closeForm() {
    setForm(null)
    const trigger = triggerRef.current
    triggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }

  function closeDelete() {
    setDeleteTarget(null)
    const trigger = triggerRef.current
    triggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }

  useEffect(() => {
    if (!form && !deleteTarget) return
    const dialog = deleteTarget ? deleteDialogRef.current : dialogRef.current
    const focusable = getFocusable(dialog)
    ;(focusable[0] ?? dialog)?.focus()
  }, [form, deleteTarget])

  useEffect(() => {
    if (!form && !deleteTarget) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (deleteTarget) closeDelete()
        else closeForm()
        return
      }
      if (e.key !== 'Tab') return
      const activeDialog = deleteTarget ? deleteDialogRef.current : dialogRef.current
      const focusable = getFocusable(activeDialog)
      if (focusable.length === 0) {
        e.preventDefault()
        activeDialog?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey) {
        if (active === first || !activeDialog?.contains(active)) {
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
  }, [form, deleteTarget])

  function openCreate() {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForm(emptyForm())
  }

  function openEdit(item: IncomeDto) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForm({
      mode: 'edit',
      id: item.id,
      recordDate: item.recordDate,
      amount: item.payload.amount,
      currency: item.payload.currency ?? '',
      source: item.payload.source,
      category: item.payload.category ?? '',
      notes: item.payload.notes ?? '',
      type: item.payload.type ?? 'income',
      isFavorite: item.isFavorite
    })
  }

  function openDelete(item: IncomeDto) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDeleteTarget(item)
  }

  async function openFromSearch(entityId: string) {
    setError(null)
    try {
      const item = await ipcClient.income.get(entityId)
      if (item) openEdit(item)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleSave() {
    if (!form) return
    setError(null)
    const source = form.source.trim()
    const amount = form.amount.trim()
    const currency = form.currency.trim().toUpperCase()
    const category = form.category.trim()
    const notes = form.notes.trim()
    if (!form.recordDate) {
      setError('Record date is required')
      return
    }
    if (!amount) {
      setError('Amount is required')
      return
    }
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
      setError('Amount must be a number with up to 2 decimal places (e.g. 1200.00)')
      return
    }
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
      setError('Currency must be a 3-letter code (e.g. PHP)')
      return
    }
    if (!source) {
      setError('Source is required')
      return
    }
    if (source.length > 120) {
      setError('Source must be 120 characters or fewer')
      return
    }
    if (category.length > 80) {
      setError('Category must be 80 characters or fewer')
      return
    }
    if (notes.length > 2000) {
      setError('Notes must be 2000 characters or fewer')
      return
    }
    const payload = {
      amount,
      source,
      ...(currency ? { currency } : {}),
      ...(category ? { category } : {}),
      ...(notes ? { notes } : {})
    }
    try {
      if (form.mode === 'create') {
        await ipcClient.income.create({ recordDate: form.recordDate, isFavorite: form.isFavorite, payload })
      } else if (form.id) {
        await ipcClient.income.update({ id: form.id, recordDate: form.recordDate, isFavorite: form.isFavorite, payload })
      }
      closeForm()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setError(null)
    try {
      await ipcClient.income.delete(deleteTarget.id)
      closeDelete()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  const showingSearch = search.trim().length > 0

  const expenseSummary = useMemo(() => {
    const buckets = new Map<string, { income: number; expense: number }>()
    for (const item of items) {
      const n = Number(item.payload.amount)
      if (!Number.isFinite(n)) continue
      const currency = (item.payload.currency || 'PHP').trim().toUpperCase() || 'PHP'
      const b = buckets.get(currency) ?? { income: 0, expense: 0 }
      if (item.payload.type === 'expense') b.expense += n
      else b.income += n
      buckets.set(currency, b)
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, b]) => ({ currency, income: b.income, expense: b.expense, net: b.income - b.expense }))
  }, [items])

  function formatSummaryAmount(value: number, currency: string): string {
    if (currency === 'PHP') return `₱${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
    } catch {
      return `${value.toFixed(2)} ${currency}`
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold">Income</h1>
          <p className="text-text-secondary text-sm">Track your income records securely. Sensitive amounts and details are encrypted at rest.</p>
        </div>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger" role="alert">{error}</div>}

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block text-text-secondary">Search income records</span>
          <div className="relative">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              className="w-full rounded-lg border border-border-subtle bg-surface-elevated pl-9 pr-3 py-2"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by date, source, category, or notes"
              type="search"
            />
          </div>
        </label>

        {showingSearch ? (
          <div className="space-y-2" aria-live="polite">
            <p className="text-sm text-text-secondary">{searching ? 'Searching...' : `${searchResults.length} result(s)`}</p>
            {searchResults.length === 0 && !searching ? (
              <p className="text-sm text-text-secondary">No matching income records found.</p>
            ) : (
              <ul className="space-y-2">
                {searchResults.map((r) => (
                  <li key={r.entityId}>
                    <button
                      type="button"
                      className="w-full text-left rounded-xl border border-border-subtle bg-surface-elevated p-3 hover:bg-surface-card"
                      onClick={() => void openFromSearch(r.entityId)}
                    >
                      <div className="font-medium text-text-primary">{r.title}</div>
                      {r.snippet && <div className="text-sm text-text-secondary">{r.snippet}</div>}
                      {r.matchedFields.length > 0 && <div className="text-xs text-text-muted mt-1">Matched: {r.matchedFields.join(', ')}</div>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-text-secondary">No income records yet. Add your first record.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-medium text-text-primary break-words">{item.payload.source}</h2>
                      <span className={`rounded-full border px-2 py-0.5 text-xs ${item.payload.type === 'expense' ? 'border-status-danger/30 text-status-danger' : 'border-status-success/30 text-status-success'}`}>
                        {item.payload.type === 'expense' ? 'Expense' : 'Income'}
                      </span>
                      {item.payload.category && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">{item.payload.category}</span>}
                      {item.isFavorite && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">Favorite</span>}
                    </div>
                    <p className={`text-sm ${item.payload.type === 'expense' ? 'text-status-danger' : 'text-text-secondary'}`}>
                      {item.payload.type === 'expense' ? '-' : ''}{formatAmount(item.payload.amount, item.payload.currency)} • {item.recordDate}
                    </p>
                    {item.payload.notes && <p className="text-sm text-text-secondary break-words">{item.payload.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm inline-flex items-center gap-1" onClick={() => openEdit(item)}>
                      <Pencil size={14} aria-hidden="true" /> Edit
                    </button>
                    <button type="button" className="rounded-lg border border-status-danger/30 text-status-danger px-3 py-1.5 text-sm inline-flex items-center gap-1" onClick={() => openDelete(item)}>
                      <Trash2 size={14} aria-hidden="true" /> Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-3">
        <button
          type="button"
          className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm inline-flex items-center gap-2"
          onClick={openCreate}
        >
          <Plus size={16} aria-hidden="true" /> Add income
        </button>

        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-3">
          <h2 className="text-sm font-semibold text-text-primary">Expense tracker</h2>
          {expenseSummary.length === 0 ? (
            <p className="text-sm text-text-muted">No income or expense records yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {expenseSummary.map((b) => (
                <div key={b.currency} className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
                  <div className="text-xs text-text-muted uppercase tracking-wide">{b.currency}</div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex items-center justify-between"><span className="text-text-secondary">Income</span><span className="font-medium text-text-primary">{formatSummaryAmount(b.income, b.currency)}</span></div>
                    <div className="flex items-center justify-between"><span className="text-text-secondary">Expense</span><span className="font-medium text-status-danger">{formatSummaryAmount(b.expense, b.currency)}</span></div>
                    <div className="flex items-center justify-between border-t border-border-subtle pt-1"><span className="text-text-secondary">Net</span><span className={`font-semibold ${b.net < 0 ? 'text-status-danger' : 'text-status-success'}`}>{formatSummaryAmount(b.net, b.currency)}</span></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(e) => e.target === e.currentTarget && closeForm()}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={form.mode === 'create' ? 'Add record' : 'Edit record'} tabIndex={-1} className="w-full max-w-xl rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl focus:outline-none">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold">{form.mode === 'create' ? 'Add record' : 'Edit record'}</h2>
              <button type="button" className="rounded-lg p-2 text-text-secondary hover:bg-surface-elevated" onClick={closeForm} aria-label="Close dialog">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Record date <span aria-hidden="true">*</span></span>
                  <input type="date" className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.recordDate} onChange={(e) => setForm({ ...form, recordDate: e.target.value })} required />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Amount <span aria-hidden="true">*</span></span>
                  <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} inputMode="decimal" placeholder="1000.00" aria-describedby="income-amount-help" required />
                  <span id="income-amount-help" className="mt-1 block text-xs text-text-muted">Use up to 2 decimal places, e.g. 1200.00</span>
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Type</span>
                  <select className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as IncomeType })}>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Currency</span>
                  <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} placeholder="PHP" maxLength={3} aria-describedby="income-currency-help" />
                  <span id="income-currency-help" className="mt-1 block text-xs text-text-muted">Optional 3-letter ISO code, e.g. PHP (₱)</span>
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Source <span aria-hidden="true">*</span></span>
                <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} maxLength={120} required />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Category</span>
                <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={80} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Notes</span>
                <textarea className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 min-h-24" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-text-secondary">
                <input type="checkbox" checked={form.isFavorite} onChange={(e) => setForm({ ...form, isFavorite: e.target.checked })} />
                Mark as favorite
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeForm}>Cancel</button>
              <button type="button" className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleSave()}>{form.mode === 'create' ? 'Add' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(e) => e.target === e.currentTarget && closeDelete()}>
          <div ref={deleteDialogRef} role="dialog" aria-modal="true" aria-label="Delete record" tabIndex={-1} className="w-full max-w-md rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl focus:outline-none">
            <h2 className="text-lg font-semibold">Delete record</h2>
            <p className="mt-2 text-sm text-text-secondary">Delete this {deleteTarget.payload.type === 'expense' ? 'expense' : 'income'} record dated {deleteTarget.recordDate}? This removes it from your list.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeDelete}>Cancel</button>
              <button type="button" className="rounded-lg bg-status-danger text-white px-4 py-2 text-sm" onClick={() => void handleDelete()}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
