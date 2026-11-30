import type { TaskPayload, TaskPriority, TaskRecord, TaskStatus } from '@shared/domain/task'

export interface CreateTaskInput {
  status: TaskStatus
  priority?: TaskPriority | null
  dueAt?: string | null
  completedAt?: string | null
  isFavorite?: boolean
  payload: TaskPayload
}

export interface UpdateTaskInput {
  status?: TaskStatus
  priority?: TaskPriority | null
  dueAt?: string | null
  completedAt?: string | null
  isFavorite?: boolean
  payload?: TaskPayload
}

export interface TaskListQuery {
  status?: TaskStatus
  priority?: TaskPriority
  dueFrom?: string
  dueTo?: string
  favoriteOnly?: boolean
  includeDeleted?: boolean
}

export interface TaskRepository {
  create(input: CreateTaskInput): Promise<TaskRecord>
  update(id: string, input: UpdateTaskInput): Promise<TaskRecord>
  getById(id: string): Promise<TaskRecord | null>
  list(query?: TaskListQuery): Promise<TaskRecord[]>
  softDelete(id: string): Promise<void>
}
