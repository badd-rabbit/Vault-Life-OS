import { z } from 'zod'

const RECORD_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const AMOUNT_RE = /^\d+(\.\d{1,2})?$/
const CURRENCY_RE = /^[A-Z]{3}$/

export const incomeTypeSchema = z.enum(['income', 'expense'])

export const incomePayloadSchema = z
  .object({
    amount: z.string().regex(AMOUNT_RE, 'Amount must be a decimal string with up to 2 decimal places'),
    currency: z.string().regex(CURRENCY_RE, 'Currency must be a 3-letter uppercase code').optional(),
    source: z.string().trim().min(1).max(120),
    category: z.string().trim().max(80).optional(),
    notes: z.string().max(2000).optional(),
    type: incomeTypeSchema.optional().default('income')
  })
  .strict()

export const incomeRecordDateSchema = z.string().regex(RECORD_DATE_RE, 'recordDate must be YYYY-MM-DD')

export type IncomePayloadInput = z.infer<typeof incomePayloadSchema>

export function validateIncomePayload(payload: unknown): IncomePayloadInput {
  return incomePayloadSchema.parse(payload)
}

export function validateIncomeRecordDate(value: string): string {
  return incomeRecordDateSchema.parse(value)
}
