import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { generatorGenerateRequestSchema } from '@shared/ipc/contracts'
import { PasswordGeneratorScreen } from '../../src/renderer/src/features/generator/PasswordGeneratorScreen'

describe('Password generator UI (P7-T2)', () => {
  it('renders length control, four charset toggles, generate action, and readonly output', () => {
    const html = renderToStaticMarkup(<PasswordGeneratorScreen />)
    expect(html).toContain('Generate password')
    expect(html).toContain('Password length')
    expect(html).toContain('Uppercase letters (A-Z)')
    expect(html).toContain('Lowercase letters (a-z)')
    expect(html).toContain('Numbers (0-9)')
    expect(html).toContain('Symbols (!@#$%...)')
    expect(html).toContain('Generate password')
    expect(html).toContain('Generated password')
    expect(html.toLowerCase()).toContain('readonly')
  })

  it('renders accessible labels and non-color-only helper/status content', () => {
    const html = renderToStaticMarkup(<PasswordGeneratorScreen />)
    expect(html).toContain('Select at least one character set.')
    expect(html).toContain('aria-live="polite"')
  })
})

describe('generator:generate IPC contract (P7-T2)', () => {
  it('accepts valid options and rejects invalid/impossible configs', () => {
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
})
