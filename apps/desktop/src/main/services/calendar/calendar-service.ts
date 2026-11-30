import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteTaskRepository } from '../../repositories/sqlite/task-repository'
import { SqliteIncomeRepository } from '../../repositories/sqlite/income-repository'
import { CalendarProjectionService } from './calendar-projection-service'
import type { CalendarProjectionItem, CalendarProjectionQuery } from '@shared/domain/calendar'

export class CalendarService {
  private projection: CalendarProjectionService | null = null

  constructor(private readonly crypto: CryptoService) {}

  bind(db: AppDatabase, vek: Buffer): void {
    const tasks = new SqliteTaskRepository(db, this.crypto, vek)
    const income = new SqliteIncomeRepository(db, this.crypto, vek)
    this.projection = new CalendarProjectionService(tasks, income)
  }

  unbind(): void {
    this.projection = null
  }

  async list(query: CalendarProjectionQuery): Promise<CalendarProjectionItem[]> {
    if (!this.projection) throw new Error('Vault is locked')
    return this.projection.list(query)
  }
}
