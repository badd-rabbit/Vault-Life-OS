export type IncomeCurrencyBucket = string // ISO 4217 uppercase code or 'NO_CURRENCY'

export interface IncomeTotalsBucket {
  currency: IncomeCurrencyBucket
  thisMonthTotal: string // decimal string, 2dp
  allTimeTotal: string // decimal string, 2dp
  recordCountThisMonth: number
  recordCountAllTime: number
}

export interface IncomeMonthlyActivityPoint {
  month: string // YYYY-MM
  currency: IncomeCurrencyBucket
  total: string // decimal string, 2dp
  recordCount: number
}

export interface IncomeAggregationsResult {
  asOfDate: string // YYYY-MM-DD (local)
  thisMonth: string // YYYY-MM (local)
  totalsByCurrency: IncomeTotalsBucket[]
  /** Last 12 calendar months ending current month, per currency bucket; includes zero-total months for continuity. */
  monthlyActivity: IncomeMonthlyActivityPoint[]
}
