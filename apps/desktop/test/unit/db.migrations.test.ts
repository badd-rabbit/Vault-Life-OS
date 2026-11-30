import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DbService } from '../../src/main/services/db/db-service'
import { openEncryptedDatabase } from '../../src/main/services/db/database'
import { runMigrations } from '../../src/main/services/db/migrations'
import { migration001Initial } from '../../src/main/services/db/migrations/001_initial'

const tempDirs: string[] = []

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-db-'))
  tempDirs.push(dir)
  return path.join(dir, 'vault.db')
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('db migrations', () => {
  it('creates initial schema and records migrations', () => {
    const dbPath = makeTempDbPath()
    const db = openEncryptedDatabase({ path: dbPath, key: 'test-key' })
    const applied = runMigrations(db)

    expect(applied).toEqual(['001_initial', '002_v2_domain_foundation', '003_vault_items_organization'])

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as Array<{ name: string }>
    const names = tables.map((t) => t.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'auth_metadata',
        'vault_items',
        'activity_log',
        'folders',
        'tasks',
        'income_records',
        'user_profile',
        'app_settings'
      ])
    )

    const rows = db.prepare('SELECT id FROM schema_migrations ORDER BY id').all() as Array<{ id: string }>
    expect(rows.map((r) => r.id)).toEqual(['001_initial', '002_v2_domain_foundation', '003_vault_items_organization'])

    const vaultCols = db.prepare("PRAGMA table_info(vault_items)").all() as Array<{ name: string }>
    expect(vaultCols.map((c) => c.name)).toEqual(expect.arrayContaining(['folder_id', 'is_favorite']))
    db.close()
  })

  it('is idempotent when run twice', () => {
    const dbPath = makeTempDbPath()
    const db = openEncryptedDatabase({ path: dbPath, key: 'test-key' })
    expect(runMigrations(db)).toEqual(['001_initial', '002_v2_domain_foundation', '003_vault_items_organization'])
    expect(runMigrations(db)).toEqual([])
    db.close()
  })

  it('DbService opens, migrates, and closes', () => {
    const dbPath = makeTempDbPath()
    const svc = new DbService()
    const db = svc.open({ path: dbPath, key: 'test-key' })
    const count = db.prepare('SELECT COUNT(*) as c FROM schema_migrations').get() as { c: number }
    expect(count.c).toBe(3)
    svc.close()
  })

  it('migrates existing v1 DB cleanly and preserves data', () => {
    const dbPath = makeTempDbPath()
    const db = openEncryptedDatabase({ path: dbPath, key: 'test-key' })
    // Simulate existing v1-only DB
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));`)
    migration001Initial.up(db)
    db.prepare('INSERT INTO schema_migrations (id, name) VALUES (?, ?)').run(migration001Initial.id, migration001Initial.name)
    db.prepare(
      `INSERT INTO vault_items (id,type,title,encrypted_payload,payload_version,tags,is_favorite,created_at,updated_at,deleted_at,sync_version,last_synced_at)
       VALUES ('item1','secure_note','Note','{}',1,'[]',0,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z',NULL,0,NULL)`
    ).run()

    const applied = runMigrations(db)
    expect(applied).toEqual(['002_v2_domain_foundation', '003_vault_items_organization'])
    const item = db.prepare('SELECT id, title, folder_id, is_favorite FROM vault_items WHERE id=?').get('item1') as {
      id: string
      title: string
      folder_id: string | null
      is_favorite: number
    }
    expect(item.title).toBe('Note')
    expect(item.folder_id).toBeNull()
    expect(item.is_favorite).toBe(0)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(['folders', 'tasks', 'income_records', 'user_profile', 'app_settings']))
    db.close()
  })
})
