export type TaskStatus = 'todo' | 'in_progress' | 'completed'
export type TaskPriority = 'low' | 'medium' | 'high'

export interface TaskPayload {
  title: string
  description?: string
  notes?: string
  subtasks?: string[]
  reminders?: string[]
  tags?: string[]
}

export interface TaskRecord {
  id: string
  status: TaskStatus
  priority: TaskPriority | null
  dueAt: string | null
  completedAt: string | null
  isFavorite: boolean
  payloadVersion: number
  payload: TaskPayload
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  syncVersion: number
  lastSyncedAt: string | null
}
