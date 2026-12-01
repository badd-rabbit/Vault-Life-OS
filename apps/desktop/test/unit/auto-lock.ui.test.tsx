import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AUTO_LOCK_MINUTES } from '@shared/domain/settings-registry'
import { AutoLockControls } from '../../src/renderer/src/components/settings/AutoLockControls'

describe('Auto-lock settings UI (P7-T5)', () => {
  it('renders bounded timeout options and no Never/0 option', () => {
    const html = renderToStaticMarkup(<AutoLockControls />)
    expect(html).toContain('Auto-lock timeout')
    expect(html).toContain('1 minute')
    expect(html).toContain('5 minutes')
    expect(html).toContain('15 minutes')
    expect(html).toContain('30 minutes')
    expect(html).toContain('60 minutes')
    expect(html.toLowerCase()).not.toContain('never')
    expect(AUTO_LOCK_MINUTES).toEqual([1, 5, 15, 30, 60])
  })
})