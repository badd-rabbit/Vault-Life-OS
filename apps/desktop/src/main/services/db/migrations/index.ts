import type { AppDatabase } from '../database'
import type { Migration } from './types'
import { migration001Initial } from './001_initial'
import { migration002V2DomainFoundation } from './002_v2_domain_foundation'
import { migration003VaultItemsOrganization } from './003_vault_items_organization'

export const migrations: Migration[] = [migration001Initial, migration002V2DomainFoundation, migration003VaultItemsOrganization]

export function runMigrations(db: AppDatabase): string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `)

  const appliedRows = db.prepare('SELECT id FROM schema_migrations').all() as Array<{ id: string }>
  const applied = new Set(appliedRows.map((r) => r.id))
  const appliedNow: string[] = []

  const apply = db.transaction((migration: Migration) => {
    migration.up(db)
    db.prepare('INSERT INTO schema_migrations (id, name) VALUES (?, ?)').run(migration.id, migration.name)
  })

  for (const migration of migrations) {
    if (applied.has(migration.id)) continue
    apply(migration)
    appliedNow.push(migration.id)
  }

  return appliedNow
}
