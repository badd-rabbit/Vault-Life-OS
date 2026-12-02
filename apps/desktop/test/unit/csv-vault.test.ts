import { describe, expect, it } from 'vitest'
import {
  CSV_VAULT_HEADERS,
  csvEscapeCell,
  vaultItemsToCsv,
  parseVaultCsv,
  buildVaultCsvTemplate
} from '../../src/main/services/csv/csv-vault'

describe('csv-vault (P7-T9 / D-026)', () => {
  it('escapes formula-injection cells', () => {
    expect(csvEscapeCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(csvEscapeCell('+cmd')).toBe("'+cmd")
    expect(csvEscapeCell('-1')).toBe("'-1")
    expect(csvEscapeCell('@evil')).toBe("'@evil")
    expect(csvEscapeCell('normal')).toBe('normal')
  })

  it('exports vault items to CSV with headers and formula-safe values', () => {
    const csv = vaultItemsToCsv([
      {
        type: 'password_login',
        title: 'Example',
        tags: ['work'],
        isFavorite: false,
        payload: {
          website: 'example.com',
          url: 'https://example.com',
          username: 'u',
          password: 'p',
          notes: '=HYPERLINK("x")'
        }
      }
    ])
    expect(csv.split('\n')[0]).toContain('type,title')
    expect(csv).toContain("'=HYPERLINK(\"\"x\"\")")
    expect(csv).not.toContain('=HYPERLINK("x"),')
  })

  it('builds non-sensitive template', () => {
    const tpl = buildVaultCsvTemplate()
    expect(tpl).toContain(CSV_VAULT_HEADERS.join(','))
    expect(tpl.toLowerCase()).toContain('password_login')
    expect(tpl).not.toContain('correct horse')
  })

  it('parses valid CSV rows and reports counts-only dry run shape', () => {
    const csv = buildVaultCsvTemplate()
    const result = parseVaultCsv(csv)
    expect(result.totalRows).toBeGreaterThan(0)
    expect(result.validRows.length).toBeGreaterThan(0)
    expect(result.invalidCount).toBe(0)
  })
})
