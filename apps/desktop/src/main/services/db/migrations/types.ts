import type { AppDatabase } from '../database'

export interface Migration {
  id: string
  name: string
  up: (db: AppDatabase) => void
}
