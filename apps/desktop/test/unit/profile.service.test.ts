import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  nativeImage: {
    createFromBuffer: (buf: Buffer) => {
      const isPng = buf[0] === 137 && buf[1] === 80
      const isJpeg = buf[0] === 255 && buf[1] === 216
      const isWebp = buf.toString('ascii', 0, 4) === 'RIFF'
      const ok = isPng || isJpeg || isWebp
      const tooBig = ok && buf.includes(Buffer.from('BIGDIM'))
      return {
        isEmpty: () => !ok,
        getSize: () => ({ width: ok ? (tooBig ? 4096 : 128) : 0, height: ok ? (tooBig ? 4096 : 128) : 0 })
      }
    }
  }
}))

import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { CryptoService } from '../../src/main/services/crypto/crypto-service'
import { ProfileService } from '../../src/main/services/profile/profile-service'

const tempDirs: string[] = []

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-profile-'))
  tempDirs.push(dir)
  const dbPath = path.join(dir, 'vault.db')
  const avatarsDir = path.join(dir, 'profile', 'avatars')
  const db = openEncryptedDatabase({ path: dbPath, key: 'test-key' })
  runMigrations(db)
  const crypto = new CryptoService()
  const vek = crypto.generateVek()
  const svc = new ProfileService(crypto, avatarsDir)
  svc.bind(db, vek)
  return { db, svc, avatarsDir, dir }
}

function pngBytes(): Buffer {
  // Minimal PNG signature + IHDR chunk is not required for our baseline validation;
  // we validate mime/size and safe storage. Use a small buffer with PNG magic.
  return Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('ProfileService (P2-T2)', () => {
  it('returns null profile when unset', async () => {
    const { svc } = setup()
    expect(await svc.getProfile()).toBeNull()
  })

  it('updates and clears display name with validation', async () => {
    const { svc } = setup()
    const created = await svc.updateDisplayName('  Bad Rabbit  ')
    expect(created.payload.displayName).toBe('Bad Rabbit')

    const cleared = await svc.updateDisplayName('   ')
    expect(cleared.payload.displayName).toBeUndefined()

    await expect(svc.updateDisplayName('x'.repeat(81))).rejects.toThrow(/at most 80/)
    await expect(svc.updateDisplayName('Bad\u0000Rabbit')).rejects.toThrow(/invalid characters/)
  })

  it('stores avatar in app-controlled dir and updates encrypted profile metadata', async () => {
    const { svc, db, avatarsDir } = setup()
    const bytes = pngBytes()
    const updated = await svc.setAvatar({ bytes, mimeType: 'image/png' })

    expect(updated.payload.avatar?.mimeType).toBe('image/png')
    expect(updated.payload.avatar?.sizeBytes).toBe(bytes.byteLength)
    expect(updated.payload.avatar?.fileName).toMatch(/^[0-9a-f-]+\.png$/)

    const avatarPath = await svc.getAvatarPath()
    expect(avatarPath).toBeTruthy()
    expect(path.resolve(avatarPath!)).toContain(path.resolve(avatarsDir))
    expect(fs.existsSync(avatarPath!)).toBe(true)
    expect(fs.readFileSync(avatarPath!).equals(bytes)).toBe(true)

    const raw = db.prepare('SELECT encrypted_payload FROM user_profile WHERE id=?').get('default') as {
      encrypted_payload: string
    }
    expect(raw.encrypted_payload).not.toContain('Bad Rabbit')
    expect(raw.encrypted_payload).not.toContain('.png')
  })

  it('replaces avatar and cleans up old managed file', async () => {
    const { svc } = setup()
    const first = await svc.setAvatar({ bytes: pngBytes(), mimeType: 'image/png' })
    const firstPath = await svc.getAvatarPath()
    expect(firstPath).toBeTruthy()

    const second = await svc.setAvatar({ bytes: Buffer.from([255, 216, 255, 0, 1, 2, 3]), mimeType: 'image/jpeg' })
    expect(second.payload.avatar?.mimeType).toBe('image/jpeg')
    expect(second.payload.avatar?.fileName).not.toBe(first.payload.avatar?.fileName)
    expect(fs.existsSync(firstPath!)).toBe(false)
    expect(await svc.getAvatarPath()).toBeTruthy()
  })

  it('clearAvatar removes metadata and deletes managed file', async () => {
    const { svc } = setup()
    await svc.setAvatar({ bytes: pngBytes(), mimeType: 'image/png' })
    const avatarPath = await svc.getAvatarPath()
    expect(avatarPath).toBeTruthy()

    const cleared = await svc.clearAvatar()
    expect(cleared.payload.avatar == null).toBe(true)
    expect(await svc.getAvatarPath()).toBeNull()
    expect(fs.existsSync(avatarPath!)).toBe(false)
  })

  it('rejects unsupported mime types and oversized avatars', async () => {
    const { svc } = setup()
    await expect(svc.setAvatar({ bytes: pngBytes(), mimeType: 'image/gif' })).rejects.toThrow(/Unsupported avatar type/)
    await expect(svc.setAvatar({ bytes: Buffer.alloc(2 * 1024 * 1024 + 1, 1), mimeType: 'image/png' })).rejects.toThrow(
      /too large/
    )
  })

  it('rejects invalid/undecodable avatar images (T2-10)', async () => {
    const { svc } = setup()
    await expect(svc.setAvatar({ bytes: Buffer.from([0, 1, 2, 3, 4, 5]), mimeType: 'image/png' })).rejects.toThrow(
      /Invalid avatar image/
    )
  })

  it('rejects avatars exceeding max dimensions (T2-10)', async () => {
    const { svc } = setup()
    const big = Buffer.concat([pngBytes(), Buffer.from('BIGDIM')])
    await expect(svc.setAvatar({ bytes: big, mimeType: 'image/png' })).rejects.toThrow(/dimensions/i)
  })

  it('returns safe avatar data URL (no raw path)', async () => {
    const { svc } = setup()
    await svc.setAvatar({ bytes: pngBytes(), mimeType: 'image/png' })
    const data = await svc.getAvatarData()
    expect(data?.mimeType).toBe('image/png')
    expect(data?.dataUrl.startsWith('data:image/png;base64,')).toBe(true)
    expect(data?.dataUrl).not.toContain('/home/')
  })

  it('rejects path traversal and unsafe file refs', async () => {
    const { svc, avatarsDir } = setup()
    expect(() => svc.assertSafeFileName('../evil.png')).toThrow(/Invalid avatar reference/)
    expect(() => svc.assertSafeFileName('..\\evil.png')).toThrow(/Invalid avatar reference/)
    expect(() => svc.assertSafeFileName('/tmp/evil.png')).toThrow(/Invalid avatar reference/)
    expect(() => svc.assertSafeFileName('a/b.png')).toThrow(/Invalid avatar reference/)
    expect(() => svc.resolveManagedAvatarPath('../evil.png')).toThrow(/Invalid avatar reference/)

    const safe = 'safe.png'
    const resolved = svc.resolveManagedAvatarPath(safe)
    expect(resolved.startsWith(path.resolve(avatarsDir))).toBe(true)
  })

  it('throws when locked/unbound', async () => {
    const { svc } = setup()
    svc.unbind()
    await expect(svc.getProfile()).rejects.toThrow(/locked/i)
  })
})
