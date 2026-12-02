import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BackupExportControls } from '../../src/renderer/src/components/settings/BackupExportControls'

describe('Backup export settings UI (P7-T8)', () => {
  it('renders encrypted backup controls in settings', () => {
    const html = renderToStaticMarkup(<BackupExportControls />)
    expect(html).toContain('Encrypted backup')
    expect(html).toContain('Export passphrase')
    expect(html).toContain('Confirm export passphrase')
    expect(html).toContain('Export encrypted backup')
    expect(html.toLowerCase()).toContain('aes-256-gcm')
    expect(html.toLowerCase()).not.toContain('csv')
  })
})
