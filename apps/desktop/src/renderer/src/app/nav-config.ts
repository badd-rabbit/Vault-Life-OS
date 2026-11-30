import {
  LayoutDashboard,
  Lock,
  FolderClosed,
  Star,
  KeyRound,
  Activity,
  Settings,
  WalletCards,
  StickyNote,
  CheckSquare,
  CalendarDays,
  TrendingUp,
  type LucideIcon
} from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  section: 'modules' | 'tools' | 'rest'
  action?: 'lock'
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, section: 'modules' },
  { label: 'Locker', path: '/locker', icon: WalletCards, section: 'modules' },
  { label: 'Notes', path: '/notes', icon: StickyNote, section: 'modules' },
  { label: 'Tasks', path: '/tasks', icon: CheckSquare, section: 'modules' },
  { label: 'Calendar', path: '/calendar', icon: CalendarDays, section: 'modules' },
  { label: 'Income', path: '/income', icon: TrendingUp, section: 'modules' },
  { label: 'Folders', path: '/folders', icon: FolderClosed, section: 'tools' },
  { label: 'Favorite', path: '/favorites', icon: Star, section: 'tools' },
  { label: 'Generate password', path: '/generator', icon: KeyRound, section: 'tools' },
  { label: 'Activity log', path: '/activity', icon: Activity, section: 'rest' },
  { label: 'Settings', path: '/settings', icon: Settings, section: 'rest' },
  { label: 'Lock', path: '#lock', icon: Lock, section: 'rest', action: 'lock' }
]

export const NAV_SECTIONS: { key: NavItem['section']; label: string }[] = [
  { key: 'modules', label: 'Modules' },
  { key: 'tools', label: 'Tools' },
  { key: 'rest', label: 'Rest' }
]
