export type IncomeCurrencyBucket = string // ISO 4217 uppercase code or 'NO_CURRENCY'

export interface IncomeTotalsBucket {
  currency: IncomeCurrencyBucket
  thisMonthTotal: string // net (income - expense), decimal string, 2dp
  allTimeTotal: string // net (income - expense), decimal string, 2dp
  thisMonthIncome: string
  thisMonthExpense: string
  allTimeIncome: string
  allTimeExpense: string
  recordCountThisMonth: number
  recordCountAllTime: number
}

export interface IncomeMonthlyActivityPoint {
  month: string // YYYY-MM
  currency: IncomeCurrencyBucket
  total: string // net, decimal string, 2dp
  incomeTotal: string
  expenseTotal: string
  recordCount: number
}

export interface IncomeAggregationsResult {
  asOfDate: string // YYYY-MM-DD (local)
  thisMonth: string // YYYY-MM (local)
  totalsByCurrency: IncomeTotalsBucket[]
  /** Last 12 calendar months ending current month, per currency bucket; includes zero-total months for continuity. */
  monthlyActivity: IncomeMonthlyActivityPoint[]
}
