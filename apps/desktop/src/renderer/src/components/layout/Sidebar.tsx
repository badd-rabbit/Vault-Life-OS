import { ChevronLeft, ChevronRight } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { NAV_ITEMS, NAV_SECTIONS, type NavItem } from '../../app/nav-config'
import type { ProfileDto } from '@shared/ipc/contracts'

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  onLock: () => void
  profile?: ProfileDto | null
  profileAvatarDataUrl?: string | null
}

function initials(name: string | null | undefined): string {
  const value = (name ?? '').trim()
  if (!value) return 'VL'
  const parts = value.split(/\s+/).filter(Boolean)
  const chars = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '')
  return chars.join('') || 'VL'
}

function NavItemRow({
  item,
  collapsed,
  onLock
}: {
  item: NavItem
  collapsed: boolean
  onLock: () => void
}): JSX.Element {
  const Icon = item.icon
  const baseClass =
    'w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring'
  const inactiveClass = 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary'
  const activeClass = 'bg-surface-elevated text-text-primary font-medium border border-border-subtle'

  if (item.action === 'lock') {
    return (
      <button
        type="button"
        onClick={onLock}
        className={`${baseClass} ${inactiveClass}`}
        aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        data-tour="nav-lock"
      >
        <Icon size={18} aria-hidden="true" />
        {!collapsed && <span>{item.label}</span>}
      </button>
    )
  }

  return (
    <NavLink
      to={item.path}
      className={({ isActive }) => `${baseClass} ${isActive ? activeClass : inactiveClass}`}
      aria-label={collapsed ? item.label : undefined}
      title={collapsed ? item.label : undefined}
      data-tour={`nav-${item.path.replace(/\//g,'').replace(/[^a-z0-9-]/gi,'-').toLowerCase()}`}
    >
      <Icon size={18} aria-hidden="true" />
      {!collapsed && <span>{item.label}</span>}
    </NavLink>
  )
}

export function Sidebar({ collapsed, onToggle, onLock, profile, profileAvatarDataUrl }: SidebarProps): JSX.Element {
  const displayName = (profile?.displayName ?? '').trim() || 'Local User'
  const avatarLetter = initials(profile?.displayName ?? null)
  return (
    <aside
      id="app-sidebar"
      data-tour="sidebar"
      className={`shrink-0 h-screen sticky top-0 self-start border-r border-border-subtle bg-surface-card transition-[width] duration-200 motion-reduce:transition-none ${
        collapsed ? 'w-[72px]' : 'w-64'
      }`}
      aria-label="Primary navigation"
    >
      <div className="flex h-full flex-col p-3">
        <div className={`flex items-center px-2 py-3 ${collapsed ? 'flex-col gap-2 justify-center' : 'gap-3 justify-between'}`}>
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-primary text-white text-sm font-semibold overflow-hidden"
              aria-hidden="true"
            >
              {profileAvatarDataUrl ? (
                <img src={profileAvatarDataUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                avatarLetter
              )}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{displayName}</div>
                <div className="text-xs text-text-muted truncate">Vault Life OS</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="rounded-md p-1.5 text-text-secondary hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
          </button>
        </div>

        <nav className="mt-2 flex-1 space-y-4 overflow-y-auto" aria-label="Main">
          {NAV_SECTIONS.map((section) => (
            <div key={section.key}>
              {!collapsed && (
                <div className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-text-muted">
                  {section.label}
                </div>
              )}
              <ul className="space-y-1">
                {NAV_ITEMS.filter((i) => i.section === section.key).map((item) => (
                  <li key={item.label}>
                    <NavItemRow item={item} collapsed={collapsed} onLock={onLock} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  )
}
