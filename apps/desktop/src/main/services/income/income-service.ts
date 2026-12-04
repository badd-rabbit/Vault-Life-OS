import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteIncomeRepository } from '../../repositories/sqlite/income-repository'
import type {
  CreateIncomeInput,
  IncomeListQuery,
  IncomeRepository,
  UpdateIncomeInput
} from '../../repositories/interfaces/income-repository'
import type { IncomeRecord } from '@shared/domain/income'
import type { ActivityService } from '../activity/activity-service'
import type {
  IncomeAggregationsResult,
  IncomeMonthlyActivityPoint,
  IncomeTotalsBucket
} from '@shared/domain/income-aggregation'

function toLocalDateString(d: Date): string {
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function toLocalYearMonth(d: Date): string {
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${yyyy}-${mm}`
}

function last12MonthsEnding(ym: string): string[] {
  const [yStr, mStr] = ym.split('-')
  const y = Number(yStr)
  const m = Number(mStr)
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return [ym]
  const months: string[] = []
  for (let offset = -11; offset <= 0; offset += 1) {
    const d = new Date(y, m - 1 + offset, 1)
    months.push(toLocalYearMonth(d))
  }
  return months
}

function normalizeCurrencyBucket(currency: string | undefined): string {
  const normalized = currency?.trim().toUpperCase()
  return normalized ? normalized : 'NO_CURRENCY'
}

function amountToCents(amount: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!m) return null
  const whole = Number(m[1])
  const fracRaw = m[2] ?? ''
  const frac = Number((fracRaw + '00').slice(0, 2))
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return null
  return whole * 100 + frac
}

function centsToAmountString(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(cents))
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  return `${sign}${whole}.${frac}`
}

export class IncomeService {
  private repo: IncomeRepository | null = null

  constructor(
    private readonly crypto: CryptoService,
    private readonly activity?: ActivityService
  ) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.repo = new SqliteIncomeRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.repo = null
  }

  private getRepo(): IncomeRepository {
    if (!this.repo) throw new Error('Vault is locked')
    return this.repo
  }

  async list(query: IncomeListQuery = {}): Promise<IncomeRecord[]> {
    return this.getRepo().list(query)
  }

  async get(id: string): Promise<IncomeRecord | null> {
    return this.getRepo().getById(id)
  }

  async create(input: CreateIncomeInput): Promise<IncomeRecord> {
    try {
      const created = await this.getRepo().create(input)
      void this.activity?.append({
        eventType: 'create',
        itemId: created.id,
        itemType: 'income',
        result: 'success',
        metadata: {
          entity: 'income',
          recordDate: created.recordDate,
          isFavorite: created.isFavorite,
          hasCurrency: !!created.payload.currency,
          hasCategory: !!created.payload.category,
          hasNotes: !!created.payload.notes
        }
      })
      return created
    } catch (err) {
      void this.activity?.append({
        eventType: 'create',
        itemType: 'income',
        result: 'failure',
        metadata: { entity: 'income', recordDate: input.recordDate }
      })
      throw err
    }
  }

  async update(id: string, input: UpdateIncomeInput): Promise<IncomeRecord> {
    const existing = await this.getRepo().getById(id)
    if (!existing) throw new Error('Income record not found')
    try {
      const updated = await this.getRepo().update(id, input)
      void this.activity?.append({
        eventType: 'update',
        itemId: id,
        itemType: 'income',
        result: 'success',
        metadata: {
          entity: 'income',
          recordDate: updated.recordDate,
          isFavorite: updated.isFavorite,
          hasCurrency: !!updated.payload.currency,
          hasCategory: !!updated.payload.category,
          hasNotes: !!updated.payload.notes
        }
      })
      return updated
    } catch (err) {
      void this.activity?.append({
        eventType: 'update',
        itemId: id,
        itemType: 'income',
        result: 'failure',
        metadata: { entity: 'income' }
      })
      throw err
    }
  }

  async delete(id: string): Promise<void> {
    try {
      const existing = await this.getRepo().getById(id)
      await this.getRepo().softDelete(id)
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: 'income',
        result: 'success',
        metadata: { entity: 'income', ...(existing?.recordDate ? { recordDate: existing.recordDate } : {}) }
      })
    } catch (err) {
      void this.activity?.append({
        eventType: 'delete',
        itemId: id,
        itemType: 'income',
        result: 'failure',
        metadata: { entity: 'income' }
      })
      throw err
    }
  }

  async getAggregations(now = new Date()): Promise<IncomeAggregationsResult> {
    const records = await this.getRepo().list({ includeDeleted: false })
    const asOfDate = toLocalDateString(now)
    const thisMonth = toLocalYearMonth(now)
    const months = last12MonthsEnding(thisMonth)

    const buckets = new Map<
      string,
      {
        thisMonthIncomeCents: number
        thisMonthExpenseCents: number
        allTimeIncomeCents: number
        allTimeExpenseCents: number
        recordCountThisMonth: number
        recordCountAllTime: number
        monthlyIncomeCents: Map<string, number>
        monthlyExpenseCents: Map<string, number>
        monthlyCount: Map<string, number>
      }
    >()

    function getBucket(currency: string) {
      let b = buckets.get(currency)
      if (!b) {
        b = {
          thisMonthIncomeCents: 0,
          thisMonthExpenseCents: 0,
          allTimeIncomeCents: 0,
          allTimeExpenseCents: 0,
          recordCountThisMonth: 0,
          recordCountAllTime: 0,
          monthlyIncomeCents: new Map(months.map((m) => [m, 0])),
          monthlyExpenseCents: new Map(months.map((m) => [m, 0])),
          monthlyCount: new Map(months.map((m) => [m, 0]))
        }
        buckets.set(currency, b)
      }
      return b
    }

    for (const record of records) {
      const cents = amountToCents(record.payload.amount)
      if (cents === null) continue
      const currency = normalizeCurrencyBucket(record.payload.currency)
      const bucket = getBucket(currency)
      const isExpense = record.payload.type === 'expense'
      const recordMonth = record.recordDate.slice(0, 7)

      if (isExpense) bucket.allTimeExpenseCents += cents
      else bucket.allTimeIncomeCents += cents
      bucket.recordCountAllTime += 1

      if (recordMonth === thisMonth) {
        if (isExpense) bucket.thisMonthExpenseCents += cents
        else bucket.thisMonthIncomeCents += cents
        bucket.recordCountThisMonth += 1
      }
      if (bucket.monthlyCount.has(recordMonth)) {
        if (isExpense) {
          bucket.monthlyExpenseCents.set(recordMonth, (bucket.monthlyExpenseCents.get(recordMonth) ?? 0) + cents)
        } else {
          bucket.monthlyIncomeCents.set(recordMonth, (bucket.monthlyIncomeCents.get(recordMonth) ?? 0) + cents)
        }
        bucket.monthlyCount.set(recordMonth, (bucket.monthlyCount.get(recordMonth) ?? 0) + 1)
      }
    }

    const totalsByCurrency: IncomeTotalsBucket[] = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, b]) => {
        const thisMonthNet = b.thisMonthIncomeCents - b.thisMonthExpenseCents
        const allTimeNet = b.allTimeIncomeCents - b.allTimeExpenseCents
        return {
          currency,
          thisMonthTotal: centsToAmountString(thisMonthNet),
          allTimeTotal: centsToAmountString(allTimeNet),
          thisMonthIncome: centsToAmountString(b.thisMonthIncomeCents),
          thisMonthExpense: centsToAmountString(b.thisMonthExpenseCents),
          allTimeIncome: centsToAmountString(b.allTimeIncomeCents),
          allTimeExpense: centsToAmountString(b.allTimeExpenseCents),
          recordCountThisMonth: b.recordCountThisMonth,
          recordCountAllTime: b.recordCountAllTime
        }
      })

    const monthlyActivity: IncomeMonthlyActivityPoint[] = []
    for (const [currency, b] of Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b))) {
      for (const month of months) {
        const incomeCents = b.monthlyIncomeCents.get(month) ?? 0
        const expenseCents = b.monthlyExpenseCents.get(month) ?? 0
        monthlyActivity.push({
          month,
          currency,
          total: centsToAmountString(incomeCents - expenseCents),
          incomeTotal: centsToAmountString(incomeCents),
          expenseTotal: centsToAmountString(expenseCents),
          recordCount: b.monthlyCount.get(month) ?? 0
        })
      }
    }

    return {
      asOfDate,
      thisMonth,
      totalsByCurrency,
      monthlyActivity
    }
  }
}
