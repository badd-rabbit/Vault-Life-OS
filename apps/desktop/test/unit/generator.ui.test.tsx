import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { generatorCopyRequestSchema, generatorGenerateRequestSchema } from '@shared/ipc/contracts'
import { PasswordGeneratorScreen } from '../../src/renderer/src/features/generator/PasswordGeneratorScreen'

describe('Password generator UI (P7-T2/P7-T3)', () => {
  it('renders length control, four charset toggles, generate/copy actions, and readonly output', () => {
    const html = renderToStaticMarkup(<PasswordGeneratorScreen />)
    expect(html).toContain('Password length')
    expect(html).toContain('Uppercase letters (A-Z)')
    expect(html).toContain('Lowercase letters (a-z)')
    expect(html).toContain('Numbers (0-9)')
    expect(html).toContain('Symbols (!@#$%...)')
    expect(html).toContain('Generate password')
    expect(html).toContain('Copy')
    expect(html).toContain('Generated password')
    expect(html.toLowerCase()).toContain('readonly')
  })

  it('renders accessible labels, non-color-only status, and strength text', () => {
    const html = renderToStaticMarkup(<PasswordGeneratorScreen />)
    expect(html).toContain('Select at least one character set.')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('Strength: No password generated')
  })
})

describe('generator IPC contracts (P7-T2/P7-T3)', () => {
  it('generate accepts valid options and rejects invalid/impossible configs', () => {
    expect(
      generatorGenerateRequestSchema.safeParse({
        length: 16,
        uppercase: true,
        lowercase: true,
        numbers: true,
        symbols: true
      }).success
    ).toBe(true)

    expect(
      generatorGenerateRequestSchema.safeParse({
        length: 8,
        uppercase: true,
        lowercase: false,
        numbers: false,
        symbols: false
      }).success
    ).toBe(true)

    expect(
      generatorGenerateRequestSchema.safeParse({
        length: 128,
        uppercase: false,
        lowercase: true,
        numbers: false,
        symbols: false
      }).success
    ).toBe(true)

    expect(
      generatorGenerateRequestSchema.safeParse({
        length: 7,
        uppercase: true,
        lowercase: true,
        numbers: true,
        symbols: true
      }).success
    ).toBe(false)

    expect(
      generatorGenerateRequestSchema.safeParse({
        length: 16,
        uppercase: false,
        lowercase: false,
        numbers: false,
        symbols: false
      }).success
    ).toBe(false)
  })

  it('copy accepts valid password payload and rejects empty/oversized payload', () => {
    expect(generatorCopyRequestSchema.safeParse({ password: 'abc123' }).success).toBe(true)
    expect(generatorCopyRequestSchema.safeParse({ password: '' }).success).toBe(false)
    expect(generatorCopyRequestSchema.safeParse({ password: 'a'.repeat(257) }).success).toBe(false)
  })
})
