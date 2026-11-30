import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { ActivityService } from '../../src/main/services/activity/activity-service'
import { SettingsService } from '../../src/main/services/settings/settings-service'
import { ProfileService } from '../../src/main/services/profile/profile-service'
import { FolderService } from '../../src/main/services/folder/folder-service'
import { VaultService } from '../../src/main/services/vault/vault-service'
import { registerSettingsHandlers } from '../../src/main/ipc/handlers/settings.handler'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'

const tempDirs: string[] = []
type Handler = (event: IpcMainInvokeEvent, request: unknown) => Promise<unknown>

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-audit-v2-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const activity = new ActivityService()
  activity.bind(db)
  const settings = new SettingsService()
  settings.bind(db)
  const profile = new ProfileService(crypto, path.join(dir, 'avatars'), activity)
  profile.bind(db, vek)
  const folder = new FolderService(crypto, activity)
  folder.bind(db, vek)
  const vault = new VaultService(crypto, activity)
  vault.bind(db, vek)

  const handlers = new Map<string, Handler>()
  const ipcMain = { handle: (channel: string, fn: Handler) => handlers.set(channel, fn) } as unknown as IpcMain
  registerSettingsHandlers(ipcMain, settings, activity)
  return { handlers, activity, profile, folder, vault }
}

async function invoke(handlers: Map<string, Handler>, channel: string, req: unknown) {
  const h = handlers.get(channel)
  if (!h) throw new Error(`missing handler ${channel}`)
  return h({} as IpcMainInvokeEvent, req)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('P2-T8 audit coverage v2', () => {
  it('audits settings.set as metadata-only event (no value)', async () => {
    const { handlers, activity } = setup()
    await invoke(handlers, IPC_CHANNELS.settings.set, { key: 'appearance.themeMode', value: 'dark' })
    const events = await activity.listRecent(10)
    expect(events[0]).toMatchObject({
      eventType: 'settings',
      result: 'success',
      metadata: { action: 'set', setting: 'appearance.themeMode', scope: 'app_setting' }
    })
    expect(JSON.stringify(events[0].metadata)).not.toContain('dark')
  })

  it('audits profile and folder service actions without sensitive content', async () => {
    const { activity, profile, folder } = setup()
    await profile.updateDisplayName('Alice Secret')
    await profile.clearAvatar()
    const created = await folder.create({ kind: 'password', payload: { displayName: 'Secret Folder' } })
    await folder.setFavorite(created.id, true)
    await folder.softDelete(created.id)

    const events = await activity.listRecent(20)
    const serialized = JSON.stringify(events)
    expect(serialized).not.toContain('Alice Secret')
    expect(serialized).not.toContain('Secret Folder')
    expect(events.some((e) => e.eventType === 'settings' && e.metadata?.action === 'profile_display_name_set')).toBe(true)
    expect(events.some((e) => e.eventType === 'settings' && e.metadata?.action === 'profile_avatar_clear')).toBe(true)
    expect(events.some((e) => e.eventType === 'create' && e.metadata?.entity === 'folder')).toBe(true)
    expect(events.some((e) => e.eventType === 'favorite' && e.metadata?.entity === 'folder')).toBe(true)
    expect(events.some((e) => e.eventType === 'delete' && e.metadata?.entity === 'folder')).toBe(true)
  })

  it('audits vault favorite/move as metadata-only events', async () => {
    const { activity, vault, folder } = setup()
    const f = await folder.create({ kind: 'password', payload: { displayName: 'Work' } })
    const item = await vault.create({
      type: 'password_login',
      title: 'Secret Title',
      sensitivePayload: { username: 'u', password: 'p' }
    })
    await vault.setFavorite(item.id, true)
    await vault.setFolder(item.id, f.id)

    const events = await activity.listRecent(20)
    const serialized = JSON.stringify(events)
    expect(serialized).not.toContain('Secret Title')
    expect(serialized).not.toContain('password-login-secret')
    expect(events.some((e) => e.eventType === 'favorite' && e.metadata?.entity === 'vault_item')).toBe(true)
    expect(
      events.some(
        (e) => e.eventType === 'move' && e.metadata?.entity === 'vault_item' && e.metadata?.toFolderIdPresent === true
      )
    ).toBe(true)
  })
})