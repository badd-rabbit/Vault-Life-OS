import { openEncryptedDatabase, type AppDatabase } from './database'
import { runMigrations } from './migrations'

export interface DbServiceOptions {
  path: string
  key: string
}

export class DbService {
  private db: AppDatabase | null = null

  open(options: DbServiceOptions): AppDatabase {
    if (this.db) return this.db
    this.db = openEncryptedDatabase(options)
    runMigrations(this.db)
    return this.db
  }

  get(): AppDatabase {
    if (!this.db) throw new Error('Database not opened')
    return this.db
  }

  close(): void {
    this.db?.close()
    this.db = null
  }
}
