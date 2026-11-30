export type CalendarViewMode = 'month' | 'week' | 'year' | 'agenda'

export interface CalendarDateRange {
  from: string
  to: string
}

export function toDateInputLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLocalDate(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number(n))
  return new Date(y, (m || 1) - 1, d || 1)
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
}

export function startOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1)
}

export function endOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 11, 31)
}

export function addDays(d: Date, days: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  next.setDate(next.getDate() + days)
  return next
}

export function addMonths(d: Date, months: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + months, 1)
}

export function addYears(d: Date, years: number): Date {
  return new Date(d.getFullYear() + years, d.getMonth(), d.getDate())
}

// Monday = 0 ... Sunday = 6
export function startOfWeek(d: Date, weekStartsOnMonday = true): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = date.getDay() // 0 Sun..6 Sat
  if (!weekStartsOnMonday) {
    return addDays(date, -day)
  }
  const diff = day === 0 ? -6 : 1 - day
  return addDays(date, diff)
}

export function endOfWeek(d: Date, weekStartsOnMonday = true): Date {
  return addDays(startOfWeek(d, weekStartsOnMonday), 6)
}

export function getMonthGridDays(anchor: Date, weekStartsOnMonday = true): Date[] {
  const start = startOfWeek(startOfMonth(anchor), weekStartsOnMonday)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

export function getWeekDays(anchor: Date, weekStartsOnMonday = true): Date[] {
  const start = startOfWeek(anchor, weekStartsOnMonday)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function getYearMonths(anchor: Date): Date[] {
  return Array.from({ length: 12 }, (_, i) => new Date(anchor.getFullYear(), i, 1))
}

export function isSameLocalDate(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function getViewRange(view: CalendarViewMode, anchor: Date): CalendarDateRange {
  if (view === 'week') {
    const from = startOfWeek(anchor, true)
    const to = endOfWeek(anchor, true)
    return { from: toDateInputLocal(from), to: toDateInputLocal(to) }
  }
  if (view === 'month') {
    const grid = getMonthGridDays(anchor, true)
    return { from: toDateInputLocal(grid[0]), to: toDateInputLocal(grid[41]) }
  }
  if (view === 'year') {
    return { from: toDateInputLocal(startOfYear(anchor)), to: toDateInputLocal(endOfYear(anchor)) }
  }
  // agenda uses external range; fallback current month
  const from = startOfMonth(anchor)
  const to = endOfMonth(anchor)
  return { from: toDateInputLocal(from), to: toDateInputLocal(to) }
}

export function getPeriodLabel(view: CalendarViewMode, anchor: Date): string {
  if (view === 'year') return String(anchor.getFullYear())
  if (view === 'month') return anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  if (view === 'week') {
    const from = startOfWeek(anchor, true)
    const to = endOfWeek(anchor, true)
    const fromLabel = from.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const toLabel = to.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    return `${fromLabel} – ${toLabel}`
  }
  return 'Agenda'
}

export function navigateAnchor(view: CalendarViewMode, anchor: Date, direction: -1 | 1): Date {
  if (view === 'week') return addDays(anchor, direction * 7)
  if (view === 'month') return addMonths(anchor, direction)
  if (view === 'year') return addYears(anchor, direction)
  return addMonths(anchor, direction)
}