import { describe, expect, it } from 'vitest'
import { IPC_CHANNELS } from '../../src/shared/ipc/channels'
import { appVersionResponseSchema, emptyRequestSchema } from '../../src/shared/ipc/contracts'

describe('scaffold smoke', () => {
  it('has app version IPC channel', () => {
    expect(IPC_CHANNELS.app.version).toBe('app:version')
  })

  it('validates app version response contract', () => {
    const result = appVersionResponseSchema.parse({ version: '0.1.0' })
    expect(result.version).toBe('0.1.0')
  })

  it('accepts empty/void request for version channel', () => {
    expect(emptyRequestSchema.parse(undefined)).toBeUndefined()
  })

  it('rejects invalid version payload', () => {
    expect(() => appVersionResponseSchema.parse({ version: '' })).toThrow()
  })
})
