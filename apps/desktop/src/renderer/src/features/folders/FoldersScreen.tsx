import { useEffect, useRef, useState } from 'react'
import { LayoutGrid, List, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type { FolderListItemDto } from '@shared/ipc/contracts'
import { FOLDER_COLOR_PRESETS, folderColorClass } from './folder-presets'

type FolderKind = 'password' | 'note'
type FolderRow = FolderListItemDto

interface FolderFormState {
  mode: 'create' | 'rename'
  id?: string
  kind: FolderKind
  displayName: string
  colorToken: string | null
}

function emptyForm(kind: FolderKind): FolderFormState {
  return { mode: 'create', kind, displayName: '', colorToken: null }
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

export function FoldersScreen(): JSX.Element {
  const [kind, setKind] = useState<FolderKind>('password')
  const [folders, setFolders] = useState<FolderRow[]>([])
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FolderFormState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FolderRow | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const deleteDialogRef = useRef<HTMLDivElement | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const consumedFocusRef = useRef<string | null>(null)

  async function refresh() {
    const list = await ipcClient.folder.list(kind)
    setFolders(list)
  }

  useEffect(() => {
    void refresh().catch((e) => setError(cleanErrorMessage(e)))
  }, [kind])

  useEffect(() => {
    void ipcClient.settings
      .get('appearance.foldersViewMode')
      .then((setting) => {
        if (setting?.value === 'grid' || setting?.value === 'list') setViewMode(setting.value)
      })
      .catch(() => null)
  }, [])

  useEffect(() => {
    const focusId = searchParams.get('focus')
    const kindParam = searchParams.get('kind')
    if (kindParam === 'password' || kindParam === 'note') {
      setKind((prev) => (prev === kindParam ? prev : kindParam))
    }
    if (!focusId) return
    const key = `${kindParam ?? kind}:${focusId}`
    if (consumedFocusRef.current === key) return
    if (!folders.some((f) => f.id === focusId)) return
    consumedFocusRef.current = key
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('focus')
      next.delete('kind')
      return next
    }, { replace: true })
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-folder-id="${CSS.escape(focusId)}"]`)
      el?.scrollIntoView({ block: 'nearest' })
      el?.focus()
    })
  }, [folders, kind, searchParams, setSearchParams])

  async function handleViewModeChange(next: 'list' | 'grid') {
    setViewMode(next)
    try {
      await ipcClient.settings.set('appearance.foldersViewMode', next)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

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

  async function handleSaveForm() {
    if (!form) return
    setError(null)
    const displayName = form.displayName.trim()
    if (!displayName) {
      setError('Folder name is required')
      return
    }
    try {
      if (form.mode === 'create') {
        await ipcClient.folder.create({ kind: form.kind, payload: { displayName }, colorToken: form.colorToken })
      } else if (form.id) {
        await ipcClient.folder.update({ id: form.id, payload: { displayName }, colorToken: form.colorToken })
      }
      closeForm()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleToggleFavorite(folder: FolderRow) {
    setError(null)
    try {
      await ipcClient.folder.setFavorite(folder.id, !folder.isFavorite)
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setError(null)
    try {
      await ipcClient.folder.delete(deleteTarget.id)
      closeDelete()
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  function openCreate() {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForm(emptyForm(kind))
  }

  function openRename(folder: FolderRow) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForm({ mode: 'rename', id: folder.id, kind: folder.kind as FolderKind, displayName: folder.displayName, colorToken: folder.colorToken })
  }

  function openDelete(folder: FolderRow) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDeleteTarget(folder)
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold">Folders</h1>
            <p className="text-text-secondary text-sm">Organize credentials and notes into separate folder kinds.</p>
          </div>
          <div className="inline-flex rounded-lg border border-border-subtle p-1" role="group" aria-label="Folder view mode">
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${viewMode === 'list' ? 'bg-surface-elevated text-text-primary' : 'text-text-muted'}`}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              onClick={() => void handleViewModeChange('list')}
            >
              <List size={14} aria-hidden="true" /> List
            </button>
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${viewMode === 'grid' ? 'bg-surface-elevated text-text-primary' : 'text-text-muted'}`}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              onClick={() => void handleViewModeChange('grid')}
            >
              <LayoutGrid size={14} aria-hidden="true" /> Grid
            </button>
          </div>
        </div>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}

      <div className="flex gap-2" role="tablist" aria-label="Folder kinds">
        {(['password', 'note'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={kind === k}
            className={`rounded-lg px-4 py-2 text-sm border ${kind === k ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
            onClick={() => setKind(k)}
          >
            {k === 'password' ? 'Password folders' : 'Note folders'}
          </button>
        ))}
      </div>

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-5">
        <h2 className="font-semibold mb-4">{kind === 'password' ? 'Password folders' : 'Note folders'}</h2>
        <div className={viewMode === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2'}>
          {folders.map((folder) => {
            const actions = (
              <div className="flex items-center gap-2">
                <button
                  className="rounded-md border border-border-subtle p-1.5 text-text-muted"
                  aria-label={folder.isFavorite ? `Unfavorite ${folder.displayName}` : `Favorite ${folder.displayName}`}
                  aria-pressed={folder.isFavorite}
                  onClick={() => void handleToggleFavorite(folder)}
                >
                  <Star size={14} className={folder.isFavorite ? 'fill-current text-status-warn' : ''} />
                </button>
                <button className="rounded-md border border-border-subtle p-1.5 text-text-muted" aria-label={`Rename ${folder.displayName}`} onClick={() => openRename(folder)}>
                  <Pencil size={14} />
                </button>
                <button className="rounded-md border border-status-danger/30 p-1.5 text-status-danger" aria-label={`Delete ${folder.displayName}`} onClick={() => openDelete(folder)}>
                  <Trash2 size={14} />
                </button>
              </div>
            )

            if (viewMode === 'grid') {
              return (
                <div key={folder.id} data-folder-id={folder.id} tabIndex={-1} className="rounded-lg border border-border-subtle p-4 flex flex-col gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`mt-1 inline-block h-3 w-3 shrink-0 rounded-full ${folderColorClass(folder.colorToken)}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm flex items-center gap-2">
                        <span className="truncate">{folder.displayName}</span>
                        {folder.isFavorite && <Star size={14} className="text-status-warn fill-current shrink-0" aria-hidden="true" />}
                      </div>
                      <div className="text-xs text-text-muted">
                        {FOLDER_COLOR_PRESETS.find((p) => p.token === folder.colorToken)?.label ?? 'No color'}
                      </div>
                    </div>
                  </div>
                  {actions}
                </div>
              )
            }

            return (
              <div key={folder.id} data-folder-id={folder.id} tabIndex={-1} className="rounded-lg border border-border-subtle p-3 flex items-center justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`inline-block h-3 w-3 rounded-full ${folderColorClass(folder.colorToken)}`} aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-medium text-sm flex items-center gap-2">
                      <span className="truncate">{folder.displayName}</span>
                      {folder.isFavorite && <Star size={14} className="text-status-warn fill-current" aria-hidden="true" />}
                    </div>
                    <div className="text-xs text-text-muted">
                      {FOLDER_COLOR_PRESETS.find((p) => p.token === folder.colorToken)?.label ?? 'No color'}
                    </div>
                  </div>
                </div>
                {actions}
              </div>
            )
          })}
          {folders.length === 0 && <p className="text-sm text-text-muted">No {kind} folders yet. Create one to organize items.</p>}
        </div>
      </section>

      <div>
        <button className="inline-flex items-center gap-2 rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={openCreate}>
          <Plus size={16} /> New folder
        </button>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={closeForm} />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-form-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-lg rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 id="folder-form-title" className="font-semibold">{form.mode === 'create' ? 'New folder' : 'Rename folder'}</h2>
              <button className="rounded-lg border border-border-subtle p-1.5 text-text-muted" onClick={closeForm} aria-label="Close folder form">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block text-text-muted">Folder name</span>
                <input
                  className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                  value={form.displayName}
                  onChange={(e) => setForm((p) => (p ? { ...p, displayName: e.target.value } : p))}
                  placeholder="Folder name"
                />
              </label>
              <div>
                <div className="mb-2 text-sm text-text-muted">Color</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`rounded-lg px-3 py-1.5 text-xs border ${form.colorToken === null ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
                    aria-pressed={form.colorToken === null}
                    onClick={() => setForm((p) => (p ? { ...p, colorToken: null } : p))}
                  >
                    No color
                  </button>
                  {FOLDER_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.token}
                      type="button"
                      className={`rounded-lg px-3 py-1.5 text-xs border inline-flex items-center gap-2 ${form.colorToken === preset.token ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
                      aria-pressed={form.colorToken === preset.token}
                      aria-label={`Color ${preset.label}`}
                      onClick={() => setForm((p) => (p ? { ...p, colorToken: preset.token } : p))}
                    >
                      <span className={`inline-block h-3 w-3 rounded-full ${preset.className}`} aria-hidden="true" />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeForm}>Cancel</button>
                <button className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleSaveForm()}>
                  {form.mode === 'create' ? 'Create' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={closeDelete} />
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-delete-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-lg rounded-2xl bg-surface-card border border-status-danger/30 p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="folder-delete-title" className="font-semibold mb-2">Delete folder “{deleteTarget.displayName}”?</h2>
            <p className="text-sm text-text-secondary mb-4">
              Items in this folder will be unassigned (moved to No folder). Vault items will not be deleted.
            </p>
            <div className="flex gap-2 justify-end">
              <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={closeDelete}>Cancel</button>
              <button className="rounded-lg bg-status-danger text-white px-4 py-2 text-sm" onClick={() => void handleDelete()}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}