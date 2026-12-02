import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CsvImportExportService, CSV_MAX_BYTES, CSV_MAX_ROWS } from '../../src/main/services/csv/csv-import-export-service'
import type { VaultItemType } from '../../src/shared/domain/vault'

type TestVaultItem = {
  id: string
  type: VaultItemType
  title: string
  tags: string[]
  isFavorite: boolean
  sensitivePayload: Record<string, unknown>
}

function mkService(overrides?: Partial<{ items: TestVaultItem[] }>) {
  const items = overrides?.items ?? []
  const vault = {
    list: vi.fn(async () => items.map((i) => ({ id: i.id }))),
    getDecryptedForExport: vi.fn(async (id: string) => items.find((i) => i.id === id) ?? null),
    create: vi.fn(async (input: Record<string, unknown>) => ({ id: 'new-id', ...input }))
  }
  const activity = { append: vi.fn(async () => null) }
  const svc = new CsvImportExportService({
    vault: vault as unknown as ConstructorParameters<typeof CsvImportExportService>[0]['vault'],
    activity: activity as unknown as ConstructorParameters<typeof CsvImportExportService>[0]['activity']
  })
  return { svc, vault, activity }
}

const tmpDirs: string[] = []
function mkTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlos-csv-'))
  tmpDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('CsvImportExportService (P7-T9 / D-026)', () => {
  it('exports plaintext CSV formula-safe and audits metadata only', async () => {
    const dir = mkTmp()
    const filePath = path.join(dir, 'out.csv')
    const { svc, activity } = mkService({
      items: [
        {
          id: '1',
          type: 'password_login',
          title: 'Example',
          tags: [],
          isFavorite: false,
          sensitivePayload: { website: 'x', url: 'https://x', username: 'u', password: 'p', notes: '=2+2' }
        }
      ]
    })

    const res = await svc.exportPlaintextToFile({ filePath })
    expect(res.ok).toBe(true)
    expect(res.itemCount).toBe(1)
    const csv = fs.readFileSync(filePath, 'utf8')
    expect(csv).toContain("'=2+2")
    expect(csv).not.toContain(',=2+2')

    expect(activity.append).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'export',
        result: 'success',
        metadata: expect.objectContaining({ format: 'csv_plaintext', encrypted: false, itemCount: 1 })
      })
    )
    const auditMeta = (activity.append.mock.calls[0][0] as { metadata?: Record<string, unknown> }).metadata
    expect(JSON.stringify(auditMeta)).not.toContain('password')
    expect(JSON.stringify(auditMeta)).not.toContain('/tmp')
  })

  it('template is non-sensitive', () => {
    const { svc } = mkService()
    const tpl = svc.getTemplateCsv()
    expect(tpl).toContain('type,title')
    expect(tpl.toLowerCase()).not.toContain('correct horse')
    expect(tpl).not.toContain('BEGIN')
  })

  it('rejects oversized CSV and invalid extension', async () => {
    const dir = mkTmp()
    const bigPath = path.join(dir, 'big.csv')
    fs.writeFileSync(bigPath, 'a'.repeat(CSV_MAX_BYTES + 1), 'utf8')
    const { svc } = mkService()
    await expect(svc.previewImportFile(bigPath)).rejects.toThrow('CSV_IMPORT_TOO_LARGE')

    const txtPath = path.join(dir, 'bad.txt')
    fs.writeFileSync(txtPath, 'type,title\npassword_login,x\n', 'utf8')
    await expect(svc.previewImportFile(txtPath)).rejects.toThrow('CSV_IMPORT_INVALID_TYPE')
  })

  it('rejects too many rows', async () => {
    const dir = mkTmp()
    const p = path.join(dir, 'rows.csv')
    const header =
      'type,title,tags,isFavorite,website,url,username,password,loginNotes,noteBody,cardholderName,cardNumber,expiryMonth,expiryYear,cvv,billingNotes,fullName,idNumber,address,identityNotes'
    const row = 'password_login,Title,,false,a,b,c,d,e,,,,,,,,,,,'
    const lines = [header]
    for (let i = 0; i < CSV_MAX_ROWS + 1; i++) lines.push(row)
    fs.writeFileSync(p, lines.join('\n'), 'utf8')
    const { svc } = mkService()
    await expect(svc.previewImportFile(p)).rejects.toThrow('CSV_IMPORT_TOO_MANY_ROWS')
  })

  it('dry-run preview returns counts only and commit imports as new IDs (no overwrite)', async () => {
    const dir = mkTmp()
    const p = path.join(dir, 'in.csv')
    const csv = [
      'type,title,tags,isFavorite,website,url,username,password,loginNotes,noteBody,cardholderName,cardNumber,expiryMonth,expiryYear,cvv,billingNotes,fullName,idNumber,address,identityNotes',
      'password_login,Login 1,work,false,example.com,https://example.com,u,p,notes,,,,,,,,,,,',
      'secure_note,Note 1,,false,,,,,,Body,,,,,,,,,,',
      'bogus,Nope,,false,,,,,,,,,,,,,,,,'
    ].join('\n')
    fs.writeFileSync(p, csv, 'utf8')
    const { svc, vault, activity } = mkService()

    const preview = await svc.previewImportFile(p)
    expect(preview.ok).toBe(true)
    expect(preview.totalRows).toBe(3)
    expect(preview.validCount).toBe(2)
    expect(preview.invalidCount).toBe(1)
    expect(Object.keys(preview).sort()).toEqual(['importId', 'invalidCount', 'ok', 'totalRows', 'validCount'].sort())
    expect(vault.create).not.toHaveBeenCalled()

    const commit = await svc.commitImport(preview.importId)
    expect(commit).toEqual({ ok: true, importedCount: 2, skippedInvalidCount: 1 })
    expect(vault.create).toHaveBeenCalledTimes(2)
    expect(vault.create).not.toHaveBeenCalledWith(expect.objectContaining({ id: expect.anything() }))

    for (const call of activity.append.mock.calls) {
      const input = call[0] as { eventType: string; metadata?: Record<string, unknown> }
      expect(input.eventType).toMatch(/^(import|export)$/)
      expect(JSON.stringify(input.metadata ?? {})).not.toContain('password')
      expect(JSON.stringify(input.metadata ?? {})).not.toContain('Login 1')
      expect(JSON.stringify(input.metadata ?? {})).not.toContain('/tmp')
    }
  })
})
