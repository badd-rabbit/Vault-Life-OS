import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  taskCreateRequestSchema,
  taskCreateResponseSchema,
  taskDeleteRequestSchema,
  taskDeleteResponseSchema,
  taskGetRequestSchema,
  taskGetResponseSchema,
  taskListRequestSchema,
  taskListResponseSchema,
  taskProjectionsRequestSchema,
  taskProjectionsResponseSchema,
  taskUpdateRequestSchema,
  taskUpdateResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { TaskService } from '../../services/task/task-service'
import type { TaskRecord } from '@shared/domain/task'

function toTaskDto(task: TaskRecord) {
  return {
    id: task.id,
    status: task.status,
    priority: task.priority,
    dueAt: task.dueAt,
    completedAt: task.completedAt,
    isFavorite: task.isFavorite,
    payloadVersion: task.payloadVersion,
    payload: task.payload,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    deletedAt: task.deletedAt
  }
}

export function registerTaskHandlers(ipcMain: IpcMain, task: TaskService): void {
  handleValidated(ipcMain, IPC_CHANNELS.task.list, taskListRequestSchema, taskListResponseSchema, async (req) => {
    const items = await task.list(req ?? {})
    return items.map(toTaskDto)
  })

  handleValidated(ipcMain, IPC_CHANNELS.task.get, taskGetRequestSchema, taskGetResponseSchema, async (req) => {
    const item = await task.get(req.id)
    return item ? toTaskDto(item) : null
  })

  handleValidated(ipcMain, IPC_CHANNELS.task.create, taskCreateRequestSchema, taskCreateResponseSchema, async (req) => {
    const created = await task.create({ ...req, status: req.status ?? 'todo' })
    return toTaskDto(created)
  })

  handleValidated(ipcMain, IPC_CHANNELS.task.update, taskUpdateRequestSchema, taskUpdateResponseSchema, async (req) => {
    const { id, ...input } = req
    const updated = await task.update(id, input)
    return toTaskDto(updated)
  })

  handleValidated(ipcMain, IPC_CHANNELS.task.delete, taskDeleteRequestSchema, taskDeleteResponseSchema, async (req) => {
    await task.delete(req.id)
    return { ok: true }
  })

  handleValidated(ipcMain, IPC_CHANNELS.task.projections, taskProjectionsRequestSchema, taskProjectionsResponseSchema, async (req) => {
    return task.projections(req ?? {})
  })
}