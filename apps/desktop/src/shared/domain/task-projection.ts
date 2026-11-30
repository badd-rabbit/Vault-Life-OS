import type { TaskPriority, TaskStatus } from './task'

export type TaskProjectionKind = 'upcoming' | 'overdue'

export interface TaskProjectionItem {
  id: string
  source: 'task'
  sourceId: string
  /** YYYY-MM-DD derived from dueAt */
  date: string
  /** Original ISO datetime dueAt */
  dueAt: string
  title: string
  status: TaskStatus
  priority: TaskPriority | null
  isFavorite: boolean
}

export interface TaskProjectionsResult {
  upcoming: TaskProjectionItem[]
  overdue: TaskProjectionItem[]
}

export interface TaskProjectionsQuery {
  upcomingWindowDays?: number
  limitPerGroup?: number
}
