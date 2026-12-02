import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { SettingsService } from '../../src/main/services/settings/settings-service'
import { ClipboardService } from '../../src/main/services/clipboard/clipboard-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-settings-clip-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const settings = new SettingsService()
  const clipboard = new ClipboardService({ writeText: vi.fn(), readText: vi.fn(() => ''), clear: vi.fn() })
  settings.setOnSettingSet((key, value) => {
    if (key === 'security.clipboardClearSeconds' && typeof value === 'number') {
      clipboard.setDefaultTimeoutMs(value * 1000)
    }
  })
  settings.bind(db)
  return { db, settings, clipboard }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('Settings -> Clipboard wiring (P8-T7)', () => {
  it('updates clipboard default timeout when setting changes', async () => {
    const { settings, clipboard } = setup()
    await settings.set('security.clipboardClearSeconds', 60)
    expect(clipboard.getDefaultTimeoutMs()).toBe(60_000)
  })
})
