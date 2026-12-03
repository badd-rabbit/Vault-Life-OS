import { Suspense, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from '../components/layout/Sidebar'
import type { ProfileDto } from '@shared/ipc/contracts'

interface AppShellProps {
  onLock: () => Promise<void> | void
  profile?: ProfileDto | null
  profileAvatarDataUrl?: string | null
}

const STORAGE_KEY = 'vlos.ui.sidebarCollapsed'

export function AppShell({ onLock, profile, profileAvatarDataUrl }: AppShellProps): JSX.Element {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  function handleToggle() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  return (
    <div className="h-screen overflow-hidden bg-surface-bg text-text-primary flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Sidebar
        collapsed={collapsed}
        onToggle={handleToggle}
        onLock={() => void onLock()}
        profile={profile ?? null}
        profileAvatarDataUrl={profileAvatarDataUrl ?? null}
      />
      <div className="flex-1 min-w-0 flex flex-col">
        <main id="main-content" tabIndex={-1} className="flex-1 p-6 overflow-auto focus:outline-none">
          <div className="mx-auto max-w-6xl">
            <Suspense fallback={<div role="status" className="text-sm text-text-secondary">Loading…</div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
