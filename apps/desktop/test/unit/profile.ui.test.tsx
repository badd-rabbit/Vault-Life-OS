import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/renderer/src/lib/ipc-client', () => ({
  ipcClient: {
    profile: {
      get: vi.fn(async () => null),
      getAvatar: vi.fn(async () => ({ ok: false, reason: 'not_found' })),
      updateDisplayName: vi.fn(async () => ({ id: 'default', displayName: null, avatar: null, createdAt: '', updatedAt: '' })),
      setAvatar: vi.fn(async () => ({ ok: false, cancelled: true })),
      clearAvatar: vi.fn(async () => ({ id: 'default', displayName: null, avatar: null, createdAt: '', updatedAt: '' }))
    }
  }
}))

import { AccountProfileControls } from '../../src/renderer/src/components/settings/AccountProfileControls'

describe('AccountProfileControls (P8-T5 / T2-10)', () => {
  it('renders account profile controls with safe defaults', () => {
    const html = renderToStaticMarkup(<AccountProfileControls />)
    expect(html).toContain('Display name')
    expect(html).toContain('Upload picture')
    expect(html).toContain('Remove picture')
    expect(html).toContain('Save name')
    expect(html).not.toContain('dangerouslySetInnerHTML')
  })
})
