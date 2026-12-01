import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { PasswordGeneratorScreen } from '../../src/renderer/src/features/generator/PasswordGeneratorScreen'
import { LockerScreen } from '../../src/renderer/src/features/locker/LockerScreen'
import { parseGeneratorPrefillState } from '../../src/renderer/src/features/locker/generator-prefill'

describe('P7-T4 generator -> locker integration', () => {
  it('generator renders "Use in new credential" action (disabled when no password)', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PasswordGeneratorScreen />
      </MemoryRouter>
    )
    expect(html).toContain('Use in new credential')
    // no password generated yet - button should be disabled
    expect(html).toMatch(/<button(?=[^>]*\bdisabled\b)(?=[^>]*>\s*Use in new credential\s*<\/button>)[^>]*>/)
  })

  it('parseGeneratorPrefillState accepts valid password_login prefill and rejects invalid/unsafe shapes', () => {
    expect(parseGeneratorPrefillState({ prefillGeneratedPassword: 'Abc123!@#', prefillCredentialType: 'password_login' })).toEqual({
      password: 'Abc123!@#',
      credentialType: 'password_login'
    })
    expect(parseGeneratorPrefillState({ prefillGeneratedPassword: '  ', prefillCredentialType: 'password_login' })).toBeNull()
    expect(parseGeneratorPrefillState({ prefillGeneratedPassword: 'abc', prefillCredentialType: 'secure_note' })).toBeNull()
    expect(parseGeneratorPrefillState(null)).toBeNull()
    expect(parseGeneratorPrefillState({})).toBeNull()
  })

  it('LockerScreen prefill state is consumable without URL secrets (render smoke with router state)', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: '/locker', state: { prefillGeneratedPassword: 'Prefilled123!', prefillCredentialType: 'password_login' } }]}>
        <LockerScreen biometric={null} onBiometricRefresh={async () => undefined} />
      </MemoryRouter>
    )
    // Create form should still render; password field should be present (masked by default). 
    // SSR render cannot run effects; this is a smoke test that component renders with prefill state present.
    expect(html).toContain('Create Item')
    expect(html).toContain('Password')
    expect(html).not.toContain('Prefilled123!')
  })
})