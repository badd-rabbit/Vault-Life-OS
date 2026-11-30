import { useMemo } from 'react'
import type { IncomeMonthlyActivityPoint } from '@shared/domain/income-aggregation'

interface IncomeActivityChartProps {
  points: IncomeMonthlyActivityPoint[]
  currency: string
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map((v) => Number(v))
  if (!y || !m) return ym
  const d = new Date(y, m - 1, 1)
  return d.toLocaleDateString(undefined, { month: 'short' })
}

function amountToNumber(value: string): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function formatCompactAmount(value: number, currency: string): string {
  const label = currency === 'NO_CURRENCY' ? '' : ` ${currency}`
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M${label}`
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k${label}`
  return `${value.toFixed(0)}${label}`
}

export function IncomeActivityChart({ points, currency }: IncomeActivityChartProps): JSX.Element {
  const normalized = useMemo(() => {
    const sorted = [...points].sort((a, b) => a.month.localeCompare(b.month))
    const values = sorted.map((p) => amountToNumber(p.total))
    const max = Math.max(0, ...values)
    return { sorted, values, max }
  }, [points])

  if (normalized.sorted.length === 0) {
    return <p className="text-sm text-text-secondary">No income activity data.</p>
  }

  const width = 640
  const height = 220
  const padding = { top: 16, right: 12, bottom: 34, left: 12 }
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const barGap = 6
  const barW = Math.max(8, (innerW - barGap * (normalized.sorted.length - 1)) / normalized.sorted.length)
  const max = normalized.max <= 0 ? 1 : normalized.max
  const currencyLabel = currency === 'NO_CURRENCY' ? 'No currency' : currency
  const total = normalized.values.reduce((a, b) => a + b, 0)
  const summary = `Income activity for ${currencyLabel}, last ${normalized.sorted.length} months. Total ${formatCompactAmount(total, currency)}.`

  return (
    <div className="space-y-2">
      <p className="sr-only">{summary}</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={summary}
      >
        <title>{summary}</title>
        {normalized.sorted.map((p, i) => {
          const v = normalized.values[i] ?? 0
          const h = (v / max) * innerH
          const x = padding.left + i * (barW + barGap)
          const y = padding.top + innerH - h
          const label = formatMonthLabel(p.month)
          return (
            <g key={`${p.currency}-${p.month}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(h, v > 0 ? 1 : 0)}
                rx={3}
                style={{ fill: 'var(--accent-primary)' }}
                opacity={0.85}
              >
                <title>{`${p.month}: ${p.total} ${currencyLabel}, ${p.recordCount} record(s)`}</title>
              </rect>
              <text
                x={x + barW / 2}
                y={height - 12}
                textAnchor="middle"
                style={{ fill: 'var(--text-secondary)' }}
                fontSize="10"
              >
                {label}
              </text>
            </g>
          )
        })}
        {normalized.max === 0 && (
          <text x={width / 2} y={padding.top + innerH / 2} textAnchor="middle" style={{ fill: 'var(--text-muted)' }} fontSize="12">
            No income in this period
          </text>
        )}
      </svg>
      <div className="text-xs text-text-secondary" aria-hidden="true">
        Last 12 months · {currencyLabel}
      </div>
    </div>
  )
}
