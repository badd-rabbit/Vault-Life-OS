import { createRequire } from 'node:module'

export interface ClipboardAdapter {
  writeText(text: string): void
  readText(): string
  clear(): void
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

export class ClipboardService {
  private clearTimer: NodeJS.Timeout | null = null
  private lastValue: string | null = null
  private readonly clipboard: ClipboardAdapter

  constructor(adapter?: ClipboardAdapter) {
    this.clipboard = adapter ?? getDefaultClipboard()
  }

  copyWithAutoClear(value: string, timeoutMs = 30_000): void {
    this.clipboard.writeText(value)
    this.lastValue = value
    if (this.clearTimer) clearTimeout(this.clearTimer)
    this.clearTimer = setTimeout(() => {
      try {
        if (this.lastValue !== null && this.clipboard.readText() === this.lastValue) {
          this.clipboard.clear()
        }
      } finally {
        this.lastValue = null
        this.clearTimer = null
      }
    }, timeoutMs)
  }

  dispose(): void {
    if (this.clearTimer) clearTimeout(this.clearTimer)
    this.clearTimer = null
    this.lastValue = null
  }
}
