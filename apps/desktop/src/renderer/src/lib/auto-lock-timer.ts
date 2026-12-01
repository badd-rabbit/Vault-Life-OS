export class AutoLockTimer {
  private timeoutMs: number
  private readonly onTimeout: () => void
  private handle: ReturnType<typeof setTimeout> | null = null

  constructor(timeoutMs: number, onTimeout: () => void) {
    this.timeoutMs = timeoutMs
    this.onTimeout = onTimeout
  }

  start(): void {
    if (this.handle !== null) return
    this.schedule()
  }

  stop(): void {
    if (this.handle !== null) {
      clearTimeout(this.handle)
      this.handle = null
    }
  }

  recordActivity(): void {
    if (this.handle === null) return
    this.stop()
    this.schedule()
  }

  updateTimeoutMs(timeoutMs: number): void {
    this.timeoutMs = timeoutMs
    if (this.handle !== null) {
      this.stop()
      this.schedule()
    }
  }

  private schedule(): void {
    this.handle = setTimeout(() => {
      this.handle = null
      this.onTimeout()
    }, this.timeoutMs)
  }
}