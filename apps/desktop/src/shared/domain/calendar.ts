import type { TaskPriority, TaskStatus } from './task'

export type CalendarProjectionSource = 'task' | 'income'

export interface CalendarProjectionItem {
  /** Stable projection id: `${source}:${sourceId}` */
  id: string
  source: CalendarProjectionSource
  sourceId: string
  /** YYYY-MM-DD */
  date: string
  /**
   * Safe display label.
   * Task: decrypted task title (sensitive content; expose only through approved IPC/UI flows).
   * Income: generic safe label by default; no amount/source/category/notes.
   */
  title: string
  status?: TaskStatus
  priority?: TaskPriority | null
  isFavorite: boolean
  safeMetadata?: Record<string, string | number | boolean | null>
}

export interface CalendarProjectionQuery {
  /** YYYY-MM-DD inclusive */
  from: string
  /** YYYY-MM-DD inclusive */
  to: string
  sources?: CalendarProjectionSource[]
  includeCompleted?: boolean
}
