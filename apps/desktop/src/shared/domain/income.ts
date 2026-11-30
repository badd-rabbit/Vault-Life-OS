export interface IncomePayload {
  amount: string
  currency?: string
  source: string
  category?: string
  notes?: string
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
