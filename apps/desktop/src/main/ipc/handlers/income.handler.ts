import type { IpcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  incomeAggregationsRequestSchema,
  incomeAggregationsResponseSchema,
  incomeCreateRequestSchema,
  incomeCreateResponseSchema,
  incomeDeleteRequestSchema,
  incomeDeleteResponseSchema,
  incomeGetRequestSchema,
  incomeGetResponseSchema,
  incomeListRequestSchema,
  incomeListResponseSchema,
  incomeUpdateRequestSchema,
  incomeUpdateResponseSchema
} from '@shared/ipc/contracts'
import { handleValidated } from '../validate'
import type { IncomeService } from '../../services/income/income-service'
import type { IncomeRecord } from '@shared/domain/income'

function toIncomeDto(record: IncomeRecord) {
  return {
    id: record.id,
    recordDate: record.recordDate,
    isFavorite: record.isFavorite,
    payloadVersion: record.payloadVersion,
    payload: record.payload,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    deletedAt: record.deletedAt
  }
}

export function registerIncomeHandlers(ipcMain: IpcMain, income: IncomeService): void {
  handleValidated(ipcMain, IPC_CHANNELS.income.list, incomeListRequestSchema, incomeListResponseSchema, async (req) => {
    const items = await income.list(req ?? {})
    return items.map(toIncomeDto)
  })

  handleValidated(ipcMain, IPC_CHANNELS.income.get, incomeGetRequestSchema, incomeGetResponseSchema, async (req) => {
    const item = await income.get(req.id)
    return item ? toIncomeDto(item) : null
  })

  handleValidated(ipcMain, IPC_CHANNELS.income.create, incomeCreateRequestSchema, incomeCreateResponseSchema, async (req) => {
    const created = await income.create(req)
    return toIncomeDto(created)
  })

  handleValidated(ipcMain, IPC_CHANNELS.income.update, incomeUpdateRequestSchema, incomeUpdateResponseSchema, async (req) => {
    const { id, ...input } = req
    const updated = await income.update(id, input)
    return toIncomeDto(updated)
  })

  handleValidated(ipcMain, IPC_CHANNELS.income.delete, incomeDeleteRequestSchema, incomeDeleteResponseSchema, async (req) => {
    await income.delete(req.id)
    return { ok: true }
  })

  handleValidated(
    ipcMain,
    IPC_CHANNELS.income.aggregations,
    incomeAggregationsRequestSchema,
    incomeAggregationsResponseSchema,
    async () => {
      return income.getAggregations()
    }
  )
}
