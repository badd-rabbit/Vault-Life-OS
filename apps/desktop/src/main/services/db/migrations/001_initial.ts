import type { Migration } from './types'

export const migration001Initial: Migration = {
  id: '001_initial',
  name: 'initial schema',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      );

      CREATE TABLE IF NOT EXISTS auth_metadata (
        id TEXT PRIMARY KEY,
        kdf_type TEXT NOT NULL,
        kdf_params TEXT NOT NULL,
        wrapped_vek BLOB NOT NULL,
        recovery_wrapped_vek BLOB,
        recovery_code_hash BLOB,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vault_items (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        encrypted_payload BLOB NOT NULL,
        payload_version INTEGER NOT NULL DEFAULT 1,
        tags TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        sync_version INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_vault_items_type ON vault_items(type);
      CREATE INDEX IF NOT EXISTS idx_vault_items_updated_at ON vault_items(updated_at);
      CREATE INDEX IF NOT EXISTS idx_vault_items_deleted_at ON vault_items(deleted_at);

      CREATE TABLE IF NOT EXISTS activity_log (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        item_id TEXT,
        item_type TEXT,
        result TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_activity_log_created_at ON activity_log(created_at);
    `)
  }
}
