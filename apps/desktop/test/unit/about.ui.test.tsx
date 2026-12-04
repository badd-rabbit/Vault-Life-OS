import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/lib/ipc-client', () => ({
  ipcClient: {
    app: {
      getVersion: vi.fn(async () => ({ version: '0.1.0' }))
    }
  }
}))

import { AboutControls } from '../../src/renderer/src/components/settings/AboutControls'

describe('AboutControls (P8-T9 / Option B + in-app case study)', () => {
  it('renders version/developer/description and in-app case study link', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AboutControls />
      </MemoryRouter>
    )
    expect(html).toContain('Version')
    expect(html).toContain('Developer')
    expect(html).toContain('Vault Life OS')
    expect(html).toContain('Description')
    expect(html).toContain('Vault Life OS desktop application')
    expect(html).toContain('Case study')
    expect(html).toContain('Read case study in app')
    expect(html).toContain('/settings/case-study')
  })
})
