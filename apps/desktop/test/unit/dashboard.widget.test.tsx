import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { VaultItemSummaryDto } from '@shared/ipc/contracts'
import { DashboardWidget } from '../../src/renderer/src/features/dashboard/DashboardWidget'
import { DashboardScreen } from '../../src/renderer/src/features/dashboard/DashboardScreen'
import {
  getPrimaryCopyActionLabel,
  getPrimaryCopyField,
  getRecentCredentialSummaries
} from '../../src/renderer/src/features/dashboard/dashboard-utils'

describe('Dashboard widgets (P6-T1)', () => {
  it('renders loading, empty, error, and ready states', () => {
    const loading = renderToStaticMarkup(<DashboardWidget title="Totals" state="loading" loadingLabel="Loading totals" />)
    expect(loading).toContain('Loading totals')
    expect(loading).toContain('role="status"')

    const empty = renderToStaticMarkup(<DashboardWidget title="Totals" state="empty" emptyMessage="Nothing yet" />)
    expect(empty).toContain('Nothing yet')

    const error = renderToStaticMarkup(
      <DashboardWidget title="Totals" state="error" errorMessage="Boom" onRetry={() => undefined} />
    )
    expect(error).toContain('Boom')
    expect(error).toContain('Retry')
    expect(error).toContain('role="alert"')

    const ready = renderToStaticMarkup(
      <DashboardWidget title="Totals" state="ready">
        <div>Ready content</div>
      </DashboardWidget>
    )
    expect(ready).toContain('Ready content')
  })

  it('renders all 7 dashboard widget areas with safe recent credentials messaging', () => {
    const html = renderToStaticMarkup(<MemoryRouter><DashboardScreen /></MemoryRouter>)
    expect(html).toContain('Dashboard')
    expect(html).toContain('Totals')
    expect(html).toContain('Overdue tasks')
    expect(html).toContain('Income activity')
    expect(html).toContain('Recent credentials')
    expect(html).toContain('Upcoming tasks')
    expect(html).toContain('World clocks')
    expect(html).toContain('Vault protection status')
    expect(html).toContain('Secrets are never shown in dashboard previews.')
    expect((html.match(/data-scroll-reveal="/g) ?? []).length).toBe(8)
    expect(html).toContain('h-full [&amp;&gt;section]:h-full')
  })

  it('selects recent credential summaries safely (excludes secure_note, limits count)', () => {
    const items = [
      { id: '1', type: 'password_login', title: 'A', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', maskedPreview: '••••' },
      { id: '2', type: 'secure_note', title: 'Note', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' },
      { id: '3', type: 'payment_card', title: 'Card', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-03T00:00:00Z', maskedPreview: '•••• 1234' },
      { id: '4', type: 'identity', title: 'ID', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-04T00:00:00Z' },
      { id: '5', type: 'password_login', title: 'B', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-05T00:00:00Z' },
      { id: '6', type: 'password_login', title: 'C', tags: [], folderId: null, isFavorite: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-06T00:00:00Z' }
    ] as VaultItemSummaryDto[]
    const res = getRecentCredentialSummaries(items, 3)
    expect(res.map((i) => i.id)).toEqual(['1', '3', '4'])
    expect(res.some((i) => i.type === 'secure_note')).toBe(false)
  })
})

describe('Dashboard quick actions (P6-T6)', () => {
  it('maps primary safe copy field by credential type (Option A)', () => {
    expect(getPrimaryCopyField('password_login')).toBe('password')
    expect(getPrimaryCopyField('payment_card')).toBe('cardNumber')
    expect(getPrimaryCopyField('identity')).toBe('idNumber')
    expect(getPrimaryCopyField('secure_note')).toBeNull()
  })

  it('maps non-sensitive copy action labels by type', () => {
    expect(getPrimaryCopyActionLabel('password_login')).toBe('Copy password')
    expect(getPrimaryCopyActionLabel('payment_card')).toBe('Copy card number')
    expect(getPrimaryCopyActionLabel('identity')).toBe('Copy ID number')
    expect(getPrimaryCopyActionLabel('secure_note')).toBe('Copy')
  })

  it('does not render re-auth dialog or secret-preview controls by default', () => {
    const html = renderToStaticMarkup(<MemoryRouter><DashboardScreen /></MemoryRouter>)
    expect(html).not.toContain('Re-authentication required')
    expect(html).not.toContain('Master password')
    expect(html).not.toContain('Reveal')
    expect(html).not.toContain('vault.revealField')
  })
})
