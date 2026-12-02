import { useEffect, useState } from 'react'
import { ipcClient } from '../../lib/ipc-client'
import type { ProfileDto } from '@shared/ipc/contracts'

const MAX_DISPLAY_NAME_LENGTH = 80

function initials(name: string | null): string {
  const value = (name ?? '').trim()
  if (!value) return 'LU'
  const parts = value.split(/\s+/).filter(Boolean)
  const chars = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '')
  return chars.join('') || 'LU'
}

export function AccountProfileControls({
  onProfileChange
}: {
  onProfileChange?: (profile: ProfileDto | null) => void
} = {}): JSX.Element {
  const [profile, setProfile] = useState<ProfileDto | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function refresh(next?: ProfileDto | null): Promise<void> {
    try {
      const p = next === undefined ? await ipcClient.profile.get() : next
      setProfile(p)
      setDisplayName(p?.displayName ?? '')
      onProfileChange?.(p ?? null)
      if (p?.avatar) {
        const avatar = await ipcClient.profile.getAvatar()
        setAvatarDataUrl(avatar.ok ? avatar.dataUrl : null)
      } else {
        setAvatarDataUrl(null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load profile.')
    }
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const p = await ipcClient.profile.get()
        if (cancelled) return
        setProfile(p)
        setDisplayName(p?.displayName ?? '')
        onProfileChange?.(p)
        if (p?.avatar) {
          const avatar = await ipcClient.profile.getAvatar()
          if (cancelled) return
          setAvatarDataUrl(avatar.ok ? avatar.dataUrl : null)
        } else {
          setAvatarDataUrl(null)
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load profile.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSaveDisplayName(): Promise<void> {
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const normalized = displayName.trim()
      const value = normalized.length > 0 ? normalized : null
      const updated = await ipcClient.profile.updateDisplayName(value)
      await refresh(updated)
      setStatus(value ? 'Display name saved.' : 'Display name cleared.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save display name.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSetAvatar(): Promise<void> {
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const res = await ipcClient.profile.setAvatar()
      if (!res.ok) {
        if (!res.cancelled) setError('Failed to update avatar.')
        return
      }
      await refresh(res.profile)
      setStatus('Profile picture updated.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update avatar.')
    } finally {
      setBusy(false)
    }
  }

  async function handleClearAvatar(): Promise<void> {
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const updated = await ipcClient.profile.clearAvatar()
      await refresh(updated)
      setStatus('Profile picture removed.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove avatar.')
    } finally {
      setBusy(false)
    }
  }

  const nameValue = displayName
  const hasAvatar = Boolean(profile?.avatar)

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-accent-primary text-white flex items-center justify-center overflow-hidden border border-border-subtle shrink-0">
          {avatarDataUrl ? (
            <img src={avatarDataUrl} alt="Profile picture" className="h-full w-full object-cover" />
          ) : (
            <span className="text-lg font-semibold" aria-label="Default profile avatar">
              {initials(profile?.displayName ?? null)}
            </span>
          )}
        </div>
        <div className="space-y-2">
          <div className="text-sm text-text-secondary">Profile picture (PNG/JPEG/WebP, max 2MB)</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleSetAvatar()}
              disabled={busy || loading}
            >
              {hasAvatar ? 'Change picture' : 'Upload picture'}
            </button>
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
              onClick={() => void handleClearAvatar()}
              disabled={busy || loading || !hasAvatar}
            >
              Remove picture
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2 max-w-md">
        <label className="block">
          <span className="text-sm text-text-secondary mb-1 block">Display name</span>
          <input
            type="text"
            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
            placeholder="Your name"
            value={nameValue}
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={busy || loading}
            autoComplete="off"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-lg bg-accent-primary text-white px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => void handleSaveDisplayName()}
            disabled={busy || loading}
          >
            Save name
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => setDisplayName('')}
            disabled={busy || loading}
          >
            Clear
          </button>
        </div>
      </div>

      <div aria-live="polite" role="status" className="text-sm">
        {loading && <span className="text-text-muted">Loading profile…</span>}
        {!loading && status && <span className="text-status-success">{status}</span>}
        {!loading && error && <span className="text-status-danger">{error}</span>}
      </div>
    </div>
  )
}
