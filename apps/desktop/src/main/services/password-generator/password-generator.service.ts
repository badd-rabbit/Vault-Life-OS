import { randomInt } from 'node:crypto'

export interface PasswordGeneratorOptions {
  length: number
  uppercase: boolean
  lowercase: boolean
  numbers: boolean
  symbols: boolean
}

export interface PasswordGeneratorResult {
  password: string
}

const CHARSETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?'
} as const

const MIN_LENGTH = 8
const MAX_LENGTH = 128

export class PasswordGeneratorService {
  generate(options: PasswordGeneratorOptions): PasswordGeneratorResult {
    this.validate(options)

    const enabledSets = this.getEnabledSets(options)
    const combined = enabledSets.join('')
    const chars: string[] = []

    // Q3=A: guarantee at least one character from each enabled set when feasible.
    if (options.length >= enabledSets.length) {
      for (const set of enabledSets) {
        chars.push(this.pick(set))
      }
    }

    while (chars.length < options.length) {
      chars.push(this.pick(combined))
    }

    this.shuffle(chars)
    return { password: chars.join('') }
  }

  private validate(options: PasswordGeneratorOptions): void {
    if (!Number.isInteger(options.length) || options.length < MIN_LENGTH || options.length > MAX_LENGTH) {
      throw new Error(`Password length must be an integer between ${MIN_LENGTH} and ${MAX_LENGTH}`)
    }
    if (!options.uppercase && !options.lowercase && !options.numbers && !options.symbols) {
      throw new Error('At least one character set must be enabled')
    }
  }

  private getEnabledSets(options: PasswordGeneratorOptions): string[] {
    const sets: string[] = []
    if (options.uppercase) sets.push(CHARSETS.uppercase)
    if (options.lowercase) sets.push(CHARSETS.lowercase)
    if (options.numbers) sets.push(CHARSETS.numbers)
    if (options.symbols) sets.push(CHARSETS.symbols)
    return sets
  }

  private pick(charset: string): string {
    return charset[randomInt(0, charset.length)]
  }

  private shuffle(chars: string[]): void {
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1)
      ;[chars[i], chars[j]] = [chars[j], chars[i]]
    }
  }
}
