import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RecoveryControls } from '../../src/renderer/src/components/settings/RecoveryControls'

describe('Recovery controls UI (P7-T6)', () => {
  it('renders recovery controls with generate action', () => {
    const html = renderToStaticMarkup(<RecoveryControls />)
    expect(html).toContain('Recovery code')
    expect(html).toContain('Generate recovery code')
    expect(html).toContain('shown once')
  })
})
