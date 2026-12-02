import type { AuditEventType } from '@shared/domain/audit'
import type { AuditEventDto } from '@shared/ipc/contracts'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRightLeft,
  Banknote,
  CheckSquare,
  Copy,
  CreditCard,
  Download,
  Eraser,
  Eye,
  FileText,
  Folder,
  KeyRound,
  Lock,
  Pencil,
  PlusCircle,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Upload,
  User,
  UserCircle
} from 'lucide-react'

export interface ActivityLabel {
  primary: string
  secondary?: string
}

const EVENT_TYPE_LABELS: Record<AuditEventType, string> = {
  unlock: 'Vault unlocked',
  lock: 'Vault locked',
  reauth: 'Re-authentication',
  reveal: 'Field revealed',
  copy: 'Copied to clipboard',
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  export: 'Exported',
  recovery: 'Recovery',
  settings: 'Settings changed',
  favorite: 'Favorite updated',
  move: 'Moved',
  clear: 'Activity cleared',
  import: 'Imported'
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function humanizeToken(value: string): string {
  return value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function safeSecondary(parts: Array<string | null | undefined | false>): string | undefined {
  const filtered = parts.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
  if (filtered.length === 0) return undefined
  return filtered.join(' · ')
}

function formatItemType(itemType: string | null | undefined): string | null {
  if (!itemType) return null
  // itemType can be like "password" or "folder:notes" - keep as safe display text.
  const normalized = itemType.replace(/[:_]+/g, ' ').trim()
  if (!normalized) return null
  return humanizeToken(normalized)
}

function formatResultSuffix(result: AuditEventDto['result']): string {
  return result === 'failure' ? ' failed' : ''
}

export function getActivityEventTypeLabel(eventType: AuditEventType): string {
  return EVENT_TYPE_LABELS[eventType] ?? humanizeToken(String(eventType))
}

const EVENT_TYPE_ICONS: Record<AuditEventType, LucideIcon> = {
  unlock: Unlock,
  lock: Lock,
  reauth: ShieldCheck,
  reveal: Eye,
  copy: Copy,
  create: PlusCircle,
  update: Pencil,
  delete: Trash2,
  export: Download,
  recovery: KeyRound,
  settings: Settings,
  favorite: Star,
  move: ArrowRightLeft,
  clear: Eraser,
  import: Upload
}

export function getActivityEventIcon(eventType: AuditEventType): LucideIcon {
  return EVENT_TYPE_ICONS[eventType] ?? Settings
}

const KNOWN_ITEM_TYPE_LABELS: Record<string, string> = {
  password: 'Password',
  password_login: 'Password',
  login: 'Password',
  secure_note: 'Secure note',
  note: 'Secure note',
  notes: 'Secure note',
  payment_card: 'Payment card',
  card: 'Payment card',
  identity: 'Identity',
  task: 'Task',
  tasks: 'Task',
  income: 'Income record',
  income_record: 'Income record',
  profile: 'Profile',
  user_profile: 'Profile',
  folder: 'Folder',
  'folder:notes': 'Notes folder',
  'folder:tasks': 'Tasks folder',
  'folder:income': 'Income folder',
  'folder:passwords': 'Passwords folder'
}

function normalizeItemTypeKey(itemType: string): string {
  return itemType.trim().toLowerCase()
}

export function getActivityItemLabel(event: AuditEventDto): string | null {
  const metadata = event.metadata ?? {}
  const entity = asString(metadata.entity)
  const kind = asString(metadata.kind)

  if (event.itemType) {
    const key = normalizeItemTypeKey(event.itemType)
    const known = KNOWN_ITEM_TYPE_LABELS[key]
    if (known) return known

    if (key.startsWith('folder:')) {
      const folderKind = key.slice('folder:'.length)
      if (folderKind === 'notes') return 'Notes folder'
      if (folderKind === 'tasks') return 'Tasks folder'
      if (folderKind === 'income') return 'Income folder'
      if (folderKind === 'passwords') return 'Passwords folder'
      return 'Folder'
    }
  }

  if (entity === 'folder') {
    if (kind === 'notes') return 'Notes folder'
    if (kind === 'tasks') return 'Tasks folder'
    if (kind === 'income') return 'Income folder'
    if (kind === 'passwords') return 'Passwords folder'
    return 'Folder'
  }
  if (entity === 'profile') return 'Profile'
  if (entity === 'task') return 'Task'
  if (entity === 'income') return 'Income record'

  // Event-level safe module fallbacks (no secret values)
  if (event.eventType === 'export' || event.eventType === 'import') {
    const format = asString(metadata.format)
    if (event.eventType === 'export' && format === 'csv_plaintext') return 'CSV export'
    if (event.eventType === 'export') return 'Encrypted backup'
    if (event.eventType === 'import') return 'CSV import'
  }
  if (event.eventType === 'recovery') return 'Recovery'
  if (event.eventType === 'settings') return 'Settings'
  if (event.eventType === 'unlock' || event.eventType === 'lock' || event.eventType === 'reauth') return 'Vault'

  return null
}

const KNOWN_ITEM_TYPE_ICONS: Record<string, LucideIcon> = {
  password: KeyRound,
  password_login: KeyRound,
  login: KeyRound,
  secure_note: FileText,
  note: FileText,
  notes: FileText,
  payment_card: CreditCard,
  card: CreditCard,
  identity: User,
  task: CheckSquare,
  tasks: CheckSquare,
  income: Banknote,
  income_record: Banknote,
  profile: UserCircle,
  user_profile: UserCircle,
  folder: Folder,
  'folder:notes': Folder,
  'folder:tasks': Folder,
  'folder:income': Folder,
  'folder:passwords': Folder
}

export function getActivityItemIcon(event: AuditEventDto): LucideIcon {
  const metadata = event.metadata ?? {}
  const entity = asString(metadata.entity)

  if (event.itemType) {
    const key = normalizeItemTypeKey(event.itemType)
    const known = KNOWN_ITEM_TYPE_ICONS[key]
    if (known) return known
    if (key.startsWith('folder:')) return Folder
  }

  if (entity === 'folder') return Folder
  if (entity === 'profile') return UserCircle
  if (entity === 'task') return CheckSquare
  if (entity === 'income') return Banknote

  // Fallback to event icon for module-level events
  return getActivityEventIcon(event.eventType)
}

export function getActivityLabel(event: AuditEventDto): ActivityLabel {
  const metadata = event.metadata ?? {}
  const action = asString(metadata.action)
  const phase = asString(metadata.phase)
  const format = asString(metadata.format)
  const encrypted = asBoolean(metadata.encrypted)
  const source = asString(metadata.source)
  const method = asString(metadata.method)
  const entity = asString(metadata.entity)
  const kind = asString(metadata.kind)
  const isFavorite = asBoolean(metadata.isFavorite)

  const failure = event.result === 'failure'
  const fail = formatResultSuffix(event.result)
  const itemType = formatItemType(event.itemType)

  // Export
  if (event.eventType === 'export') {
    if (format === 'csv_plaintext') {
      return {
        primary: `CSV plaintext export${fail}`,
        secondary: safeSecondary([itemType, failure ? 'Metadata only' : undefined])
      }
    }
    if (encrypted === true || format === 'encrypted_json' || format === 'backup') {
      return { primary: `Encrypted backup export${fail}`, secondary: safeSecondary([itemType]) }
    }
    return { primary: `Export${fail}`, secondary: safeSecondary([itemType]) }
  }

  // Import
  if (event.eventType === 'import') {
    if (phase === 'preview') {
      return { primary: `CSV import preview${fail}`, secondary: safeSecondary([itemType]) }
    }
    if (phase === 'commit') {
      return { primary: `CSV import committed${fail}`, secondary: safeSecondary([itemType]) }
    }
    return { primary: `Import${fail}`, secondary: safeSecondary([itemType]) }
  }

  // Recovery
  if (event.eventType === 'recovery') {
    if (action === 'generate') return { primary: `Recovery code generated${fail}` }
    if (action === 'regenerate') return { primary: `Recovery code regenerated${fail}` }
    if (action === 'use') return { primary: `Recovery code used${fail}` }
    return { primary: `Recovery${fail}` }
  }

  // Settings-like actions
  if (event.eventType === 'settings') {
    if (action === 'reset_vault') {
      if (phase === 'pre_reset') return { primary: 'Vault reset (pre-reset)' }
      return { primary: `Vault reset${fail}` }
    }
    if (action === 'master_password_change') return { primary: `Master password change${fail}` }
    if (action === 'biometric_enroll') return { primary: `Biometric unlock enabled${fail}` }
    if (action === 'biometric_disable') return { primary: `Biometric unlock disabled${fail}` }
    if (action === 'profile_avatar_set') return { primary: `Profile avatar updated${fail}` }
    if (action === 'profile_avatar_clear') return { primary: `Profile avatar removed${fail}` }
    if (action === 'profile_display_name_set') return { primary: `Profile display name updated${fail}` }
    if (action === 'profile_display_name_clear') return { primary: `Profile display name cleared${fail}` }
    if (action === 'set') return { primary: `Setting updated${fail}` }
    if (action === 'settings.set') return { primary: `Setting updated${fail}` }
    if (entity === 'profile') return { primary: `Profile settings${fail}` }
    return { primary: `Settings${fail}` }
  }

  // Copy
  if (event.eventType === 'copy') {
    if (source === 'generator') return { primary: `Generated password copied${fail}` }
    return { primary: `Copied to clipboard${fail}`, secondary: safeSecondary([itemType]) }
  }

  // Reveal
  if (event.eventType === 'reveal') {
    if (action === 'edit_load') return { primary: `Item opened for edit${fail}`, secondary: safeSecondary([itemType]) }
    return { primary: `Field revealed${fail}`, secondary: safeSecondary([itemType]) }
  }

  // CRUD + favorite/move
  if (event.eventType === 'create') {
    if (action === 'duplicate') return { primary: `Item duplicated${fail}`, secondary: safeSecondary([itemType]) }
    return {
      primary: `Created${fail}`,
      secondary: safeSecondary([itemType, entity === 'folder' && kind ? `${humanizeToken(kind)} folder` : null])
    }
  }
  if (event.eventType === 'update') {
    return {
      primary: `Updated${fail}`,
      secondary: safeSecondary([itemType, entity === 'folder' && kind ? `${humanizeToken(kind)} folder` : null])
    }
  }
  if (event.eventType === 'delete') {
    return {
      primary: `Deleted${fail}`,
      secondary: safeSecondary([itemType, entity === 'folder' && kind ? `${humanizeToken(kind)} folder` : null])
    }
  }
  if (event.eventType === 'favorite') {
    if (isFavorite === true) return { primary: `Added to favorites${fail}`, secondary: safeSecondary([itemType]) }
    if (isFavorite === false) return { primary: `Removed from favorites${fail}`, secondary: safeSecondary([itemType]) }
    return { primary: `Favorite updated${fail}`, secondary: safeSecondary([itemType]) }
  }
  if (event.eventType === 'move') {
    return { primary: `Moved${fail}`, secondary: safeSecondary([itemType]) }
  }

  // Auth
  if (event.eventType === 'unlock') {
    if (method === 'biometric') return { primary: `Vault unlocked with biometrics${fail}` }
    if (action === 'setup') return { primary: `Vault setup completed${fail}` }
    return { primary: `Vault unlocked${fail}` }
  }
  if (event.eventType === 'lock') return { primary: `Vault locked${fail}` }
  if (event.eventType === 'reauth') {
    if (method === 'biometric') return { primary: `Biometric re-authentication${fail}` }
    return { primary: `Re-authentication${fail}` }
  }
  if (event.eventType === 'clear') return { primary: `Activity cleared${fail}` }

  return { primary: `${getActivityEventTypeLabel(event.eventType)}${fail}`, secondary: safeSecondary([itemType]) }
}
