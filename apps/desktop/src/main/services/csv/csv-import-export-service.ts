import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { VaultService } from '../vault/vault-service'
import type { ActivityService } from '../activity/activity-service'
import {
  buildVaultCsvTemplate,
  createCsvImportPreview,
  parseVaultCsv,
  vaultItemsToCsv,
  type CsvVaultImportRow,
  type CsvVaultParseResult
} from './csv-vault'

export const CSV_MAX_BYTES = 5 * 1024 * 1024
export const CSV_MAX_ROWS = 5000

export interface CsvExportToFileInput {
  filePath: string
}

export interface CsvExportToFileResult {
  ok: true
  basename: string
  itemCount: number
}

export interface CsvImportPreviewResult {
  ok: true
  importId: string
  totalRows: number
  validCount: number
  invalidCount: number
}

export interface CsvImportCommitResult {
  ok: true
  importedCount: number
  skippedInvalidCount: number
}

interface PendingImport {
  createdAt: number
  fileBasename: string
  parseResult: CsvVaultParseResult
}

export class CsvImportExportService {
  private readonly pendingImports = new Map<string, PendingImport>()

  constructor(
    private readonly deps: {
      vault: VaultService
      activity: ActivityService
    }
  ) {}

  getTemplateCsv(): string {
    return buildVaultCsvTemplate()
  }

  async exportPlaintextToFile(input: CsvExportToFileInput): Promise<CsvExportToFileResult> {
    const filePath = input.filePath
    try {
      const items = await this.collectActiveItems()
      const csv = vaultItemsToCsv(items)
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      fs.writeFileSync(filePath, csv, { encoding: 'utf8', mode: 0o600 })

      void this.deps.activity.append({
        eventType: 'export',
        result: 'success',
        metadata: {
          format: 'csv_plaintext',
          itemCount: items.length,
          encrypted: false
        }
      })

      return { ok: true, basename: path.basename(filePath), itemCount: items.length }
    } catch (err) {
      void this.deps.activity.append({
        eventType: 'export',
        result: 'failure',
        metadata: {
          format: 'csv_plaintext',
          encrypted: false
        }
      })
      throw err
    }
  }

  async previewImportFile(filePath: string): Promise<CsvImportPreviewResult> {
    try {
      this.assertCsvFile(filePath)
      const stat = fs.statSync(filePath)
      if (!stat.isFile()) throw new Error('CSV_IMPORT_INVALID_FILE')
      if (stat.size > CSV_MAX_BYTES) throw new Error('CSV_IMPORT_TOO_LARGE')

      const raw = fs.readFileSync(filePath, 'utf8')
      const parseResult = parseVaultCsv(raw)
      if (parseResult.totalRows > CSV_MAX_ROWS) throw new Error('CSV_IMPORT_TOO_MANY_ROWS')

      const importId = randomUUID()
      this.prunePendingImports()
      this.pendingImports.set(importId, {
        createdAt: Date.now(),
        fileBasename: path.basename(filePath),
        parseResult
      })

      const preview = createCsvImportPreview(parseResult)
      void this.deps.activity.append({
        eventType: 'import',
        result: 'success',
        metadata: {
          format: 'csv_plaintext',
          phase: 'preview',
          totalRows: preview.totalRows,
          validCount: preview.validCount,
          invalidCount: preview.invalidCount
        }
      })

      return { ok: true, importId, ...preview }
    } catch (err) {
      void this.deps.activity.append({
        eventType: 'import',
        result: 'failure',
        metadata: {
          format: 'csv_plaintext',
          phase: 'preview'
        }
      })
      throw err
    }
  }

  async commitImport(importId: string): Promise<CsvImportCommitResult> {
    const pending = this.pendingImports.get(importId)
    if (!pending) throw new Error('CSV_IMPORT_NOT_FOUND')

    try {
      const rows = pending.parseResult.validRows
      let importedCount = 0
      for (const row of rows) {
        await this.importRow(row)
        importedCount += 1
      }

      this.pendingImports.delete(importId)

      const result: CsvImportCommitResult = {
        ok: true,
        importedCount,
        skippedInvalidCount: pending.parseResult.invalidCount
      }

      void this.deps.activity.append({
        eventType: 'import',
        result: 'success',
        metadata: {
          format: 'csv_plaintext',
          phase: 'commit',
          importedCount,
          skippedInvalidCount: pending.parseResult.invalidCount
        }
      })

      return result
    } catch (err) {
      void this.deps.activity.append({
        eventType: 'import',
        result: 'failure',
        metadata: {
          format: 'csv_plaintext',
          phase: 'commit'
        }
      })
      throw err
    }
  }

  clearPendingImports(): void {
    this.pendingImports.clear()
  }

  private prunePendingImports(): void {
    const ttlMs = 15 * 60 * 1000
    const now = Date.now()
    for (const [id, pending] of this.pendingImports.entries()) {
      if (now - pending.createdAt > ttlMs) this.pendingImports.delete(id)
    }
    if (this.pendingImports.size > 20) {
      const oldest = [...this.pendingImports.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)
      for (const [id] of oldest.slice(0, this.pendingImports.size - 20)) this.pendingImports.delete(id)
    }
  }

  private assertCsvFile(filePath: string): void {
    const ext = path.extname(filePath).toLowerCase()
    if (ext !== '.csv') throw new Error('CSV_IMPORT_INVALID_TYPE')
  }

  private async collectActiveItems() {
    const summaries = await this.deps.vault.list({ includeDeleted: false })
    const items = []
    for (const summary of summaries) {
      const detail = await this.deps.vault.getDecryptedForExport(summary.id)
      if (!detail) continue
      items.push({
        type: detail.type,
        title: detail.title,
        tags: detail.tags,
        isFavorite: detail.isFavorite,
        payload: detail.sensitivePayload
      })
    }
    return items
  }

  private async importRow(row: CsvVaultImportRow): Promise<void> {
    // D-026 Q4=A: always import as new items with new UUIDs; never overwrite.
    // Immediate encryption happens via normal vault create path.
    await this.deps.vault.create({
      type: row.type,
      title: row.title,
      tags: row.tags,
      isFavorite: row.isFavorite,
      sensitivePayload: row.sensitivePayload
    })
  }
}
