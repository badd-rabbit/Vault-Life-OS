import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/lib/ipc-client', () => ({
  ipcClient: {
    settings: {
      get: vi.fn(async () => ({ key: 'security.clipboardClearSeconds', value: 30 })),
      set: vi.fn(async (_k: string, v: unknown) => ({ key: 'security.clipboardClearSeconds', value: v }))
    }
  }
}))

import { ClipboardSafetyControls } from '../../src/renderer/src/components/settings/ClipboardSafetyControls'

describe('ClipboardSafetyControls (P8-T7 / D-025)', () => {
  it('renders clipboard safety options and description', () => {
    const html = renderToStaticMarkup(<ClipboardSafetyControls />)
    expect(html).toContain('Clipboard safety')
    expect(html).toContain('15 seconds')
    expect(html).toContain('30 seconds')
    expect(html).toContain('60 seconds')
    expect(html).toContain('120 seconds')
    expect(html).toContain('best-effort')
  })
})
