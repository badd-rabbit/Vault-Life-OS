import { useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { ipcClient } from '../../lib/ipc-client'
import type { TaskDto } from '@shared/ipc/contracts'

type TaskStatus = 'todo' | 'in_progress' | 'completed'
type TaskPriority = 'low' | 'medium' | 'high'
type StatusFilter = 'all' | TaskStatus

interface TaskFormState {
  mode: 'create' | 'edit'
  id?: string
  title: string
  description: string
  status: TaskStatus
  priority: '' | TaskPriority
  dueDate: string
  isFavorite: boolean
  tags: string
  originalPayload?: TaskDto['payload']
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed'
}

function emptyForm(): TaskFormState {
  return {
    mode: 'create',
    title: '',
    description: '',
    status: 'todo',
    priority: '',
    dueDate: '',
    isFavorite: false,
    tags: ''
  }
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function fromDateInputValue(date: string): string | null {
  if (!date) return null
  const iso = new Date(`${date}T00:00:00.000Z`).toISOString()
  return iso
}

function formatDueDate(iso: string | null): string {
  if (!iso) return 'No due date'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'No due date'
  return d.toLocaleDateString()
}

export function TasksScreen(): JSX.Element {
  const [tasks, setTasks] = useState<TaskDto[]>([])
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<TaskFormState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TaskDto | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const deleteDialogRef = useRef<HTMLDivElement | null>(null)

  async function refresh() {
    const list = await ipcClient.task.list(filter === 'all' ? undefined : { status: filter })
    setTasks(list)
  }

  useEffect(() => {
    void refresh().catch((e) => setError(cleanErrorMessage(e)))
  }, [filter])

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

  function openEdit(task: TaskDto) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForm({
      mode: 'edit',
      id: task.id,
      title: task.payload.title,
      description: task.payload.description ?? '',
      status: task.status,
      priority: task.priority ?? '',
      dueDate: toDateInputValue(task.dueAt),
      isFavorite: task.isFavorite,
      tags: (task.payload.tags ?? []).join(', '),
      originalPayload: task.payload
    })
  }

  function openDelete(task: TaskDto) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDeleteTarget(task)
  }

  async function handleSave() {
    if (!form) return
    setError(null)
    const title = form.title.trim()
    if (!title) {
      setError('Task title is required')
      return
    }
    const tags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    const description = form.description.trim()
    const basePayload = form.originalPayload ?? {}
    const payload = {
      ...basePayload,
      title,
      ...(description ? { description } : {}),
      ...(tags.length > 0 ? { tags } : {})
    } as { title: string; description?: string; notes?: string; subtasks?: string[]; reminders?: string[]; tags?: string[] }
    if (!description) delete payload.description
    if (tags.length === 0) delete payload.tags

    const dueAt = fromDateInputValue(form.dueDate)
    const priority = form.priority || null
    try {
      if (form.mode === 'create') {
        await ipcClient.task.create({
          status: form.status,
          priority,
          dueAt,
          isFavorite: form.isFavorite,
          payload
        })
      } else if (form.id) {
        await ipcClient.task.update({
          id: form.id,
          status: form.status,
          priority,
          dueAt,
          isFavorite: form.isFavorite,
          payload
        })
      }
      closeForm()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleStatusChange(task: TaskDto, status: TaskStatus) {
    setError(null)
    try {
      await ipcClient.task.update({ id: task.id, status })
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setError(null)
    try {
      await ipcClient.task.delete(deleteTarget.id)
      closeDelete()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Tasks</h1>
          <p className="text-text-secondary text-sm">Track what needs to be done across To Do, In Progress, and Completed.</p>
        </div>
        <button
          type="button"
          className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm inline-flex items-center gap-2"
          onClick={openCreate}
        >
          <Plus size={16} aria-hidden="true" /> New task
        </button>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger" role="alert">{error}</div>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Task status filter">
        {(['all', 'todo', 'in_progress', 'completed'] as StatusFilter[]).map((value) => {
          const label = value === 'all' ? 'All' : STATUS_LABELS[value]
          const selected = filter === value
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`rounded-lg px-3 py-2 text-sm border ${selected ? 'bg-surface-elevated border-accent-primary text-text-primary' : 'bg-surface-card border-border-subtle text-text-secondary'}`}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          )
        })}
      </div>

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-4">
        {tasks.length === 0 ? (
          <p className="text-sm text-text-secondary">No tasks found for this filter.</p>
        ) : (
          <ul className="space-y-3">
            {tasks.map((task) => (
              <li key={task.id} className="rounded-xl border border-border-subtle bg-surface-elevated p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-medium text-text-primary break-words">{task.payload.title}</h2>
                      <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">{STATUS_LABELS[task.status]}</span>
                      {task.priority && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">Priority: {task.priority}</span>}
                      {task.isFavorite && <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">Favorite</span>}
                    </div>
                    {task.payload.description && <p className="text-sm text-text-secondary break-words">{task.payload.description}</p>}
                    {(task.payload.tags?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1" aria-label="Tags">
                        {task.payload.tags!.map((tag) => (
                          <span key={tag} className="rounded-full border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-text-muted">Due: {formatDueDate(task.dueAt)}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="text-xs text-text-secondary">
                      <span className="sr-only">Status for {task.payload.title}</span>
                      <select
                        className="rounded-lg border border-border-subtle bg-surface-card px-2 py-1 text-sm text-text-primary"
                        value={task.status}
                        onChange={(e) => void handleStatusChange(task, e.target.value as TaskStatus)}
                        aria-label={`Status for ${task.payload.title}`}
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </label>
                    <button type="button" className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm inline-flex items-center gap-1" onClick={() => openEdit(task)}>
                      <Pencil size={14} aria-hidden="true" /> Edit
                    </button>
                    <button type="button" className="rounded-lg border border-status-danger/30 text-status-danger px-3 py-1.5 text-sm inline-flex items-center gap-1" onClick={() => openDelete(task)}>
                      <Trash2 size={14} aria-hidden="true" /> Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(e) => e.target === e.currentTarget && closeForm()}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={form.mode === 'create' ? 'Create task' : 'Edit task'} tabIndex={-1} className="w-full max-w-xl rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl focus:outline-none">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold">{form.mode === 'create' ? 'Create task' : 'Edit task'}</h2>
              <button type="button" className="rounded-lg p-2 text-text-secondary hover:bg-surface-elevated" onClick={closeForm} aria-label="Close dialog">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Title <span aria-hidden="true">*</span></span>
                <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Description</span>
                <textarea className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 min-h-24" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={2000} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Tags</span>
                <input
                  className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="work, urgent, home"
                  aria-describedby="task-tags-help"
                />
                <span id="task-tags-help" className="mt-1 block text-xs text-text-muted">Comma-separated. Up to 20 tags, 32 characters each.</span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Status</span>
                  <select className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}>
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-secondary">Priority</span>
                  <select className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as '' | TaskPriority })}>
                    <option value="">No priority</option>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block text-text-secondary">Due date</span>
                <input type="date" className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-text-secondary">
                <input type="checkbox" checked={form.isFavorite} onChange={(e) => setForm({ ...form, isFavorite: e.target.checked })} />
                Mark as favorite
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeForm}>Cancel</button>
              <button type="button" className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleSave()}>{form.mode === 'create' ? 'Create' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={(e) => e.target === e.currentTarget && closeDelete()}>
          <div ref={deleteDialogRef} role="dialog" aria-modal="true" aria-label="Delete task" tabIndex={-1} className="w-full max-w-md rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl focus:outline-none">
            <h2 className="text-lg font-semibold">Delete task</h2>
            <p className="mt-2 text-sm text-text-secondary">Delete “{deleteTarget.payload.title}”? This removes it from your task list.</p>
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
