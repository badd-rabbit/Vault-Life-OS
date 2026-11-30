import { afterEach, describe, expect, it, vi } from 'vitest'
import { PasswordGeneratorService } from '../../src/main/services/password-generator/password-generator.service'

const LOWER = 'abcdefghijklmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const NUMBERS = '0123456789'
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?'

function charsInSet(password: string, set: string): boolean {
  return [...password].every((c) => set.includes(c))
}

function hasFromSet(password: string, set: string): boolean {
  return [...password].some((c) => set.includes(c))
}

describe('PasswordGeneratorService (P7-T1)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('generates password with requested length using CSPRNG (no Math.random)', () => {
    const randomSpy = vi.spyOn(Math, 'random')
    const svc = new PasswordGeneratorService()

    const { password } = svc.generate({
      length: 24,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true
    })

    expect(password).toHaveLength(24)
    expect(randomSpy).not.toHaveBeenCalled()
  })

  it('validates length bounds and integer requirement', () => {
    const svc = new PasswordGeneratorService()
    expect(() =>
      svc.generate({ length: 7, uppercase: true, lowercase: true, numbers: true, symbols: true })
    ).toThrow()
    expect(() =>
      svc.generate({ length: 129, uppercase: true, lowercase: true, numbers: true, symbols: true })
    ).toThrow()
    expect(() =>
      svc.generate({ length: 16.5, uppercase: true, lowercase: true, numbers: true, symbols: true })
    ).toThrow()

    expect(svc.generate({ length: 8, uppercase: true, lowercase: true, numbers: false, symbols: false }).password).toHaveLength(8)
    expect(svc.generate({ length: 128, uppercase: true, lowercase: true, numbers: true, symbols: true }).password).toHaveLength(128)
  })

  it('respects charset toggles', () => {
    const svc = new PasswordGeneratorService()

    const lowerOnly = svc.generate({ length: 32, uppercase: false, lowercase: true, numbers: false, symbols: false }).password
    expect(charsInSet(lowerOnly, LOWER)).toBe(true)

    const upperOnly = svc.generate({ length: 32, uppercase: true, lowercase: false, numbers: false, symbols: false }).password
    expect(charsInSet(upperOnly, UPPER)).toBe(true)

    const numbersOnly = svc.generate({ length: 32, uppercase: false, lowercase: false, numbers: true, symbols: false }).password
    expect(charsInSet(numbersOnly, NUMBERS)).toBe(true)

    const symbolsOnly = svc.generate({ length: 32, uppercase: false, lowercase: false, numbers: false, symbols: true }).password
    expect(charsInSet(symbolsOnly, SYMBOLS)).toBe(true)

    const mixed = svc.generate({ length: 64, uppercase: true, lowercase: true, numbers: false, symbols: false }).password
    expect(charsInSet(mixed, LOWER + UPPER)).toBe(true)
  })

  it('rejects impossible config when all charsets disabled', () => {
    const svc = new PasswordGeneratorService()
    expect(() =>
      svc.generate({ length: 16, uppercase: false, lowercase: false, numbers: false, symbols: false })
    ).toThrow(/at least one|charset|character set/i)
  })

  it('guarantees at least one char from each enabled set when feasible (Q3=A)', () => {
    const svc = new PasswordGeneratorService()
    for (let i = 0; i < 25; i++) {
      const { password } = svc.generate({ length: 16, uppercase: true, lowercase: true, numbers: true, symbols: true })
      expect(hasFromSet(password, LOWER)).toBe(true)
      expect(hasFromSet(password, UPPER)).toBe(true)
      expect(hasFromSet(password, NUMBERS)).toBe(true)
      expect(hasFromSet(password, SYMBOLS)).toBe(true)
    }
  })

  it('generates non-identical passwords on repeated calls (sanity)', () => {
    const svc = new PasswordGeneratorService()
    const results = new Set<string>()
    for (let i = 0; i < 20; i++) {
      results.add(svc.generate({ length: 16, uppercase: true, lowercase: true, numbers: true, symbols: true }).password)
    }
    expect(results.size).toBeGreaterThan(1)
  })
})
