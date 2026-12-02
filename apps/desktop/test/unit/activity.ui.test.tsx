import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/lib/ipc-client', () => ({
  ipcClient: {
    activity: {
      list: vi.fn(async () => ({ items: [], total: 0, limit: 25, offset: 0 }))
    }
  }
}))

import { ActivityLogScreen } from '../../src/renderer/src/features/activity/ActivityLogScreen'

describe('ActivityLogScreen (P8-T1 / D-025)', () => {
  it('renders metadata-only activity log UI with filters, pagination, and clear action', () => {
    const html = renderToStaticMarkup(<ActivityLogScreen />)
    expect(html).toContain('Activity log')
    expect(html).toContain('Metadata-only audit events. Sensitive values, secrets, and file paths are not shown.')
    expect(html).toContain('Filter by event type')
    expect(html).toContain('Filter by result')
    expect(html).toContain('Previous')
    expect(html).toContain('Next')
    expect(html).toContain('Page 1 of 1')
    expect(html).toContain('Clear activity log')
  })

  it('does not use dangerouslySetInnerHTML', async () => {
    const fs = await import('node:fs')
    const source = fs.readFileSync(
      new URL('../../src/renderer/src/features/activity/ActivityLogScreen.tsx', import.meta.url),
      'utf8'
    )
    expect(source).not.toContain('dangerouslySetInnerHTML')
  })
})
