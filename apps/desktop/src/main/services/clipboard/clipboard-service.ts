import { createRequire } from 'node:module'

export interface ClipboardAdapter {
  writeText(text: string): void | Promise<void>
  readText(): string | Promise<string>
  clear(): void | Promise<void>
}

function getDefaultClipboard(): ClipboardAdapter {
  const require = createRequire(import.meta.url)
  const { clipboard } = require('electron') as typeof import('electron')
  return {
    writeText: (text) => clipboard.writeText(text),
    readText: () => clipboard.readText(),
    clear: () => clipboard.clear()
  }
}

const DEFAULT_CLIPBOARD_CLEAR_MS = 30_000
const MIN_CLIPBOARD_CLEAR_MS = 1_000
const MAX_CLIPBOARD_CLEAR_MS = 120_000

function normalizeClipboardTimeoutMs(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_CLIPBOARD_CLEAR_MS
  const ms = Math.round(value)
  if (ms < MIN_CLIPBOARD_CLEAR_MS || ms > MAX_CLIPBOARD_CLEAR_MS) return DEFAULT_CLIPBOARD_CLEAR_MS
  return ms
}

export class ClipboardService {
  private clearTimer: NodeJS.Timeout | null = null
  private lastValue: string | null = null
  private readonly clipboard: ClipboardAdapter
  private defaultTimeoutMs = DEFAULT_CLIPBOARD_CLEAR_MS

  constructor(adapter?: ClipboardAdapter) {
    this.clipboard = adapter ?? getDefaultClipboard()
  }

  setDefaultTimeoutMs(timeoutMs: number): void {
    this.defaultTimeoutMs = normalizeClipboardTimeoutMs(timeoutMs)
  }

  getDefaultTimeoutMs(): number {
    return this.defaultTimeoutMs
  }

  async copyWithAutoClear(value: string, timeoutMs = this.defaultTimeoutMs): Promise<void> {
    const effectiveTimeoutMs = normalizeClipboardTimeoutMs(timeoutMs)
    await this.clipboard.writeText(value)
    this.lastValue = value
    if (this.clearTimer) clearTimeout(this.clearTimer)
    this.clearTimer = setTimeout(() => {
      void (async () => {
        try {
          if (this.lastValue !== null && (await this.clipboard.readText()) === this.lastValue) {
            await this.clipboard.clear()
          }
        } finally {
          this.lastValue = null
          this.clearTimer = null
        }
      })()
    }, effectiveTimeoutMs)
  }

  dispose(): void {
    if (this.clearTimer) clearTimeout(this.clearTimer)
    this.clearTimer = null
    this.lastValue = null
  }
}
