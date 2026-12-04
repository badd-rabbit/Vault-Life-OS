export type IncomeType = 'income' | 'expense'

export interface IncomePayload {
  amount: string
  currency?: string
  source: string
  category?: string
  notes?: string
  type?: IncomeType
}

export interface IncomeRecord {
  id: string
  recordDate: string
  isFavorite: boolean
  payloadVersion: number
  payload: IncomePayload
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  syncVersion: number
  lastSyncedAt: string | null
}
