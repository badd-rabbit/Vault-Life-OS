import type { VaultItemType } from '@shared/domain/vault'
import { validatePayloadForType } from '@shared/domain/vault-schemas'

export const CSV_VAULT_HEADERS = [
  'type',
  'title',
  'tags',
  'isFavorite',
  'website',
  'url',
  'username',
  'password',
  'loginNotes',
  'noteBody',
  'cardholderName',
  'cardNumber',
  'expiryMonth',
  'expiryYear',
  'cvv',
  'billingNotes',
  'fullName',
  'idNumber',
  'address',
  'identityNotes'
] as const

export type CsvVaultHeader = (typeof CSV_VAULT_HEADERS)[number]

export interface CsvVaultExportItem {
  type: VaultItemType
  title: string
  tags?: string[]
  isFavorite?: boolean
  payload: Record<string, unknown>
}

export interface CsvVaultImportRow {
  type: VaultItemType
  title: string
  tags: string[]
  isFavorite: boolean
  sensitivePayload: Record<string, unknown>
}

export interface CsvVaultParseResult {
  totalRows: number
  validRows: CsvVaultImportRow[]
  invalidCount: number
  errors: Array<{ row: number; message: string }>
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/

export function csvEscapeCell(value: string): string {
  let out = value ?? ''
  if (FORMULA_PREFIX.test(out)) out = `'${out}`
  if (/[",\n\r]/.test(out)) {
    return `"${out.replace(/"/g, '""')}"`
  }
  return out
}

function csvUnescapeCell(value: string): string {
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/""/g, '"')
  }
  return value
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    const next = input[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (ch === '\r') {
      // ignore CR; LF handles line breaks
    } else {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''))
}

function toCsvLine(values: string[]): string {
  return values.map(csvEscapeCell).join(',')
}

function normalizeTags(raw: string): string[] {
  if (!raw.trim()) return []
  return raw
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean)
}

function serializeTags(tags: string[] | undefined): string {
  return (tags ?? []).filter(Boolean).join(';')
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function buildRow(item: CsvVaultExportItem): Record<CsvVaultHeader, string> {
  const p = item.payload ?? {}
  return {
    type: item.type,
    title: item.title ?? '',
    tags: serializeTags(item.tags),
    isFavorite: item.isFavorite ? 'true' : 'false',
    website: asString(p.website),
    url: asString(p.url),
    username: asString(p.username),
    password: asString(p.password),
    loginNotes: item.type === 'password_login' ? asString(p.notes) : '',
    noteBody: asString(p.noteBody),
    cardholderName: asString(p.cardholderName),
    cardNumber: asString(p.cardNumber),
    expiryMonth: asString(p.expiryMonth),
    expiryYear: asString(p.expiryYear),
    cvv: asString(p.cvv),
    billingNotes: asString(p.billingNotes),
    fullName: asString(p.fullName),
    idNumber: asString(p.idNumber),
    address: asString(p.address),
    identityNotes: item.type === 'identity' ? asString(p.notes) : ''
  }
}

export function vaultItemsToCsv(items: CsvVaultExportItem[]): string {
  const header = toCsvLine([...CSV_VAULT_HEADERS])
  const lines = items.map((item) => {
    const row = buildRow(item)
    return toCsvLine(CSV_VAULT_HEADERS.map((h) => row[h]))
  })
  return [header, ...lines].join('\n')
}

export function buildVaultCsvTemplate(): string {
  const examples: CsvVaultExportItem[] = [
    {
      type: 'password_login',
      title: 'Example Login',
      tags: ['example'],
      isFavorite: false,
      payload: {
        website: 'example.com',
        url: 'https://example.com',
        username: 'user@example.com',
        password: '',
        notes: ''
      }
    },
    {
      type: 'secure_note',
      title: 'Example Note',
      tags: ['example'],
      isFavorite: false,
      payload: { noteBody: 'Non-sensitive example note' }
    }
  ]
  return vaultItemsToCsv(examples)
}

const ALLOWED_TYPES: VaultItemType[] = ['password_login', 'secure_note', 'payment_card', 'identity']

function rowToImport(row: Record<string, string>): CsvVaultImportRow {
  const type = row.type as VaultItemType
  if (!ALLOWED_TYPES.includes(type)) throw new Error('Unsupported type')
  const title = (row.title ?? '').trim()
  if (!title) throw new Error('Title is required')

  const tags = normalizeTags(row.tags ?? '')
  const isFavorite = (row.isFavorite ?? '').toLowerCase() === 'true'

  let sensitivePayload: Record<string, unknown>
  switch (type) {
    case 'password_login':
      sensitivePayload = {
        website: row.website ?? '',
        url: row.url ?? '',
        username: row.username ?? '',
        password: row.password ?? '',
        notes: row.loginNotes ?? row.notes ?? ''
      }
      break
    case 'secure_note':
      sensitivePayload = { noteBody: row.noteBody ?? '' }
      break
    case 'payment_card':
      sensitivePayload = {
        subtype: 'payment_card',
        cardholderName: row.cardholderName ?? '',
        cardNumber: row.cardNumber ?? '',
        expiryMonth: row.expiryMonth ?? '',
        expiryYear: row.expiryYear ?? '',
        cvv: row.cvv ?? '',
        billingNotes: row.billingNotes ?? ''
      }
      break
    case 'identity':
      sensitivePayload = {
        subtype: 'identity',
        fullName: row.fullName ?? '',
        idNumber: row.idNumber ?? '',
        address: row.address ?? '',
        notes: row.identityNotes ?? row.notes ?? ''
      }
      break
    default:
      throw new Error('Unsupported type')
  }

  validatePayloadForType(type, sensitivePayload)
  return { type, title, tags, isFavorite, sensitivePayload }
}

export function parseVaultCsv(csvText: string): CsvVaultParseResult {
  const rows = parseCsv(csvText)
  if (rows.length === 0) return { totalRows: 0, validRows: [], invalidCount: 0, errors: [] }
  const header = rows[0].map((h) => h.trim())
  const index = new Map<string, number>()
  header.forEach((h, i) => index.set(h, i))

  const validRows: CsvVaultImportRow[] = []
  const errors: Array<{ row: number; message: string }> = []

  for (let i = 1; i < rows.length; i++) {
    const raw = rows[i]
    const rec: Record<string, string> = {}
    for (const h of CSV_VAULT_HEADERS) {
      const idx = index.get(h)
      rec[h] = idx !== undefined ? csvUnescapeCell(raw[idx] ?? '') : ''
    }
    if (index.get('notes') !== undefined && !rec.loginNotes && !rec.identityNotes) {
      rec.notes = csvUnescapeCell(raw[index.get('notes')!] ?? '')
    }
    try {
      validRows.push(rowToImport(rec))
    } catch {
      errors.push({ row: i + 1, message: 'Invalid row' })
    }
  }

  return { totalRows: rows.length - 1, validRows, invalidCount: errors.length, errors }
}

export function createCsvImportPreview(result: CsvVaultParseResult): {
  totalRows: number
  validCount: number
  invalidCount: number
} {
  return {
    totalRows: result.totalRows,
    validCount: result.validRows.length,
    invalidCount: result.invalidCount
  }
}
