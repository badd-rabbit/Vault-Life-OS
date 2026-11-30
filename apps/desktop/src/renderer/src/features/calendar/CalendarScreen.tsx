import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RefreshCw, X } from 'lucide-react'
import { ipcClient } from '../../lib/ipc-client'
import type { CalendarProjectionItemDto, TaskProjectionsResponse } from '@shared/ipc/contracts'
import {
  addMonths,
  type CalendarViewMode,
  getMonthGridDays,
  getPeriodLabel,
  getViewRange,
  getWeekDays,
  getYearMonths,
  navigateAnchor,
  parseLocalDate,
  startOfMonth,
  toDateInputLocal
} from './calendar-date-utils'

type TaskStatus = 'todo' | 'in_progress' | 'completed'
type TaskPriority = 'low' | 'medium' | 'high'

interface CalendarTaskFormState {
  title: string
  description: string
  status: TaskStatus
  priority: '' | TaskPriority
  dueDate: string
  isFavorite: boolean
  tags: string
}

function emptyCalendarTaskForm(dueDate: string): CalendarTaskFormState {
  return {
    title: '',
    description: '',
    status: 'todo',
    priority: '',
    dueDate,
    isFavorite: false,
    tags: ''
  }
}

function fromDateInputValue(date: string): string | null {
  if (!date) return null
  return new Date(`${date}T00:00:00.000Z`).toISOString()
}

function toDateInput(d: Date): string {
  return toDateInputLocal(d)
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function sourceLabel(source: CalendarProjectionItemDto['source']): string {
  return source === 'task' ? 'Task' : 'Income'
}

function statusLabel(status?: string): string | null {
  if (status === 'todo') return 'To Do'
  if (status === 'in_progress') return 'In Progress'
  if (status === 'completed') return 'Completed'
  return null
}

function itemBadgeText(item: CalendarProjectionItemDto): string {
  const parts = [sourceLabel(item.source)]
  const s = statusLabel(item.status)
  if (s) parts.push(s)
  if (item.priority) parts.push(`Priority: ${item.priority}`)
  return parts.join(' · ')
}

function DayItemsList({ items }: { items: CalendarProjectionItemDto[] }): JSX.Element {
  if (items.length === 0) return <p className="text-sm text-text-secondary">No entries for this day.</p>
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.id} className="rounded-xl border border-border-subtle bg-surface-elevated p-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">{sourceLabel(item.source)}</span>
                {statusLabel(item.status) && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">{statusLabel(item.status)}</span>}
                {item.priority && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">Priority: {item.priority}</span>}
                {item.isFavorite && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">Favorite</span>}
              </div>
              <p className="text-sm text-text-primary break-words">{item.title}</p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function CalendarScreen(): JSX.Element {
  const today = useMemo(() => new Date(), [])
  const todayStr = useMemo(() => toDateInput(today), [today])
  const [view, setView] = useState<CalendarViewMode>('month')
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [agendaFrom, setAgendaFrom] = useState(() => toDateInputLocal(startOfMonth(today)))
  const [agendaTo, setAgendaTo] = useState(() => toDateInputLocal(new Date(today.getFullYear(), today.getMonth() + 1, 0)))
  const [items, setItems] = useState<CalendarProjectionItemDto[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [taskProjections, setTaskProjections] = useState<TaskProjectionsResponse | null>(null)
  const [taskProjLoading, setTaskProjLoading] = useState(false)
  const [taskProjError, setTaskProjError] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const detailHeadingRef = useRef<HTMLHeadingElement | null>(null)
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const [createTaskForm, setCreateTaskForm] = useState<CalendarTaskFormState>(() => emptyCalendarTaskForm(todayStr))
  const [createTaskError, setCreateTaskError] = useState<string | null>(null)
  const [createTaskSaving, setCreateTaskSaving] = useState(false)
  const createTaskTriggerRef = useRef<HTMLElement | null>(null)
  const createTaskDialogRef = useRef<HTMLDivElement | null>(null)

  const activeRange = useMemo(() => (view === 'agenda' ? { from: agendaFrom, to: agendaTo } : getViewRange(view, anchorDate)), [view, anchorDate, agendaFrom, agendaTo])

  async function loadRange(from: string, to: string) {
    setError(null)
    if (!from || !to) {
      setError('From and to dates are required')
      return
    }
    if (from > to) {
      setError('From date must be on or before to date')
      return
    }
    setLoading(true)
    try {
      const res = await ipcClient.calendar.list({ from, to })
      setItems(res)
    } catch (e) {
      setError(cleanErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  async function loadTaskProjections() {
    setTaskProjLoading(true)
    setTaskProjError(null)
    try {
      const res = await ipcClient.task.projections({ upcomingWindowDays: 7, limitPerGroup: 10 })
      setTaskProjections(res)
    } catch (e) {
      setTaskProjError(cleanErrorMessage(e))
    } finally {
      setTaskProjLoading(false)
    }
  }

  useEffect(() => {
    void loadTaskProjections()
  }, [])

  useEffect(() => {
    void loadRange(activeRange.from, activeRange.to)
  }, [activeRange.from, activeRange.to])

  useEffect(() => {
    const label = view === 'agenda' ? `Agenda ${activeRange.from} to ${activeRange.to}` : getPeriodLabel(view, anchorDate)
    setLiveMessage(label)
  }, [view, anchorDate, activeRange.from, activeRange.to])

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarProjectionItemDto[]>()
    for (const item of items) {
      const arr = map.get(item.date) ?? []
      arr.push(item)
      map.set(item.date, arr)
    }
    for (const arr of map.values()) arr.sort((a, b) => a.id.localeCompare(b.id))
    return map
  }, [items])

  const selectedDayItems = itemsByDate.get(selectedDate) ?? []

  const groupedAgenda = useMemo(() => {
    return Array.from(itemsByDate.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [itemsByDate])

  function onSelectDay(dateStr: string) {
    setSelectedDate(dateStr)
    const dayItems = itemsByDate.get(dateStr) ?? []
    const tasks = dayItems.filter((i) => i.source === 'task').length
    const income = dayItems.filter((i) => i.source === 'income').length
    setLiveMessage(`Selected ${dateStr}. ${dayItems.length} entries: ${tasks} tasks, ${income} income.`)
  }

  function jumpToDetails() {
    detailHeadingRef.current?.focus()
  }

  function goToday() {
    const now = new Date()
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    setAnchorDate(d)
    setSelectedDate(toDateInputLocal(d))
    if (view === 'agenda') {
      setAgendaFrom(toDateInputLocal(startOfMonth(d)))
      setAgendaTo(toDateInputLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0)))
    }
  }

  function move(direction: -1 | 1) {
    if (view === 'agenda') {
      const base = parseLocalDate(agendaFrom)
      const next = addMonths(base, direction)
      setAgendaFrom(toDateInputLocal(startOfMonth(next)))
      setAgendaTo(toDateInputLocal(new Date(next.getFullYear(), next.getMonth() + 1, 0)))
      setAnchorDate(next)
      return
    }
    setAnchorDate((prev) => navigateAnchor(view, prev, direction))
  }

  function getFocusable(container: HTMLElement | null): HTMLElement[] {
    if (!container) return []
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
  }

  function closeCreateTask() {
    setCreateTaskOpen(false)
    setCreateTaskError(null)
    setCreateTaskSaving(false)
    const trigger = createTaskTriggerRef.current
    createTaskTriggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }

  function openCreateTask() {
    createTaskTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setCreateTaskForm(emptyCalendarTaskForm(selectedDate))
    setCreateTaskError(null)
    setCreateTaskOpen(true)
  }

  async function saveCreateTask() {
    setCreateTaskError(null)
    const title = createTaskForm.title.trim()
    if (!title) {
      setCreateTaskError('Task title is required')
      return
    }
    const tags = createTaskForm.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    const description = createTaskForm.description.trim()
    const payload: { title: string; description?: string; tags?: string[] } = { title }
    if (description) payload.description = description
    if (tags.length > 0) payload.tags = tags

    const dueAt = fromDateInputValue(createTaskForm.dueDate)
    const priority = createTaskForm.priority || null
    setCreateTaskSaving(true)
    try {
      await ipcClient.task.create({
        status: createTaskForm.status,
        priority,
        dueAt,
        isFavorite: createTaskForm.isFavorite,
        payload
      })
      closeCreateTask()
      await Promise.all([loadRange(activeRange.from, activeRange.to), loadTaskProjections()])
    } catch (e) {
      setCreateTaskError(cleanErrorMessage(e))
    } finally {
      setCreateTaskSaving(false)
    }
  }

  useEffect(() => {
    if (!createTaskOpen) return
    const focusable = getFocusable(createTaskDialogRef.current)
    ;(focusable[0] ?? createTaskDialogRef.current)?.focus()
  }, [createTaskOpen])

  useEffect(() => {
    if (!createTaskOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeCreateTask()
        return
      }
      if (e.key !== 'Tab') return
      const focusable = getFocusable(createTaskDialogRef.current)
      if (focusable.length === 0) {
        e.preventDefault()
        createTaskDialogRef.current?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey) {
        if (active === first || !createTaskDialogRef.current?.contains(active)) {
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
  }, [createTaskOpen])

  const periodLabel = view === 'agenda' ? `${activeRange.from} to ${activeRange.to}` : getPeriodLabel(view, anchorDate)

  const viewButtons: Array<{ id: CalendarViewMode; label: string }> = [
    { id: 'month', label: 'Month' },
    { id: 'week', label: 'Week' },
    { id: 'year', label: 'Year' },
    { id: 'agenda', label: 'Agenda' }
  ]

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary flex items-center gap-2">
          <CalendarDays size={24} aria-hidden="true" /> Calendar
        </h1>
        <p className="text-sm text-text-secondary mt-1">View tasks and income across time. Sensitive financial details are never shown in calendar entries.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-3" aria-label="Overdue tasks">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary">Overdue tasks</h2>
            <button type="button" className="text-xs text-accent-primary underline" onClick={() => void loadTaskProjections()} disabled={taskProjLoading}>Refresh</button>
          </div>
          {taskProjLoading ? (
            <p className="text-sm text-text-secondary" role="status" aria-live="polite">Loading overdue tasks...</p>
          ) : taskProjError ? (
            <div role="alert" className="text-sm text-status-danger">{taskProjError}</div>
          ) : !taskProjections || taskProjections.overdue.length === 0 ? (
            <p className="text-sm text-text-secondary">No overdue tasks.</p>
          ) : (
            <ul className="space-y-2">
              {taskProjections.overdue.map((item) => (
                <li key={item.id} className="rounded-lg border border-border-subtle bg-surface-elevated p-2">
                  <p className="text-sm text-text-primary break-words">{item.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs text-text-secondary">
                    <span className="rounded-full border border-border-subtle px-2 py-0.5">{item.date}</span>
                    {statusLabel(item.status) && <span className="rounded-full border border-border-subtle px-2 py-0.5">{statusLabel(item.status)}</span>}
                    {item.priority && <span className="rounded-full border border-border-subtle px-2 py-0.5">Priority: {item.priority}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-3" aria-label="Upcoming tasks">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary">Upcoming tasks</h2>
            <button type="button" className="text-xs text-accent-primary underline" onClick={() => void loadTaskProjections()} disabled={taskProjLoading}>Refresh</button>
          </div>
          {taskProjLoading ? (
            <p className="text-sm text-text-secondary" role="status" aria-live="polite">Loading upcoming tasks...</p>
          ) : taskProjError ? (
            <div role="alert" className="text-sm text-status-danger">{taskProjError}</div>
          ) : !taskProjections || taskProjections.upcoming.length === 0 ? (
            <p className="text-sm text-text-secondary">No upcoming tasks in the next 7 days.</p>
          ) : (
            <ul className="space-y-2">
              {taskProjections.upcoming.map((item) => (
                <li key={item.id} className="rounded-lg border border-border-subtle bg-surface-elevated p-2">
                  <p className="text-sm text-text-primary break-words">{item.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs text-text-secondary">
                    <span className="rounded-full border border-border-subtle px-2 py-0.5">{item.date}</span>
                    {statusLabel(item.status) && <span className="rounded-full border border-border-subtle px-2 py-0.5">{statusLabel(item.status)}</span>}
                    {item.priority && <span className="rounded-full border border-border-subtle px-2 py-0.5">Priority: {item.priority}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-4 space-y-4" aria-label="Calendar schedules">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Calendar view">
            {viewButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                role="tab"
                aria-selected={view === btn.id}
                className={`rounded-lg px-3 py-1.5 text-sm border ${view === btn.id ? 'bg-accent-primary text-white border-accent-primary' : 'bg-surface-elevated text-text-primary border-border-subtle'}`}
                onClick={() => setView(btn.id)}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className="rounded-lg border border-border-subtle p-2" aria-label={`Previous ${view}`} onClick={() => move(-1)}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm" onClick={goToday}>Today</button>
            <button type="button" className="rounded-lg border border-border-subtle p-2" aria-label={`Next ${view}`} onClick={() => move(1)}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm" onClick={jumpToDetails}>Jump to details</button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-text-primary">{periodLabel}</p>
          <p className="sr-only" aria-live="polite">{liveMessage}</p>
          {view === 'agenda' && (
            <div className="flex flex-wrap gap-3 items-end">
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">From</span>
                <input type="date" className="rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={agendaFrom} onChange={(e) => setAgendaFrom(e.target.value)} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">To</span>
                <input type="date" className="rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={agendaTo} onChange={(e) => setAgendaTo(e.target.value)} />
              </label>
              <button type="button" className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm inline-flex items-center gap-2" onClick={() => void loadRange(agendaFrom, agendaTo)} disabled={loading}>
                <RefreshCw size={16} aria-hidden="true" /> {loading ? 'Loading...' : 'Load'}
              </button>
            </div>
          )}
        </div>

        {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger" role="alert">{error}</div>}
        {loading ? (
          <p className="text-sm text-text-secondary" role="status" aria-live="polite">Loading calendar items...</p>
        ) : (
          <>
            {view === 'month' && <MonthView anchorDate={anchorDate} itemsByDate={itemsByDate} selectedDate={selectedDate} todayStr={todayStr} onSelectDay={onSelectDay} />}
            {view === 'week' && <WeekView anchorDate={anchorDate} itemsByDate={itemsByDate} selectedDate={selectedDate} todayStr={todayStr} onSelectDay={onSelectDay} />}
            {view === 'year' && <YearView anchorDate={anchorDate} itemsByDate={itemsByDate} selectedDate={selectedDate} todayStr={todayStr} onSelectDay={onSelectDay} />}
            {view === 'agenda' && (
              groupedAgenda.length === 0 ? (
                <p className="text-sm text-text-secondary">No tasks or income records in this date range.</p>
              ) : (
                <div className="space-y-4">
                  {groupedAgenda.map(([date, dayItems]) => (
                    <section key={date} aria-label={`Entries for ${date}`} className="space-y-2">
                      <h2 className="text-sm font-semibold text-text-primary">
                        <button
                          type="button"
                          className={`underline-offset-2 hover:underline ${selectedDate === date ? 'text-accent-primary' : 'text-text-primary'}`}
                          onClick={() => onSelectDay(date)}
                          aria-label={`Select ${date}, ${dayItems.length} entries`}
                          aria-pressed={selectedDate === date}
                        >
                          {date}
                        </button>
                      </h2>
                      <DayItemsList items={dayItems} />
                    </section>
                  ))}
                </div>
              )
            )}

            <section className="rounded-xl border border-border-subtle bg-surface-elevated p-4 space-y-3" aria-labelledby="calendar-date-detail-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="calendar-date-detail-heading" ref={detailHeadingRef} tabIndex={-1} className="text-sm font-semibold text-text-primary">
                  Selected day: {selectedDate}
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs text-text-secondary">
                    {selectedDayItems.filter((i) => i.source === 'task').length} tasks · {selectedDayItems.filter((i) => i.source === 'income').length} income
                  </p>
                  <button
                    type="button"
                    className="rounded-lg bg-accent-primary text-white px-3 py-1.5 text-sm inline-flex items-center gap-2"
                    onClick={openCreateTask}
                  >
                    <Plus size={14} aria-hidden="true" /> Add task
                  </button>
                </div>
              </div>
              <DayItemsList items={selectedDayItems} />
            </section>
          </>
        )}
      </section>

      {createTaskOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(e) => e.target === e.currentTarget && closeCreateTask()}>
          <div ref={createTaskDialogRef} role="dialog" aria-modal="true" aria-label="Add task from calendar" tabIndex={-1} className="w-full max-w-xl rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl focus:outline-none">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold">Add task</h2>
              <button type="button" className="rounded-lg p-2 text-text-secondary hover:bg-surface-elevated" onClick={closeCreateTask} aria-label="Close dialog">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {createTaskError && <div className="mb-4 rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger" role="alert">{createTaskError}</div>}
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Title <span aria-hidden="true">*</span></span>
                <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={createTaskForm.title} onChange={(e) => setCreateTaskForm({ ...createTaskForm, title: e.target.value })} maxLength={200} required />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Description</span>
                <textarea className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 min-h-24" value={createTaskForm.description} onChange={(e) => setCreateTaskForm({ ...createTaskForm, description: e.target.value })} maxLength={2000} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Tags</span>
                <input
                  className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                  value={createTaskForm.tags}
                  onChange={(e) => setCreateTaskForm({ ...createTaskForm, tags: e.target.value })}
                  placeholder="work, urgent, home"
                  aria-describedby="calendar-task-tags-help"
                />
                <span id="calendar-task-tags-help" className="mt-1 block text-xs text-text-muted">Comma-separated. Up to 20 tags, 32 characters each.</span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Status</span>
                  <select className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={createTaskForm.status} onChange={(e) => setCreateTaskForm({ ...createTaskForm, status: e.target.value as TaskStatus })}>
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Priority</span>
                  <select className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={createTaskForm.priority} onChange={(e) => setCreateTaskForm({ ...createTaskForm, priority: e.target.value as '' | TaskPriority })}>
                    <option value="">No priority</option>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Due date</span>
                <input type="date" className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={createTaskForm.dueDate} onChange={(e) => setCreateTaskForm({ ...createTaskForm, dueDate: e.target.value })} />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-text-secondary">
                <input type="checkbox" checked={createTaskForm.isFavorite} onChange={(e) => setCreateTaskForm({ ...createTaskForm, isFavorite: e.target.checked })} />
                Mark as favorite
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeCreateTask}>Cancel</button>
              <button type="button" className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void saveCreateTask()} disabled={createTaskSaving}>{createTaskSaving ? 'Creating...' : 'Create task'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MonthView({ anchorDate, itemsByDate, selectedDate, todayStr, onSelectDay }: { anchorDate: Date; itemsByDate: Map<string, CalendarProjectionItemDto[]>; selectedDate: string; todayStr: string; onSelectDay: (d: string) => void }): JSX.Element {
  const days = getMonthGridDays(anchorDate, true)
  const month = anchorDate.getMonth()
  const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-2 text-xs text-text-secondary">
        {weekLabels.map((w) => <div key={w} className="px-1 font-medium">{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-2" role="grid" aria-label="Month calendar">
        {days.map((d) => {
          const dateStr = toDateInputLocal(d)
          const items = itemsByDate.get(dateStr) ?? []
          const outside = d.getMonth() !== month
          const selected = dateStr === selectedDate
          const isToday = dateStr === todayStr
          return (
            <button
              key={dateStr}
              type="button"
              role="gridcell"
              aria-selected={selected}
              aria-label={`${dateStr}${isToday ? ', today' : ''}${items.length ? `, ${items.length} entries` : ', no entries'}`}
              onClick={() => onSelectDay(dateStr)}
              className={`min-h-20 rounded-lg border p-2 text-left ${selected ? 'border-accent-primary bg-accent-primary/10' : 'border-border-subtle bg-surface-elevated'} ${outside ? 'opacity-60' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-sm ${isToday ? 'font-bold text-accent-primary' : 'text-text-primary'}`}>{d.getDate()}</span>
                {items.length > 0 && <span className="text-[11px] text-text-secondary">{items.length}</span>}
              </div>
              <div className="mt-1 space-y-1">
                {items.slice(0, 2).map((item) => (
                  <div key={item.id} className="truncate text-[11px] text-text-secondary" title={itemBadgeText(item)}>
                    {item.source === 'income' ? 'Income' : item.title}
                  </div>
                ))}
                {items.length > 2 && <div className="text-[11px] text-text-secondary">+{items.length - 2} more</div>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function WeekView({ anchorDate, itemsByDate, selectedDate, todayStr, onSelectDay }: { anchorDate: Date; itemsByDate: Map<string, CalendarProjectionItemDto[]>; selectedDate: string; todayStr: string; onSelectDay: (d: string) => void }): JSX.Element {
  const days = getWeekDays(anchorDate, true)
  return (
    <div className="grid gap-2 md:grid-cols-7" role="grid" aria-label="Week calendar">
      {days.map((d) => {
        const dateStr = toDateInputLocal(d)
        const items = itemsByDate.get(dateStr) ?? []
        const selected = dateStr === selectedDate
        const isToday = dateStr === todayStr
        return (
          <div key={dateStr} role="gridcell" className={`rounded-lg border p-2 space-y-2 ${selected ? 'border-accent-primary bg-accent-primary/10' : 'border-border-subtle bg-surface-elevated'}`}>
            <button
              type="button"
              onClick={() => onSelectDay(dateStr)}
              aria-label={`${dateStr}${isToday ? ', today' : ''}${items.length ? `, ${items.length} entries` : ', no entries'}`}
              className="w-full text-left"
            >
              <div className={`text-xs font-medium ${isToday ? 'text-accent-primary' : 'text-text-secondary'}`}>{d.toLocaleDateString(undefined, { weekday: 'short' })}</div>
              <div className={`text-sm ${isToday ? 'font-bold text-accent-primary' : 'text-text-primary'}`}>{d.getDate()}</div>
            </button>
            {items.length === 0 ? (
              <p className="text-[11px] text-text-secondary">No entries</p>
            ) : (
              <ul className="space-y-1">
                {items.slice(0, 4).map((item) => (
                  <li key={item.id} className="text-[11px] text-text-secondary truncate" title={itemBadgeText(item)}>
                    {item.source === 'income' ? 'Income' : item.title}
                  </li>
                ))}
                {items.length > 4 && <li className="text-[11px] text-text-secondary">+{items.length - 4} more</li>}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

function YearView({ anchorDate, itemsByDate, selectedDate, todayStr, onSelectDay }: { anchorDate: Date; itemsByDate: Map<string, CalendarProjectionItemDto[]>; selectedDate: string; todayStr: string; onSelectDay: (d: string) => void }): JSX.Element {
  const months = getYearMonths(anchorDate)
  const weekLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Year calendar">
      {months.map((monthDate) => {
        const days = getMonthGridDays(monthDate, true)
        const month = monthDate.getMonth()
        const monthLabel = monthDate.toLocaleDateString(undefined, { month: 'long' })
        return (
          <section key={monthLabel} className="rounded-lg border border-border-subtle bg-surface-elevated p-3 space-y-2" aria-label={`${monthLabel} ${anchorDate.getFullYear()}`}>
            <h3 className="text-sm font-medium text-text-primary">{monthLabel}</h3>
            <div className="grid grid-cols-7 gap-1 text-[10px] text-text-secondary">
              {weekLabels.map((w, i) => <div key={`${monthLabel}-${i}`} className="text-center">{w}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {days.map((d) => {
                const dateStr = toDateInputLocal(d)
                const items = itemsByDate.get(dateStr) ?? []
                const outside = d.getMonth() !== month
                const selected = dateStr === selectedDate
                const isToday = dateStr === todayStr
                return (
                  <button
                    key={dateStr}
                    type="button"
                    aria-label={`${dateStr}${items.length ? `, ${items.length} entries` : ''}${isToday ? ', today' : ''}`}
                    aria-pressed={selected}
                    onClick={() => onSelectDay(dateStr)}
                    className={`h-7 rounded text-[11px] relative ${outside ? 'text-text-secondary/50' : 'text-text-primary'} ${selected ? 'bg-accent-primary text-white' : isToday ? 'border border-accent-primary' : 'hover:bg-surface-card'}`}
                  >
                    {d.getDate()}
                    {items.length > 0 && !selected && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-accent-primary" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
