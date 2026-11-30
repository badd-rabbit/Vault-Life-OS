import { describe, expect, it } from 'vitest'
import {
  addDays,
  endOfWeek,
  getMonthGridDays,
  getViewRange,
  getWeekDays,
  navigateAnchor,
  parseLocalDate,
  startOfWeek,
  toDateInputLocal
} from '../../src/renderer/src/features/calendar/calendar-date-utils'

describe('calendar-date-utils (P5-T5)', () => {
  it('uses Monday as week start by default', () => {
    const d = parseLocalDate('2026-11-29') // Sunday
    expect(toDateInputLocal(startOfWeek(d, true))).toBe('2026-11-23')
    expect(toDateInputLocal(endOfWeek(d, true))).toBe('2026-11-29')
  })

  it('builds 7 week days and 42 month grid days', () => {
    const anchor = parseLocalDate('2026-11-15')
    const week = getWeekDays(anchor, true)
    expect(week).toHaveLength(7)
    expect(toDateInputLocal(week[0])).toBe('2026-11-09')
    expect(toDateInputLocal(week[6])).toBe('2026-11-15')

    const grid = getMonthGridDays(anchor, true)
    expect(grid).toHaveLength(42)
    expect(toDateInputLocal(grid[0])).toBe('2026-10-26')
    expect(toDateInputLocal(grid[41])).toBe('2026-12-06')
  })

  it('computes view ranges and navigation', () => {
    const anchor = parseLocalDate('2026-11-15')
    expect(getViewRange('week', anchor)).toEqual({ from: '2026-11-09', to: '2026-11-15' })
    expect(getViewRange('month', anchor)).toEqual({ from: '2026-10-26', to: '2026-12-06' })
    expect(getViewRange('year', anchor)).toEqual({ from: '2026-01-01', to: '2026-12-31' })

    expect(toDateInputLocal(navigateAnchor('month', anchor, 1))).toBe('2026-12-01')
    expect(toDateInputLocal(navigateAnchor('year', anchor, -1))).toBe('2025-11-15')
    expect(toDateInputLocal(addDays(anchor, 1))).toBe('2026-11-16')
  })
})