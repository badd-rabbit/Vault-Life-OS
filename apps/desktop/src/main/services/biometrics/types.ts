export type BiometricPlatform = 'macos' | 'windows' | 'linux' | 'unknown'

export interface BiometricCapability {
  supported: boolean
  platform: BiometricPlatform
  reason?: string
}

export interface BiometricEnrollmentStatus {
  supported: boolean
  enrolled: boolean
  platform: BiometricPlatform
  reason?: string
}
