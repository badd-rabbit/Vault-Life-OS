import { describe, expect, it } from 'vitest'
import { NAV_ITEMS, NAV_SECTIONS } from '../../src/renderer/src/app/nav-config'

describe('shell nav config (P1-T1)', () => {
  it('has Modules, Tools, Rest sections', () => {
    expect(NAV_SECTIONS.map((s) => s.label)).toEqual(['Modules', 'Tools', 'Rest'])
  })

  it('includes required nav items and lock action', () => {
    const labels = NAV_ITEMS.map((i) => i.label)
    expect(labels).toEqual([
      'Dashboard',
      'Locker',
      'Notes',
      'Tasks',
      'Calendar',
      'Income',
      'Folders',
      'Favorite',
      'Generate password',
      'Activity log',
      'Settings',
      'Lock'
    ])
    expect(NAV_ITEMS.find((i) => i.label === 'Lock')?.action).toBe('lock')
  })

  it('maps items to sections', () => {
    expect(NAV_ITEMS.filter((i) => i.section === 'modules')).toHaveLength(6)
    expect(NAV_ITEMS.filter((i) => i.section === 'tools')).toHaveLength(3)
    expect(NAV_ITEMS.filter((i) => i.section === 'rest')).toHaveLength(3)
  })

  it('includes P1-T3 tools nav/routes (no feature implementation)', () => {
    const tools = NAV_ITEMS.filter((i) => i.section === 'tools')
    expect(tools.map((i) => ({ label: i.label, path: i.path }))).toEqual([
      { label: 'Folders', path: '/folders' },
      { label: 'Favorite', path: '/favorites' },
      { label: 'Generate password', path: '/generator' }
    ])
  })

  it('includes P1-T4 rest nav/routes and lock action', () => {
    const rest = NAV_ITEMS.filter((i) => i.section === 'rest')
    expect(rest.map((i) => ({ label: i.label, path: i.path, action: i.action }))).toEqual([
      { label: 'Activity log', path: '/activity', action: undefined },
      { label: 'Settings', path: '/settings', action: undefined },
      { label: 'Lock', path: '#lock', action: 'lock' }
    ])
  })
})
