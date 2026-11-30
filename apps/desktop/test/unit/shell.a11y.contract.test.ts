import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function read(rel: string): string {
  return readFileSync(resolve(__dirname, '../../', rel), 'utf8')
}

describe('P1-T7 shell accessibility baseline contracts', () => {
  it('has skip link and main content target in shell and auth gate', () => {
    const appShell = read('src/renderer/src/app/AppShell.tsx')
    const app = read('src/renderer/src/App.tsx')
    expect(appShell).toContain('href="#main-content"')
    expect(appShell).toContain('Skip to main content')
    expect(appShell).toContain('id="main-content"')
    expect(app).toContain('href="#main-content"')
    expect(app).toContain('id="main-content"')
  })

  it('respects reduced motion and provides visible focus baseline', () => {
    const css = read('src/renderer/src/styles/globals.css')
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toContain('transition-duration: 0.01ms !important;')
    expect(css).toContain('*:focus-visible')
    expect(css).toContain('--focus-ring')
  })

  it('keeps key shell labels/landmarks', () => {
    const sidebar = read('src/renderer/src/components/layout/Sidebar.tsx')
    const appShell = read('src/renderer/src/app/AppShell.tsx')
    expect(sidebar).toContain('aria-label="Primary navigation"')
    expect(sidebar).toContain('aria-label="Main"')
    expect(sidebar).toContain('aria-expanded={!collapsed}')
    expect(sidebar).toContain('aria-controls="app-sidebar"')
    expect(appShell).toContain('<main')
  })
})
