import type { Migration } from './types'

export const migration003VaultItemsOrganization: Migration = {
  id: '003_vault_items_organization',
  name: 'vault items organization (folder_id, is_favorite index)',
  up: (db) => {
    db.exec(`
      ALTER TABLE vault_items ADD COLUMN folder_id TEXT NULL;
      CREATE INDEX IF NOT EXISTS idx_vault_items_folder_id ON vault_items(folder_id);
      CREATE INDEX IF NOT EXISTS idx_vault_items_is_favorite ON vault_items(is_favorite);
    `)
  }
}
