import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/lib/ipc-client', () => ({
  ipcClient: {
    app: {
      getVersion: vi.fn(async () => ({ version: '0.1.0' }))
    }
  }
}))

import { AboutControls } from '../../src/renderer/src/components/settings/AboutControls'

describe('AboutControls (P8-T9 / Option B)', () => {
  it('renders version/developer/description and case study pending note', () => {
    const html = renderToStaticMarkup(<AboutControls />)
    expect(html).toContain('Version')
    expect(html).toContain('Developer')
    expect(html).toContain('Vault Life OS')
    expect(html).toContain('Description')
    expect(html).toContain('Vault Life OS desktop application')
    expect(html).toContain('Case study')
    expect(html).toContain('approved https case study URL is confirmed')
  })
})
