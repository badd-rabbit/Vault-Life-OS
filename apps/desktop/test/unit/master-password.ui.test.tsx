import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MasterPasswordControls } from '../../src/renderer/src/components/settings/MasterPasswordControls'

describe('Master password change UI (P7-T7)', () => {
  it('renders change form with backup recommendation', () => {
    const html = renderToStaticMarkup(<MasterPasswordControls />)
    expect(html).toContain('Master password')
    expect(html).toContain('Current master password')
    expect(html).toContain('New master password')
    expect(html).toContain('Confirm new master password')
    expect(html).toContain('Change master password')
    expect(html.toLowerCase()).toContain('backup')
  })
})
