import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('P1-T4 lock/sensitive renderer state contract', () => {
  const appPath = resolve(__dirname, '../../src/renderer/src/App.tsx')
  const appSource = readFileSync(appPath, 'utf8')

  it('gates unlocked shell behind auth status (unmounts unlocked tree on lock)', () => {
    expect(appSource).toContain('const canUseVault = status?.initialized && status?.unlocked')
    expect(appSource).toContain('if (!canUseVault || postSetupBiometricPending) {')
    expect(appSource).toContain('<HashRouter>')
  })

  it('clears master password input state on lock/locked status', () => {
    expect(appSource).toContain('setPassword(\'\')')
    expect(appSource).toMatch(/if \(status && !status\.unlocked\) \{[\s\S]*setPassword\(''\)/)
  })

  it('routes Activity log screen and Settings placeholder exist', () => {
    expect(appSource).toContain('path="/activity"')
    expect(appSource).toContain('<ActivityLogScreen />')
    expect(appSource).toContain('path="/settings"')
    expect(appSource).toContain('title="Settings"')
  })
})
