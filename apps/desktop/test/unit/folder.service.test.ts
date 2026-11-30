import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { FolderService } from '../../src/main/services/folder/folder-service'
import { VaultService } from '../../src/main/services/vault/vault-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-folder-svc-'))
  tempDirs.push(dir)
  const db = openEncryptedDatabase({ path: path.join(dir, 'vault.db'), key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const folder = new FolderService(crypto)
  const vault = new VaultService(crypto)
  folder.bind(db, vek)
  vault.bind(db, vek)
  return { db, folder, vault }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('FolderService / vault organization (P2-T5)', () => {
  it('creates, updates, lists, and favorites folders with validation', async () => {
    const { folder } = setup()
    const created = await folder.create({
      kind: 'password',
      isFavorite: false,
      colorToken: 'Sage',
      payload: { displayName: '  Work  ', description: '  Team logins  ' }
    })
    expect(created.payload.displayName).toBe('Work')
    expect(created.payload.description).toBe('Team logins')
    expect(created.colorToken).toBe('sage')
    expect(created.isFavorite).toBe(false)

    const fav = await folder.setFavorite(created.id, true)
    expect(fav.isFavorite).toBe(true)

    const updated = await folder.update(created.id, {
      colorToken: null,
      payload: { displayName: 'Work Vault' }
    })
    expect(updated.colorToken).toBeNull()
    expect(updated.payload.displayName).toBe('Work Vault')

    expect(await folder.list({ kind: 'password' })).toHaveLength(1)
    await expect(folder.create({ kind: 'note', payload: { displayName: '' } })).rejects.toThrow(/required/i)
    await expect(folder.create({ kind: 'note', colorToken: 'bad token!', payload: { displayName: 'N' } })).rejects.toThrow(
      /Invalid folder color token/
    )
  })

  it('moves vault items into compatible folders and clears folder', async () => {
    const { folder, vault } = setup()
    const pwdFolder = await folder.create({ kind: 'password', payload: { displayName: 'Passwords' } })
    const noteFolder = await folder.create({ kind: 'note', payload: { displayName: 'Notes' } })
    const login = await vault.create({
      type: 'password_login',
      title: 'Example',
      sensitivePayload: { username: 'u', password: 'p' }
    })
    const note = await vault.create({
      type: 'secure_note',
      title: 'Note',
      sensitivePayload: { noteBody: 'secret' }
    })

    const moved = await vault.setFolder(login.id, pwdFolder.id)
    expect(moved.folderId).toBe(pwdFolder.id)

    const cleared = await vault.setFolder(login.id, null)
    expect(cleared.folderId).toBeNull()

    await expect(vault.setFolder(note.id, pwdFolder.id)).rejects.toThrow(/not compatible/)
    const movedNote = await vault.setFolder(note.id, noteFolder.id)
    expect(movedNote.folderId).toBe(noteFolder.id)

    await expect(vault.setFolder(login.id, '11111111-1111-4111-8111-111111111111')).rejects.toThrow(/Folder not found/)
  })

  it('rejects incompatible folderId on create and update (P4-T4)', async () => {
    const { folder, vault } = setup()
    const noteFolder = await folder.create({ kind: 'note', payload: { displayName: 'Notes' } })
    const pwFolder = await folder.create({ kind: 'password', payload: { displayName: 'Passwords' } })

    await expect(
      vault.create({
        type: 'password_login',
        title: 'Bad create',
        folderId: noteFolder.id,
        sensitivePayload: { username: 'u', password: 'p' }
      })
    ).rejects.toThrow(/not compatible/)

    const login = await vault.create({
      type: 'password_login',
      title: 'Ok',
      folderId: pwFolder.id,
      sensitivePayload: { username: 'u', password: 'p' }
    })
    expect(login.folderId).toBe(pwFolder.id)

    await expect(vault.update(login.id, { folderId: noteFolder.id })).rejects.toThrow(/not compatible/)
    const after = await vault.get(login.id)
    expect(after?.folderId).toBe(pwFolder.id)

    const cleared = await vault.update(login.id, { folderId: null })
    expect(cleared.folderId).toBeNull()
  })

  it('sets vault item favorite', async () => {
    const { vault } = setup()
    const item = await vault.create({
      type: 'secure_note',
      title: 'Note',
      sensitivePayload: { noteBody: 'secret' }
    })
    expect(item.isFavorite).toBe(false)
    const fav = await vault.setFavorite(item.id, true)
    expect(fav.isFavorite).toBe(true)
  })

  it('Del-A: soft-deleting folder clears vault item folder_id refs in same transaction', async () => {
    const { db, folder, vault } = setup()
    const f = await folder.create({ kind: 'password', payload: { displayName: 'Work' } })
    const a = await vault.create({
      type: 'password_login',
      title: 'A',
      folderId: f.id,
      sensitivePayload: { username: 'u', password: 'p' }
    })
    const b = await vault.create({
      type: 'payment_card',
      title: 'B',
      folderId: f.id,
      sensitivePayload: { cardNumber: '4111111111111111' }
    })

    await folder.softDelete(f.id)

    const aAfter = await vault.get(a.id)
    const bAfter = await vault.get(b.id)
    expect(aAfter?.folderId).toBeNull()
    expect(bAfter?.folderId).toBeNull()

    const folderRow = db.prepare('SELECT deleted_at FROM folders WHERE id=?').get(f.id) as { deleted_at: string | null }
    expect(folderRow.deleted_at).toBeTruthy()
  })
})
