import type { IncomePayload, IncomeRecord } from '@shared/domain/income'

export interface CreateIncomeInput {
  recordDate: string
  isFavorite?: boolean
  payload: IncomePayload
}

export interface UpdateIncomeInput {
  recordDate?: string
  isFavorite?: boolean
  payload?: IncomePayload
}

export interface IncomeListQuery {
  recordDateFrom?: string
  recordDateTo?: string
  favoriteOnly?: boolean
  includeDeleted?: boolean
}

export interface IncomeRepository {
  create(input: CreateIncomeInput): Promise<IncomeRecord>
  update(id: string, input: UpdateIncomeInput): Promise<IncomeRecord>
  getById(id: string): Promise<IncomeRecord | null>
  list(query?: IncomeListQuery): Promise<IncomeRecord[]>
  softDelete(id: string): Promise<void>
}
