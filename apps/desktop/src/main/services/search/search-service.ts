import type { AppDatabase } from '../db/database'
import { CryptoService } from '../crypto/crypto-service'
import { SqliteFolderRepository } from '../../repositories/sqlite/folder-repository'
import { SqliteIncomeRepository } from '../../repositories/sqlite/income-repository'
import { SqliteTaskRepository } from '../../repositories/sqlite/task-repository'
import { SqliteVaultItemRepository } from '../../repositories/sqlite/vault-item-repository'
import type {
  SearchModule,
  SearchQuery,
  SearchResponse,
  SearchResultItem
} from '@shared/domain/search'
import { SEARCH_MODULES } from '@shared/domain/search'
import type { VaultItemType } from '@shared/domain/vault'

const DEFAULT_LIMIT_PER_MODULE = 20
const MAX_LIMIT_PER_MODULE = 50
const MAX_TOTAL_LIMIT = 100
const MAX_QUERY_LENGTH = 120
const SNIPPET_MAX_LENGTH = 120

const VAULT_TYPES: readonly VaultItemType[] = ['password_login', 'secure_note', 'payment_card', 'identity']

function normalizeQuery(q: unknown): string {
  if (typeof q !== 'string') throw new Error('Invalid search query')
  const trimmed = q.trim()
  if (!trimmed) throw new Error('Search query is required')
  if (trimmed.length > MAX_QUERY_LENGTH) throw new Error('Search query is too long')
  return trimmed
}

function normalizeLimit(limit: unknown): number {
  if (limit === undefined) return DEFAULT_LIMIT_PER_MODULE
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) throw new Error('Invalid search limit')
  return Math.min(limit, MAX_LIMIT_PER_MODULE)
}

function normalizeModules(modules: unknown): SearchModule[] {
  if (modules === undefined) return [...SEARCH_MODULES]
  if (!Array.isArray(modules) || modules.length === 0) throw new Error('Invalid search modules')
  const out: SearchModule[] = []
  const seen = new Set<SearchModule>()
  for (const m of modules) {
    if (!SEARCH_MODULES.includes(m as SearchModule)) throw new Error('Invalid search module')
    const mod = m as SearchModule
    if (!seen.has(mod)) {
      seen.add(mod)
      out.push(mod)
    }
  }
  return out
}

function normalizeVaultTypes(types: unknown): VaultItemType[] | undefined {
  if (types === undefined) return undefined
  if (!Array.isArray(types)) throw new Error('Invalid vaultTypes')
  const out: VaultItemType[] = []
  const seen = new Set<VaultItemType>()
  for (const t of types) {
    if (!VAULT_TYPES.includes(t as VaultItemType)) throw new Error('Invalid vault type')
    const vt = t as VaultItemType
    if (!seen.has(vt)) {
      seen.add(vt)
      out.push(vt)
    }
  }
  return out
}

function sanitizeSnippet(value: string): string {
  // eslint-disable-next-line no-control-regex -- intentionally strip control chars from snippets
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (cleaned.length <= SNIPPET_MAX_LENGTH) return cleaned
  return `${cleaned.slice(0, SNIPPET_MAX_LENGTH - 1).trimEnd()}…`
}

function includesQuery(haystack: string | undefined | null, qLower: string): boolean {
  if (!haystack) return false
  return haystack.toLowerCase().includes(qLower)
}

function pickFirstMatchSnippet(values: Array<string | undefined | null>, qLower: string): string | undefined {
  for (const value of values) {
    if (!value) continue
    if (value.toLowerCase().includes(qLower)) return sanitizeSnippet(value)
  }
  return undefined
}

function getVaultSearchFields(type: VaultItemType, payload: Record<string, unknown>): Array<[field: string, value: string]> {
  const asString = (k: string): string | undefined => (typeof payload[k] === 'string' ? (payload[k] as string) : undefined)
  switch (type) {
    case 'password_login':
      return [
        ['username', asString('username') ?? ''],
        ['website', asString('website') ?? asString('url') ?? '']
        // notes intentionally excluded from snippet source by default; matched separately as sensitive content? Spec allows match but no secret-class snippet.
      ].filter(([, v]) => v.length > 0) as Array<[string, string]>
    case 'secure_note':
      // Conservative baseline: do not snippet note body content.
      return []
    case 'payment_card':
      return [['cardholderName', asString('cardholderName') ?? '']].filter(([, v]) => v.length > 0) as Array<[string, string]>
    case 'identity':
      return [
        ['fullName', asString('fullName') ?? ''],
        ['address', asString('address') ?? '']
      ].filter(([, v]) => v.length > 0) as Array<[string, string]>
  }
}

function getVaultMatchFields(type: VaultItemType, payload: Record<string, unknown>, qLower: string): string[] {
  const asString = (k: string): string | undefined => (typeof payload[k] === 'string' ? (payload[k] as string) : undefined)
  const matched: string[] = []
  const add = (field: string, value: string | undefined): void => {
    if (includesQuery(value, qLower)) matched.push(field)
  }
  switch (type) {
    case 'password_login':
      add('username', asString('username'))
      add('website', asString('website') ?? asString('url'))
      // notes: searchable decrypted-sensitive per spec, but no snippet; only report non-secret field name
      add('notes', asString('notes'))
      break
    case 'secure_note':
      // Conservative baseline: match on note body in-memory, no snippet; report field name only
      add('noteBody', asString('noteBody'))
      break
    case 'payment_card':
      add('cardholderName', asString('cardholderName'))
      // never match full card number/cvv/expiry/billingNotes
      break
    case 'identity':
      add('fullName', asString('fullName'))
      add('address', asString('address'))
      // idNumber/notes are sensitive - excluded by spec
      break
  }
  return matched
}

export class SearchService {
  private vaultRepo: SqliteVaultItemRepository | null = null
  private folderRepo: SqliteFolderRepository | null = null
  private taskRepo: SqliteTaskRepository | null = null
  private incomeRepo: SqliteIncomeRepository | null = null

  constructor(private readonly crypto: CryptoService) {}

  bind(db: AppDatabase, vek: Buffer): void {
    this.vaultRepo = new SqliteVaultItemRepository(db, this.crypto, vek)
    this.folderRepo = new SqliteFolderRepository(db, this.crypto, vek)
    this.taskRepo = new SqliteTaskRepository(db, this.crypto, vek)
    this.incomeRepo = new SqliteIncomeRepository(db, this.crypto, vek)
  }

  unbind(): void {
    this.vaultRepo = null
    this.folderRepo = null
    this.taskRepo = null
    this.incomeRepo = null
  }

  private ensureUnlocked(): void {
    if (!this.vaultRepo || !this.folderRepo || !this.taskRepo || !this.incomeRepo) {
      throw new Error('Vault is locked')
    }
  }

  async search(query: SearchQuery): Promise<SearchResponse> {
    this.ensureUnlocked()
    const q = normalizeQuery(query.q)
    const qLower = q.toLowerCase()
    const modules = normalizeModules(query.modules)
    const limitPerModule = normalizeLimit(query.limit)
    const vaultTypes = normalizeVaultTypes(query.vaultTypes)
    const favoriteOnly = query.favoriteOnly === true

    const totalByModule: Partial<Record<SearchModule, number>> = {}
    const items: SearchResultItem[] = []

    for (const mod of modules) {
      if (items.length >= MAX_TOTAL_LIMIT) break
      const remaining = Math.min(limitPerModule, MAX_TOTAL_LIMIT - items.length)
      let modItems: SearchResultItem[] = []
      if (mod === 'vault') modItems = await this.searchVault(qLower, remaining, vaultTypes, favoriteOnly)
      if (mod === 'folder') modItems = await this.searchFolders(qLower, remaining, favoriteOnly)
      if (mod === 'task') modItems = await this.searchTasks(qLower, remaining, favoriteOnly)
      if (mod === 'income') modItems = await this.searchIncome(qLower, remaining, favoriteOnly)
      totalByModule[mod] = modItems.length
      items.push(...modItems)
    }

    return { items, totalByModule }
  }

  private async searchVault(
    qLower: string,
    limit: number,
    vaultTypes: VaultItemType[] | undefined,
    favoriteOnly: boolean
  ): Promise<SearchResultItem[]> {
    const repo = this.vaultRepo!
    const summaries = await repo.list({ favoriteOnly, includeDeleted: false })
    const results: SearchResultItem[] = []
    for (const item of summaries) {
      if (results.length >= limit) break
      if (vaultTypes && !vaultTypes.includes(item.type)) continue
      const matchedFields: string[] = []
      if (includesQuery(item.title, qLower)) matchedFields.push('title')
      if (item.tags.some((t) => includesQuery(t, qLower))) matchedFields.push('tags')

      const needsDecrypt = matchedFields.length === 0 || true // always check allowed decrypted fields for matches; cheap to skip? but we need classification. We'll decrypt when needed for match or snippet.
      let snippet: string | undefined
      let payloadMatched: string[] = []
      if (needsDecrypt) {
        const decrypted = await repo.getDecryptedForExport(item.id)
        if (decrypted) {
          payloadMatched = getVaultMatchFields(item.type, decrypted.sensitivePayload, qLower)
          for (const f of payloadMatched) if (!matchedFields.includes(f)) matchedFields.push(f)
          const safeSnippetFields = getVaultSearchFields(item.type, decrypted.sensitivePayload)
          snippet = pickFirstMatchSnippet(
            [includesQuery(item.title, qLower) ? item.title : undefined, ...safeSnippetFields.map(([, v]) => v)],
            qLower
          )
        }
      }
      if (matchedFields.length === 0) continue
      if (!snippet) {
        snippet = includesQuery(item.title, qLower)
          ? sanitizeSnippet(item.title)
          : pickFirstMatchSnippet(item.tags, qLower)
      }
      results.push({
        id: `vault:${item.id}`,
        module: 'vault',
        entityId: item.id,
        type: item.type,
        title: item.title,
        snippet,
        matchedFields,
        isFavorite: item.isFavorite,
        updatedAt: item.updatedAt
      })
    }
    return results
  }

  private async searchFolders(qLower: string, limit: number, favoriteOnly: boolean): Promise<SearchResultItem[]> {
    const repo = this.folderRepo!
    const folders = await repo.list({ favoriteOnly, includeDeleted: false })
    const results: SearchResultItem[] = []
    for (const folder of folders) {
      if (results.length >= limit) break
      const matchedFields: string[] = []
      if (includesQuery(folder.payload.displayName, qLower)) matchedFields.push('displayName')
      if (includesQuery(folder.payload.description, qLower)) matchedFields.push('description')
      if (matchedFields.length === 0) continue
      results.push({
        id: `folder:${folder.id}`,
        module: 'folder',
        entityId: folder.id,
        type: folder.kind,
        title: folder.payload.displayName,
        snippet: pickFirstMatchSnippet([folder.payload.displayName, folder.payload.description], qLower),
        matchedFields,
        isFavorite: folder.isFavorite,
        updatedAt: folder.updatedAt
      })
    }
    return results
  }

  private async searchTasks(qLower: string, limit: number, favoriteOnly: boolean): Promise<SearchResultItem[]> {
    const repo = this.taskRepo!
    const tasks = await repo.list({ favoriteOnly, includeDeleted: false })
    const results: SearchResultItem[] = []
    for (const task of tasks) {
      if (results.length >= limit) break
      const matchedFields: string[] = []
      if (includesQuery(task.payload.title, qLower)) matchedFields.push('title')
      if (includesQuery(task.payload.description, qLower)) matchedFields.push('description')
      if (includesQuery(task.payload.notes, qLower)) matchedFields.push('notes')
      if (task.payload.subtasks?.some((s) => includesQuery(s, qLower))) matchedFields.push('subtasks')
      if (matchedFields.length === 0) continue
      results.push({
        id: `task:${task.id}`,
        module: 'task',
        entityId: task.id,
        type: task.status,
        title: task.payload.title,
        snippet: pickFirstMatchSnippet(
          [task.payload.title, task.payload.description, task.payload.notes, ...(task.payload.subtasks ?? [])],
          qLower
        ),
        matchedFields,
        isFavorite: task.isFavorite,
        updatedAt: task.updatedAt
      })
    }
    return results
  }

  private async searchIncome(qLower: string, limit: number, favoriteOnly: boolean): Promise<SearchResultItem[]> {
    const repo = this.incomeRepo
    if (!repo) return []
    const incomeList = await repo.list(favoriteOnly ? { favoriteOnly: true } : {})
    const results: SearchResultItem[] = []
    for (const record of incomeList) {
      if (results.length >= limit) break
      const matchedFields: string[] = []
      if (includesQuery(record.recordDate, qLower)) matchedFields.push('recordDate')
      if (includesQuery(record.payload.source, qLower)) matchedFields.push('source')
      if (includesQuery(record.payload.category, qLower)) matchedFields.push('category')
      if (includesQuery(record.payload.notes, qLower)) matchedFields.push('notes')
      if (matchedFields.length === 0) continue
      results.push({
        id: `income:${record.id}`,
        module: 'income',
        entityId: record.id,
        title: 'Income record',
        snippet: `Record date: ${record.recordDate}`,
        matchedFields,
        isFavorite: record.isFavorite,
        updatedAt: record.updatedAt
      })
    }
    return results
  }
}