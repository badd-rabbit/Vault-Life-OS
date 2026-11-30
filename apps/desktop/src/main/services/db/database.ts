import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3-multiple-ciphers'

export interface OpenDatabaseOptions {
  path: string
  key: string
}

export type AppDatabase = Database.Database

export function openEncryptedDatabase(options: OpenDatabaseOptions): AppDatabase {
  fs.mkdirSync(path.dirname(options.path), { recursive: true })
  const db = new Database(options.path)
  // SQLCipher-compatible key pragma; key is provided by trusted main-process auth/crypto flow.
  db.pragma(`key='${escapeSqliteString(options.key)}'`)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  // Basic verification that key/open succeeded.
  db.prepare('SELECT 1').get()
  return db
}

function escapeSqliteString(value: string): string {
  return value.replace(/'/g, "''")
}
