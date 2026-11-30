import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { IncomeService } from '../../src/main/services/income/income-service'
import type { ActivityService } from '../../src/main/services/activity/activity-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-income-svc-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = { append: vi.fn(async () => {}), bind: vi.fn(), unbind: vi.fn() }
  const service = new IncomeService(crypto, activity as unknown as ActivityService)
  service.bind(db, vek)
  return { db, service, activity }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('IncomeService (P6-T2)', () => {
  it('creates, updates, lists, and soft-deletes income records with D-025 metadata-only audit', async () => {
    const { service, activity } = setup()

    const created = await service.create({
      recordDate: '2026-11-01',
      isFavorite: false,
      payload: { amount: '1200.50', currency: 'USD', source: 'Acme Corp', category: 'Salary', notes: 'Monthly' }
    })

    expect(created.recordDate).toBe('2026-11-01')
    expect(created.payload.amount).toBe('1200.50')
    expect(created.payload.source).toBe('Acme Corp')

    const updated = await service.update(created.id, {
      recordDate: '2026-11-02',
      payload: { amount: '1300.00', currency: 'USD', source: 'Acme Corp', category: 'Bonus' }
    })
    expect(updated.recordDate).toBe('2026-11-02')
    expect(updated.payload.category).toBe('Bonus')
    expect(updated.payload.notes).toBeUndefined()

    expect(await service.list()).toHaveLength(1)
    await service.delete(created.id)
    expect(await service.list()).toHaveLength(0)
    expect(await service.list({ includeDeleted: true })).toHaveLength(1)

    const calls = activity.append.mock.calls as Array<[Record<string, unknown>]>
    const serialized = JSON.stringify(calls)
    expect(serialized).not.toContain('1200.50')
    expect(serialized).not.toContain('1300.00')
    expect(serialized).not.toContain('Acme Corp')
    expect(serialized).not.toContain('Monthly')
    expect(serialized).not.toContain('Bonus')

    const createAudit = calls.find((c) => c[0]?.eventType === 'create')
    expect(createAudit?.[0]?.metadata).toMatchObject({ entity: 'income', recordDate: '2026-11-01' })
  })

  it('rejects invalid records and enforces locked state', async () => {
    const { service } = setup()
    await expect(
      service.create({ recordDate: 'bad-date', payload: { amount: '10.00', source: 'X' } })
    ).rejects.toThrow()

    service.unbind()
    await expect(service.list()).rejects.toThrow(/locked/i)
  })
})

describe('IncomeService.getAggregations (P6-T4)', () => {
  it('returns empty/zero buckets for no records', async () => {
    const { service } = setup()
    const res = await service.getAggregations(new Date(2026, 10, 30)) // 2026-11-30 local
    expect(res.asOfDate).toBe('2026-11-30')
    expect(res.thisMonth).toBe('2026-11')
    expect(res.totalsByCurrency).toEqual([])
    expect(res.monthlyActivity).toEqual([])
  })

  it('computes per-currency this-month and all-time totals with cents-safe math', async () => {
    const { service } = setup()
    await service.create({ recordDate: '2026-11-01', payload: { amount: '10.10', currency: 'USD', source: 'A' } })
    await service.create({ recordDate: '2026-11-15', payload: { amount: '20.20', currency: 'USD', source: 'B' } })
    await service.create({ recordDate: '2026-10-20', payload: { amount: '5.00', currency: 'USD', source: 'C' } })
    await service.create({ recordDate: '2026-11-05', payload: { amount: '1000.00', currency: 'NPR', source: 'D' } })
    await service.create({ recordDate: '2026-09-01', payload: { amount: '7.00', source: 'E' } }) // NO_CURRENCY

    const res = await service.getAggregations(new Date(2026, 10, 30))
    expect(res.thisMonth).toBe('2026-11')

    const usd = res.totalsByCurrency.find((b) => b.currency === 'USD')
    expect(usd).toMatchObject({
      currency: 'USD',
      thisMonthTotal: '30.30',
      allTimeTotal: '35.30',
      recordCountThisMonth: 2,
      recordCountAllTime: 3
    })

    const npr = res.totalsByCurrency.find((b) => b.currency === 'NPR')
    expect(npr).toMatchObject({
      currency: 'NPR',
      thisMonthTotal: '1000.00',
      allTimeTotal: '1000.00',
      recordCountThisMonth: 1,
      recordCountAllTime: 1
    })

    const none = res.totalsByCurrency.find((b) => b.currency === 'NO_CURRENCY')
    expect(none).toMatchObject({
      currency: 'NO_CURRENCY',
      thisMonthTotal: '0.00',
      allTimeTotal: '7.00',
      recordCountThisMonth: 0,
      recordCountAllTime: 1
    })

    // last 12 months should include 12 points per currency bucket
    const usdMonths = res.monthlyActivity.filter((p) => p.currency === 'USD')
    expect(usdMonths).toHaveLength(12)
    expect(usdMonths[0]?.month).toBe('2025-12')
    expect(usdMonths[11]?.month).toBe('2026-11')
    expect(usdMonths.find((p) => p.month === '2026-11')?.total).toBe('30.30')
    expect(usdMonths.find((p) => p.month === '2026-10')?.total).toBe('5.00')
    expect(usdMonths.find((p) => p.month === '2025-12')?.total).toBe('0.00')
  })

  it('does not log sensitive financial values in aggregation path', async () => {
    const { service, activity } = setup()
    await service.create({ recordDate: '2026-11-10', payload: { amount: '9999.99', currency: 'USD', source: 'SecretClient', category: 'Bonus', notes: 'Confidential' } })
    activity.append.mockClear()

    const res = await service.getAggregations(new Date(2026, 10, 30))
    expect(res.totalsByCurrency[0]?.allTimeTotal).toBe('9999.99')

    // no audit event by default for aggregation read
    expect(activity.append).not.toHaveBeenCalled()
  })
})
