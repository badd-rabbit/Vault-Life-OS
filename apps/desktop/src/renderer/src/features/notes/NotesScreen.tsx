import { useEffect, useRef, useState } from 'react'
import { Columns2, Copy, Eye, EyeOff, FolderInput, FolderPlus, Plus, Save, Search, Star, Trash2, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type { FolderListItemDto, SearchQueryResponse, VaultItemSummaryDto } from '@shared/ipc/contracts'
import { SafeMarkdown } from '../../components/SafeMarkdown'

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

interface NoteEditorState {
  id: string | null
  title: string
  noteBody: string
  isFavorite: boolean
  tags: string[]
  folderId: string | null
}

function emptyEditor(): NoteEditorState {
  return { id: null, title: '', noteBody: '', isFavorite: false, tags: [], folderId: null }
}

export function NotesScreen(): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const [items, setItems] = useState<VaultItemSummaryDto[]>([])
  const [folders, setFolders] = useState<FolderListItemDto[]>([])
  const [folderFilter, setFolderFilter] = useState<string>('all')
  const [newFolderName, setNewFolderName] = useState('')
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchQueryResponse | null>(null)
  const [searching, setSearching] = useState(false)
  const [editor, setEditor] = useState<NoteEditorState>(emptyEditor())
  const [mode, setMode] = useState<'edit' | 'preview' | 'split'>('edit')
  const [editorOpen, setEditorOpen] = useState(false)
  const [reauthFor, setReauthFor] = useState<{ action: 'open' | 'duplicate'; id: string } | null>(null)
  const [reauthPassword, setReauthPassword] = useState('')
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [movingId, setMovingId] = useState<string | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const reauthRef = useRef<HTMLDivElement | null>(null)
  const deleteDialogRef = useRef<HTMLDivElement | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const consumedOpenRef = useRef<string | null>(null)
  const openNoteRef = useRef<(id: string, trigger?: HTMLElement | null) => Promise<void>>(async () => {})

  async function refreshItems(filter = folderFilter) {
    const folderId = filter === 'all' ? undefined : filter === 'none' ? null : filter
    setItems(await ipcClient.vault.list({ type: 'secure_note', folderId }))
  }

  async function refreshFolders() {
    setFolders(await ipcClient.folder.list('note'))
  }

  useEffect(() => {
    void refreshFolders().catch((e) => setError(cleanErrorMessage(e)))
  }, [])

  useEffect(() => {
    void refreshItems(folderFilter).catch((e) => setError(cleanErrorMessage(e)))
  }, [folderFilter])

  function getFocusable(container: HTMLElement | null): HTMLElement[] {
    if (!container) return []
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
  }

  function closeEditor() {
    setEditorOpen(false)
    setEditor(emptyEditor())
    setMode('edit')
    const trigger = triggerRef.current
    triggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }

  async function handleCreateFolder() {
    const name = newFolderName.trim()
    if (!name) return
    setError(null)
    try {
      await ipcClient.folder.create({ kind: 'note', payload: { displayName: name } })
      setNewFolderName('')
      setShowNewFolder(false)
      await refreshFolders()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleSearch() {
    const q = searchQuery.trim()
    if (!q) {
      setSearchResults(null)
      return
    }
    setError(null)
    setSearching(true)
    try {
      const res = await ipcClient.search.query({ q, modules: ['vault'], vaultTypes: ['secure_note'] })
      setSearchResults(res)
    } catch (e) {
      setError(cleanErrorMessage(e))
    } finally {
      setSearching(false)
    }
  }

  function clearSearch() {
    setSearchQuery('')
    setSearchResults(null)
  }

  async function openNote(id: string, trigger?: HTMLElement | null) {
    setError(null)
    triggerRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    try {
      const item = await ipcClient.vault.getForEdit(id)
      const summary = items.find((i) => i.id === id)
      setEditor({
        id: item.id,
        title: item.title,
        noteBody: typeof item.sensitivePayload.noteBody === 'string' ? item.sensitivePayload.noteBody : '',
        isFavorite: summary?.isFavorite ?? false,
        tags: summary?.tags ?? [],
        folderId: summary?.folderId ?? null
      })
      setMode('preview')
      setEditorOpen(true)
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) setReauthFor({ action: 'open', id })
      else {
        triggerRef.current = null
        setError(msg)
      }
    }
  }
  openNoteRef.current = openNote

  useEffect(() => {
    const targetId = searchParams.get('open')
    if (!targetId || consumedOpenRef.current === targetId) return
    consumedOpenRef.current = targetId
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('open')
      return next
    }, { replace: true })
    void openNoteRef.current(targetId)
  }, [searchParams, setSearchParams])

  function startNewNote() {
    setError(null)
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setEditor(emptyEditor())
    setMode('edit')
    setEditorOpen(true)
  }

  async function handleSave() {
    setError(null)
    try {
      if (editor.id) {
        await ipcClient.vault.update({
          id: editor.id,
          title: editor.title,
          tags: editor.tags,
          folderId: editor.folderId,
          isFavorite: editor.isFavorite,
          sensitivePayload: { noteBody: editor.noteBody }
        })
      } else {
        await ipcClient.vault.create({
          type: 'secure_note',
          title: editor.title || 'Untitled note',
          tags: [],
          folderId: null,
          isFavorite: false,
          sensitivePayload: { noteBody: editor.noteBody }
        })
      }
      await refreshAfterMutation()
      closeEditor()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function refreshAfterMutation() {
    await Promise.all([refreshItems(folderFilter), refreshFolders()])
    if (searchQuery.trim() && searchResults) await handleSearch()
  }

  async function handleDuplicate(id: string) {
    setError(null)
    try {
      await ipcClient.vault.duplicate(id)
      await refreshAfterMutation()
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) setReauthFor({ action: 'duplicate', id })
      else setError(msg)
    }
  }

  async function handleToggleFavorite(item: VaultItemSummaryDto) {
    setError(null)
    try {
      await ipcClient.vault.setFavorite(item.id, !item.isFavorite)
      await refreshAfterMutation()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleMove(id: string, folderId: string | null) {
    setError(null)
    try {
      await ipcClient.vault.setFolder(id, folderId)
      setMovingId(null)
      await refreshAfterMutation()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  function requestDelete(id: string) {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDeleteConfirmId(id)
  }

  async function confirmDelete() {
    if (!deleteConfirmId) return
    setError(null)
    const id = deleteConfirmId
    try {
      await ipcClient.vault.delete(id)
      setDeleteConfirmId(null)
      if (editor.id === id) closeEditor()
      await refreshAfterMutation()
      const trigger = triggerRef.current
      triggerRef.current = null
      if (trigger && document.contains(trigger)) trigger.focus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function retryReauthAction(pending: { action: 'open' | 'duplicate'; id: string }) {
    if (pending.action === 'open') await openNote(pending.id)
    if (pending.action === 'duplicate') await handleDuplicate(pending.id)
  }

  async function handleReauthSubmit() {
    if (!reauthFor) return
    setError(null)
    try {
      await ipcClient.auth.reauth(reauthPassword)
      const pending = reauthFor
      setReauthFor(null)
      setReauthPassword('')
      await retryReauthAction(pending)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleReauthBiometric() {
    if (!reauthFor) return
    setError(null)
    try {
      await ipcClient.auth.reauthBiometric()
      const pending = reauthFor
      setReauthFor(null)
      setReauthPassword('')
      await retryReauthAction(pending)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  useEffect(() => {
    if (!editorOpen && !reauthFor && !deleteConfirmId) return
    const dialog = deleteConfirmId ? deleteDialogRef.current : reauthFor ? reauthRef.current : dialogRef.current
    const focusable = getFocusable(dialog)
    ;(focusable[0] ?? dialog)?.focus()
  }, [editorOpen, reauthFor, deleteConfirmId, mode])

  useEffect(() => {
    if (!editorOpen && !reauthFor && !deleteConfirmId) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (deleteConfirmId) {
          setDeleteConfirmId(null)
          const trigger = triggerRef.current
          triggerRef.current = null
          if (trigger && document.contains(trigger)) trigger.focus()
          return
        }
        if (reauthFor) {
          setReauthFor(null)
          setReauthPassword('')
          return
        }
        closeEditor()
        return
      }
      if (e.key !== 'Tab') return
      const activeDialog = deleteConfirmId ? deleteDialogRef.current : reauthFor ? reauthRef.current : dialogRef.current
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
  }, [editorOpen, reauthFor, deleteConfirmId])

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Notes</h1>
          <p className="text-text-secondary text-sm">Private markdown-style secure notes, encrypted at rest.</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={startNewNote}>
          <Plus size={16} /> New note
        </button>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}

      <section className="rounded-2xl bg-surface-card border border-border-subtle p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-semibold">Secure notes</h2>
            <p className="text-xs text-text-muted">Search uses D-032 in-memory decrypted search; no plaintext secret index.</p>
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <label className="sr-only" htmlFor="notes-search">Search notes</label>
            <input
              id="notes-search"
              className="flex-1 md:w-64 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
              placeholder="Search notes"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void handleSearch() }}
            />
            <button className="rounded-lg border border-border-subtle px-3 py-2 text-sm inline-flex items-center gap-1" onClick={() => void handleSearch()} disabled={searching}>
              <Search size={14} /> {searching ? 'Searching' : 'Search'}
            </button>
            {searchResults && (
              <button className="rounded-lg border border-border-subtle px-3 py-2 text-sm" onClick={clearSearch}>Clear</button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <label className="text-sm text-text-muted" htmlFor="notes-folder-filter">Folder</label>
            <select
              id="notes-folder-filter"
              className="rounded-lg border border-border-subtle bg-surface-elevated px-2 py-1.5 text-sm"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
            >
              <option value="all">All notes</option>
              <option value="none">No folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.displayName}</option>
              ))}
            </select>
          </div>
          <div>
            {!showNewFolder ? (
              <button className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm inline-flex items-center gap-1" onClick={() => setShowNewFolder(true)}>
                <FolderPlus size={14} /> New folder
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="new-note-folder">New folder name</label>
                <input
                  id="new-note-folder"
                  className="rounded-lg border border-border-subtle bg-surface-elevated px-2 py-1.5 text-sm"
                  placeholder="Folder name"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleCreateFolder() }}
                />
                <button className="rounded-lg bg-accent-primary text-white px-3 py-1.5 text-sm" onClick={() => void handleCreateFolder()}>Create</button>
                <button className="rounded-lg border border-border-subtle px-3 py-1.5 text-sm" onClick={() => { setShowNewFolder(false); setNewFolderName('') }}>Cancel</button>
              </div>
            )}
          </div>
        </div>

        {searchResults ? (
          <div className="space-y-2" aria-live="polite">
            <p className="text-xs text-text-muted">{searchResults.items.length} result(s) for notes search.</p>
            {searchResults.items.map((result) => (
              <div key={result.id} className="rounded-lg border border-border-subtle p-3">
                <button className="text-left w-full" onClick={(e) => void openNote(result.entityId, e.currentTarget)}>
                  <div className="font-medium text-sm">{result.title}</div>
                  {result.snippet && <div className="text-xs text-text-secondary mt-1">{result.snippet}</div>}
                  <div className="text-xs text-text-muted mt-1">Matched: {result.matchedFields.join(', ') || 'title'}</div>
                </button>
              </div>
            ))}
            {searchResults.items.length === 0 && <p className="text-sm text-text-muted">No matching notes found.</p>}
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="rounded-lg border border-border-subtle p-3">
                <div className="flex items-center justify-between gap-3">
                  <button className="text-left flex-1" onClick={(e) => void openNote(item.id, e.currentTarget)}>
                    <div className="font-medium text-sm flex items-center gap-2">
                      {item.isFavorite && <Star size={14} className="text-status-warn fill-current" aria-hidden="true" />}
                      <span>{item.title}</span>
                    </div>
                    <div className="text-xs text-text-muted">{new Date(item.updatedAt).toLocaleString()}</div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      className="rounded-md border border-border-subtle p-1.5 text-text-muted hover:text-text-primary"
                      aria-label={item.isFavorite ? `Unfavorite ${item.title}` : `Favorite ${item.title}`}
                      aria-pressed={item.isFavorite}
                      onClick={() => void handleToggleFavorite(item)}
                    >
                      <Star size={14} className={item.isFavorite ? 'fill-current text-status-warn' : ''} />
                    </button>
                    <button
                      className="rounded-md border border-border-subtle p-1.5 text-text-muted hover:text-text-primary"
                      aria-label={`Duplicate ${item.title}`}
                      onClick={() => void handleDuplicate(item.id)}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      className="rounded-md border border-border-subtle p-1.5 text-text-muted hover:text-text-primary"
                      aria-label={`Move ${item.title}`}
                      aria-expanded={movingId === item.id}
                      onClick={() => setMovingId((prev) => (prev === item.id ? null : item.id))}
                    >
                      <FolderInput size={14} />
                    </button>
                    <button
                      className="rounded-md border border-status-danger/30 p-1.5 text-status-danger"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => requestDelete(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {movingId === item.id && (
                  <div className="mt-3 flex items-center gap-2 text-sm">
                    <label className="text-text-muted" htmlFor={`move-note-${item.id}`}>Move to</label>
                    <select
                      id={`move-note-${item.id}`}
                      className="rounded-lg border border-border-subtle bg-surface-elevated px-2 py-1.5 text-sm"
                      value={item.folderId ?? ''}
                      onChange={(e) => void handleMove(item.id, e.target.value || null)}
                    >
                      <option value="">No folder</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>{f.displayName}</option>
                      ))}
                    </select>
                    <button className="text-xs text-text-muted underline" onClick={() => setMovingId(null)}>Cancel</button>
                    {folders.length === 0 && <span className="text-xs text-text-muted">No note folders available.</span>}
                  </div>
                )}
              </div>
            ))}
            {items.length === 0 && <p className="text-sm text-text-muted">No secure notes found for this filter.</p>}
          </div>
        )}
      </section>

      {reauthFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => { setReauthFor(null); setReauthPassword('') }} />
          <div
            ref={reauthRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notes-reauth-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-xl rounded-2xl bg-surface-card border border-status-warn/30 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="notes-reauth-title" className="font-semibold mb-2">Re-authentication required</h3>
            <p className="text-sm text-text-secondary mb-3">
              {reauthFor.action === 'duplicate'
                ? 'Recent re-auth is required before duplicating secure note content (D-011).'
                : 'Recent re-auth is required before opening secure note content (D-011).'}
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                className="flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                placeholder="Master password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleReauthSubmit() }}
              />
              <button className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleReauthSubmit()}>Confirm</button>
              <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => void handleReauthBiometric()}>Use biometrics</button>
              <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => { setReauthFor(null); setReauthPassword('') }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => { setDeleteConfirmId(null); const t = triggerRef.current; triggerRef.current = null; if (t && document.contains(t)) t.focus() }} />
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notes-delete-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-md rounded-2xl bg-surface-card border border-status-danger/30 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="notes-delete-title" className="font-semibold mb-2">Delete note?</h3>
            <p className="text-sm text-text-secondary mb-4">This will remove the secure note. This action cannot be undone from the Notes screen.</p>
            <div className="flex gap-2 justify-end">
              <button
                className="rounded-lg border border-border-subtle px-4 py-2 text-sm"
                onClick={() => { setDeleteConfirmId(null); const t = triggerRef.current; triggerRef.current = null; if (t && document.contains(t)) t.focus() }}
              >
                Cancel
              </button>
              <button className="rounded-lg bg-status-danger text-white px-4 py-2 text-sm" onClick={() => void confirmDelete()}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {editorOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => closeEditor()} />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-editor-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 gap-3">
              <h2 id="note-editor-title" className="font-semibold">{editor.id ? 'Edit secure note' : 'New secure note'}</h2>
              <button className="rounded-lg border border-border-subtle p-1.5 text-text-muted" onClick={() => closeEditor()} aria-label="Close note editor">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block text-text-muted">Title</span>
                <input
                  className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                  value={editor.title}
                  onChange={(e) => setEditor((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Note title"
                />
              </label>

              <div className="flex items-center gap-2" role="group" aria-label="Note editor mode">
                <button
                  type="button"
                  className={`rounded-lg px-3 py-1.5 text-xs border ${mode === 'edit' ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
                  aria-pressed={mode === 'edit'}
                  onClick={() => setMode('edit')}
                >
                  <EyeOff size={14} className="inline mr-1" /> Edit
                </button>
                <button
                  type="button"
                  className={`rounded-lg px-3 py-1.5 text-xs border ${mode === 'preview' ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
                  aria-pressed={mode === 'preview'}
                  onClick={() => setMode('preview')}
                >
                  <Eye size={14} className="inline mr-1" /> Preview
                </button>
                <button
                  type="button"
                  className={`rounded-lg px-3 py-1.5 text-xs border ${mode === 'split' ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
                  aria-pressed={mode === 'split'}
                  onClick={() => setMode('split')}
                >
                  <Columns2 size={14} className="inline mr-1" /> Split
                </button>
              </div>

              {mode === 'edit' && (
                <label className="block text-sm">
                  <span className="mb-1 block text-text-muted">Markdown</span>
                  <textarea
                    className="w-full min-h-64 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 font-mono text-sm"
                    value={editor.noteBody}
                    onChange={(e) => setEditor((p) => ({ ...p, noteBody: e.target.value }))}
                    placeholder="# My secure note\n\nWrite markdown here..."
                  />
                </label>
              )}

              {mode === 'preview' && (
                <div>
                  <div className="mb-1 block text-sm text-text-muted">Preview (sanitized, no raw HTML)</div>
                  <div className="min-h-64 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 prose prose-sm max-w-none">
                    {editor.noteBody.trim() ? <SafeMarkdown markdown={editor.noteBody} /> : <p className="text-text-muted">Nothing to preview.</p>}
                  </div>
                </div>
              )}

              {mode === 'split' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block text-sm">
                    <span className="mb-1 block text-text-muted">Markdown</span>
                    <textarea
                      className="w-full min-h-64 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 font-mono text-sm"
                      value={editor.noteBody}
                      onChange={(e) => setEditor((p) => ({ ...p, noteBody: e.target.value }))}
                      placeholder="# My secure note\n\nWrite markdown here..."
                    />
                  </label>
                  <div>
                    <div className="mb-1 block text-sm text-text-muted">Preview (sanitized, no raw HTML)</div>
                    <div className="min-h-64 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 prose prose-sm max-w-none overflow-auto">
                      {editor.noteBody.trim() ? <SafeMarkdown markdown={editor.noteBody} /> : <p className="text-text-muted">Nothing to preview.</p>}
                    </div>
                  </div>
                </div>
              )}

              <p className="text-xs text-text-muted">
                Supports headings, bold/italic, lists, quotes, code, tables, and links. Raw HTML, images, and embeds are blocked.
              </p>

              <div className="flex gap-2">
                <button className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm inline-flex items-center gap-2" onClick={() => void handleSave()}>
                  <Save size={14} /> Save
                </button>
                <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => closeEditor()}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}