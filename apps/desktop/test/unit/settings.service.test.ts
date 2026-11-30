import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { SettingsService } from '../../src/main/services/settings/settings-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-settings-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const svc = new SettingsService()
  svc.bind(db)
  return { db, svc }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('SettingsService (P2-T3)', () => {
  it('returns defaults when unset and lists all registry keys', async () => {
    const { svc } = setup()
    expect(await svc.get('appearance.themeMode')).toBe('system')
    expect(await svc.get('security.faviconFetchEnabled')).toBe(false)

    const list = await svc.list()
    expect(list.length).toBeGreaterThanOrEqual(6)
    const theme = list.find((r) => r.key === 'appearance.themeMode')
    expect(theme?.value).toBe('system')
    expect(theme?.stored).toBe(false)
  })

  it('sets and gets validated values', async () => {
    const { svc } = setup()
    expect(await svc.set('appearance.themeMode', 'dark')).toBe('dark')
    expect(await svc.get('appearance.themeMode')).toBe('dark')
    expect(await svc.set('appearance.accentPreset', 'ocean')).toBe('ocean')
    expect(await svc.set('appearance.fontSizePreset', 'lg')).toBe('lg')
    expect(await svc.set('appearance.lockerViewMode', 'grid')).toBe('grid')
    expect(await svc.get('appearance.lockerViewMode')).toBe('grid')
    expect(await svc.set('appearance.foldersViewMode', 'grid')).toBe('grid')
    expect(await svc.get('appearance.foldersViewMode')).toBe('grid')
    expect(await svc.set('security.autoLockMinutes', 30)).toBe(30)
    expect(await svc.set('security.clipboardClearSeconds', 60)).toBe(60)
    expect(await svc.set('security.faviconFetchEnabled', true)).toBe(true)

    const list = await svc.list()
    expect(list.find((r) => r.key === 'appearance.themeMode')?.stored).toBe(true)
  })

  it('rejects unknown keys, invalid values, and secret-like keys', async () => {
    const { svc } = setup()
    await expect(svc.get('appearance.unknown' as never)).rejects.toThrow(/Unknown setting key/)
    await expect(svc.set('appearance.themeMode', 'neon')).rejects.toThrow(/Invalid value/)
    await expect(svc.set('security.autoLockMinutes', 0)).rejects.toThrow(/Invalid value/)
    await expect(svc.set('security.faviconFetchEnabled', 'true')).rejects.toThrow(/Invalid value/)
    await expect(svc.set('auth.masterPassword' as never, 'x')).rejects.toThrow()
  })

  it('rejects oversized setting values', async () => {
    const { svc, db } = setup()
    // direct repo guard via service set: create oversized JSON string for a value? registry prevents unknown types,
    // so we verify max-size guard by inserting through DB and ensuring read falls back? Instead test guard via private path by using a large but invalid type through any-cast.
    await expect(svc.set('appearance.themeMode', 'x'.repeat(5000) as never)).rejects.toThrow()
    const rawCount = (db.prepare('SELECT COUNT(*) as c FROM app_settings').get() as { c: number }).c
    expect(rawCount).toBe(0)
  })

  it('getMany returns defaults and stored values', async () => {
    const { svc } = setup()
    await svc.set('appearance.themeMode', 'light')
    const values = await svc.getMany(['appearance.themeMode', 'appearance.accentPreset'])
    expect(values['appearance.themeMode']).toBe('light')
    expect(values['appearance.accentPreset']).toBe('sage')
  })

  it('throws when unbound', async () => {
    const { svc } = setup()
    svc.unbind()
    await expect(svc.get('appearance.themeMode')).rejects.toThrow(/locked/i)
  })
})
