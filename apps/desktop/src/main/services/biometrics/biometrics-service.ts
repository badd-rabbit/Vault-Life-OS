import fs from 'node:fs'
import path from 'node:path'
import type { BiometricCapability, BiometricEnrollmentStatus, BiometricPlatform } from './types'
import { getWindowsHelloAvailability } from './windows-hello'

export interface BiometricDeps {
  platform: NodeJS.Platform
  isEncryptionAvailable: () => boolean
  encryptString: (plainText: string) => Buffer
  decryptString: (encrypted: Buffer) => string
  canPromptTouchID?: () => boolean
  promptTouchID?: (reason: string) => Promise<void>
}

interface StoredBiometricKey {
  version: 1
  encryptedVekB64: string
  createdAt: string
  updatedAt: string
}

export class BiometricsService {
  private readonly keyPath: string
  private readonly deps: BiometricDeps

  constructor(options: { keyPath: string; deps: BiometricDeps }) {
    this.keyPath = options.keyPath
    this.deps = options.deps
  }

  getPlatform(): BiometricPlatform {
    if (this.deps.platform === 'darwin') return 'macos'
    if (this.deps.platform === 'win32') return 'windows'
    if (this.deps.platform === 'linux') return 'linux'
    return 'unknown'
  }

  getCapability(): BiometricCapability {
    const platform = this.getPlatform()

    // D-014: Linux biometric disabled in v1; master-password fallback only.
    if (platform === 'linux') {
      return { supported: false, platform, reason: 'Biometric unlock is not supported on Linux in v1. Use master password.' }
    }

    if (platform === 'unknown') {
      return { supported: false, platform, reason: 'Unsupported platform.' }
    }

    if (!this.deps.isEncryptionAvailable()) {
      return { supported: false, platform, reason: 'OS secure storage is unavailable.' }
    }

    if (platform === 'macos') {
      const canPrompt = this.deps.canPromptTouchID?.() ?? false
      if (!canPrompt) {
        return { supported: false, platform, reason: 'Touch ID is not available on this device.' }
      }
      return { supported: true, platform }
    }

    if (platform === 'windows') {
      // D-017: prefer Electron built-in APIs first. Windows Hello prompt integration
      // may require additional platform verification; capability is reported conservatively.
      // This service exposes the abstraction; platform-specific prompt implementation must be
      // validated on Windows. For now, mark supported only when secure storage is available
      // and a prompt implementation is provided.
      if (!this.deps.promptTouchID) {
        return { supported: false, platform, reason: 'Windows Hello prompt integration is not configured.' }
      }
      return { supported: true, platform }
    }

    return { supported: false, platform, reason: 'Biometric unlock is not supported.' }
  }

  async getEnrollmentStatus(): Promise<BiometricEnrollmentStatus> {
    const capability = this.getCapability()
    let supported = capability.supported
    let reason = capability.reason

    if (capability.platform === 'windows' && supported) {
      const availability = await getWindowsHelloAvailability()
      if (availability === 'Available') {
        // supported stays true
      } else if (availability === 'NotConfiguredForUser') {
        supported = false
        reason = 'Windows Hello is not configured for this user.'
      } else if (availability === 'DeviceNotPresent') {
        supported = false
        reason = 'Windows Hello is not available on this device.'
      } else if (availability === 'DisabledByPolicy') {
        supported = false
        reason = 'Windows Hello is disabled by policy.'
      } else if (availability === 'DeviceBusy') {
        // Keep supported; prompt may succeed after retry.
        reason = 'Windows Hello device is busy. Try again.'
      } else {
        // Unknown/check failed - be lenient so user can attempt prompt; actual prompt will report clear error.
        reason = 'Windows Hello availability could not be confirmed. You can still try biometric unlock.'
      }
    }

    return {
      supported,
      enrolled: this.isEnrolled(),
      platform: capability.platform,
      reason
    }
  }

  isEnrolled(): boolean {
    return fs.existsSync(this.keyPath)
  }

  async enroll(vek: Buffer): Promise<void> {
    const capability = this.getCapability()
    if (!capability.supported) {
      throw new Error(capability.reason || 'Biometric unlock is not supported')
    }
    if (!vek || vek.length !== 32) {
      throw new Error('Invalid vault key')
    }

    await this.prompt('Confirm your identity to enable biometrics')

    const encrypted = this.deps.encryptString(vek.toString('base64'))
    const now = new Date().toISOString()
    const payload: StoredBiometricKey = {
      version: 1,
      encryptedVekB64: encrypted.toString('base64'),
      createdAt: this.isEnrolled() ? this.readStored().createdAt : now,
      updatedAt: now
    }
    fs.mkdirSync(path.dirname(this.keyPath), { recursive: true })
    fs.writeFileSync(this.keyPath, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 })
  }

  disable(): void {
    if (fs.existsSync(this.keyPath)) {
      fs.rmSync(this.keyPath, { force: true })
    }
  }

  async prompt(reason: string): Promise<void> {
    const capability = this.getCapability()
    if (!capability.supported) throw new Error(capability.reason || 'Biometric unlock is not supported')
    if (!this.deps.promptTouchID) throw new Error('Biometric prompt is not available')
    await this.deps.promptTouchID(reason)
  }

  async unlockVekWithBiometric(reason: string): Promise<Buffer> {
    const capability = this.getCapability()
    if (!capability.supported) throw new Error(capability.reason || 'Biometric unlock is not supported')
    if (!this.isEnrolled()) throw new Error('Biometric unlock is not enrolled')

    await this.prompt(reason)

    const stored = this.readStored()
    const encrypted = Buffer.from(stored.encryptedVekB64, 'base64')
    const decryptedB64 = this.deps.decryptString(encrypted)
    const vek = Buffer.from(decryptedB64, 'base64')
    if (vek.length !== 32) {
      vek.fill(0)
      throw new Error('Invalid stored biometric key material')
    }
    return vek
  }

  private readStored(): StoredBiometricKey {
    const raw = fs.readFileSync(this.keyPath, 'utf8')
    const parsed = JSON.parse(raw) as StoredBiometricKey
    if (parsed?.version !== 1 || typeof parsed.encryptedVekB64 !== 'string') {
      throw new Error('Invalid biometric key material')
    }
    return parsed
  }
}
