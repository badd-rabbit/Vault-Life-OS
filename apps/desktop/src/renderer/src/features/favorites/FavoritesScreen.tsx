import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Star, StarOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type { FolderListItemDto, VaultItemSummaryDto } from '@shared/ipc/contracts'
import { folderColorClass } from '../folders/folder-presets'
import { segmentFavorites } from './favorites-segments'

type Segment = 'folders' | 'credentials' | 'notes'

const SEGMENTS: Array<{ id: Segment; label: string; empty: string }> = [
  { id: 'folders', label: 'Folders', empty: 'No favorite folders yet.' },
  { id: 'credentials', label: 'Credentials', empty: 'No favorite credentials yet.' },
  { id: 'notes', label: 'Notes', empty: 'No favorite notes yet.' }
]

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function typeLabel(type: VaultItemSummaryDto['type']): string {
  switch (type) {
    case 'password_login':
      return 'Password'
    case 'payment_card':
      return 'Payment card'
    case 'identity':
      return 'Identity'
    case 'secure_note':
      return 'Secure note'
    default:
      return type
  }
}

function folderKindLabel(kind: FolderListItemDto['kind']): string {
  return kind === 'password' ? 'Password folder' : 'Note folder'
}

export function FavoritesScreen(): JSX.Element {
  const navigate = useNavigate()
  const [active, setActive] = useState<Segment>('folders')
  const [folders, setFolders] = useState<FolderListItemDto[]>([])
  const [items, setItems] = useState<VaultItemSummaryDto[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  async function refresh() {
    const [folderList, vaultList] = await Promise.all([ipcClient.folder.list(), ipcClient.vault.list()])
    setFolders(folderList)
    setItems(vaultList)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [folderList, vaultList] = await Promise.all([ipcClient.folder.list(), ipcClient.vault.list()])
        if (cancelled) return
        setFolders(folderList)
        setItems(vaultList)
      } catch (e) {
        if (!cancelled) setError(cleanErrorMessage(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const segments = useMemo(() => segmentFavorites(folders, items), [folders, items])

  const activeItems = active === 'folders' ? segments.folders : active === 'credentials' ? segments.credentials : segments.notes
  const activeEmpty = SEGMENTS.find((s) => s.id === active)?.empty ?? 'No favorites yet.'

  function openFolder(folder: FolderListItemDto) {
    navigate(`/folders?kind=${encodeURIComponent(folder.kind)}&focus=${encodeURIComponent(folder.id)}`)
  }

  function openVaultItem(item: VaultItemSummaryDto) {
    if (item.type === 'secure_note') {
      navigate(`/notes?open=${encodeURIComponent(item.id)}`)
      return
    }
    navigate(`/locker?open=${encodeURIComponent(item.id)}`)
  }

  async function unfavoriteFolder(id: string) {
    setError(null)
    try {
      await ipcClient.folder.setFavorite(id, false)
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function unfavoriteVaultItem(id: string) {
    setError(null)
    try {
      await ipcClient.vault.setFavorite(id, false)
      await refresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Favorites</h1>
        <p className="text-text-secondary text-sm">Quickly access starred folders, credentials, and notes.</p>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}

      <div role="tablist" aria-label="Favorite segments" className="flex flex-wrap gap-2">
        {SEGMENTS.map((segment) => {
          const selected = active === segment.id
          const count =
            segment.id === 'folders'
              ? segments.folders.length
              : segment.id === 'credentials'
                ? segments.credentials.length
                : segments.notes.length
          return (
            <button
              key={segment.id}
              role="tab"
              id={`favorites-tab-${segment.id}`}
              aria-selected={selected}
              aria-controls={`favorites-panel-${segment.id}`}
              tabIndex={selected ? 0 : -1}
              className={`rounded-lg px-4 py-2 text-sm border ${selected ? 'bg-surface-elevated border-accent-primary' : 'border-border-subtle text-text-muted'}`}
              onClick={() => setActive(segment.id)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                e.preventDefault()
                const idx = SEGMENTS.findIndex((s) => s.id === segment.id)
                const nextIdx = e.key === 'ArrowRight' ? (idx + 1) % SEGMENTS.length : (idx - 1 + SEGMENTS.length) % SEGMENTS.length
                setActive(SEGMENTS[nextIdx].id)
                const next = document.getElementById(`favorites-tab-${SEGMENTS[nextIdx].id}`)
                next?.focus()
              }}
            >
              {segment.label} <span className="text-text-muted">({count})</span>
            </button>
          )
        })}
      </div>

      <section
        role="tabpanel"
        id={`favorites-panel-${active}`}
        aria-labelledby={`favorites-tab-${active}`}
        className="rounded-2xl bg-surface-card border border-border-subtle p-5"
      >
        {loading ? (
          <p role="status" className="text-sm text-text-secondary">Loading favorites…</p>
        ) : activeItems.length === 0 ? (
          <p className="text-sm text-text-muted">{activeEmpty}</p>
        ) : (
          <div className="space-y-2">
            {active === 'folders'
              ? (segments.folders as FolderListItemDto[]).map((folder) => (
                  <div key={folder.id} className="rounded-lg border border-border-subtle p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`inline-block h-3 w-3 rounded-full ${folderColorClass(folder.colorToken)}`} aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-medium text-sm flex items-center gap-2">
                          <span className="truncate">{folder.displayName}</span>
                          <Star size={14} className="text-status-warn fill-current shrink-0" aria-hidden="true" />
                        </div>
                        <div className="text-xs text-text-muted">{folderKindLabel(folder.kind)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle px-2.5 py-1.5 text-xs text-text-muted"
                        aria-label={`Open ${folder.displayName}`}
                        onClick={() => openFolder(folder)}
                      >
                        <ExternalLink size={14} aria-hidden="true" /> Open
                      </button>
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle px-2.5 py-1.5 text-xs text-text-muted"
                        aria-label={`Unfavorite ${folder.displayName}`}
                        onClick={() => void unfavoriteFolder(folder.id)}
                      >
                        <StarOff size={14} aria-hidden="true" /> Unfavorite
                      </button>
                    </div>
                  </div>
                ))
              : (activeItems as VaultItemSummaryDto[]).map((item) => (
                  <div key={item.id} className="rounded-lg border border-border-subtle p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-sm flex items-center gap-2">
                        <span className="truncate">{item.title}</span>
                        <Star size={14} className="text-status-warn fill-current shrink-0" aria-hidden="true" />
                      </div>
                      <div className="text-xs text-text-muted">{typeLabel(item.type)}{item.maskedPreview ? ` • ${item.maskedPreview}` : ''}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle px-2.5 py-1.5 text-xs text-text-muted"
                        aria-label={`Open ${item.title}`}
                        onClick={() => openVaultItem(item)}
                      >
                        <ExternalLink size={14} aria-hidden="true" /> Open
                      </button>
                      <button
                        className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle px-2.5 py-1.5 text-xs text-text-muted"
                        aria-label={`Unfavorite ${item.title}`}
                        onClick={() => void unfavoriteVaultItem(item.id)}
                      >
                        <StarOff size={14} aria-hidden="true" /> Unfavorite
                      </button>
                    </div>
                  </div>
                ))}
          </div>
        )}
      </section>
    </div>
  )
}