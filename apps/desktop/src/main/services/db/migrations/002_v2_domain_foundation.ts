import type { Migration } from './types'

export const migration002V2DomainFoundation: Migration = {
  id: '002_v2_domain_foundation',
  name: 'v2 domain foundation (folders, tasks, income, profile, settings)',
  up: (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        color_token TEXT,
        encrypted_payload TEXT NOT NULL,
        payload_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        sync_version INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_folders_kind ON folders(kind);
      CREATE INDEX IF NOT EXISTS idx_folders_updated_at ON folders(updated_at);
      CREATE INDEX IF NOT EXISTS idx_folders_deleted_at ON folders(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_folders_is_favorite ON folders(is_favorite);

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        priority TEXT,
        due_at TEXT,
        completed_at TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        encrypted_payload TEXT NOT NULL,
        payload_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        sync_version INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_due_at ON tasks(due_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_updated_at ON tasks(updated_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_deleted_at ON tasks(deleted_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_is_favorite ON tasks(is_favorite);

      CREATE TABLE IF NOT EXISTS income_records (
        id TEXT PRIMARY KEY,
        record_date TEXT NOT NULL,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        encrypted_payload TEXT NOT NULL,
        payload_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        sync_version INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_income_records_record_date ON income_records(record_date);
      CREATE INDEX IF NOT EXISTS idx_income_records_updated_at ON income_records(updated_at);
      CREATE INDEX IF NOT EXISTS idx_income_records_deleted_at ON income_records(deleted_at);

      CREATE TABLE IF NOT EXISTS user_profile (
        id TEXT PRIMARY KEY,
        encrypted_payload TEXT NOT NULL,
        payload_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
  }
}
