export type PasswordStrengthLabel = 'Too weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong'

export interface PasswordStrength {
  label: PasswordStrengthLabel
  score: number // 0-4
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return { label: 'Too weak', score: 0 }

  const length = password.length
  const hasLower = /[a-z]/.test(password)
  const hasUpper = /[A-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasSymbol = /[^A-Za-z0-9]/.test(password)
  const variety = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length

  let score = 0
  if (length >= 8) score += 1
  if (length >= 12) score += 1
  if (length >= 16) score += 1
  if (variety >= 3) score += 1
  if (variety === 4 && length >= 12) score += 1

  // Penalize very short or low-variety passwords
  if (length < 8 || variety <= 1) score = Math.min(score, 1)
  if (length < 4) score = 0

  const clamped = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthLabel> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong'
  }
  return { label: labels[clamped], score: clamped }
}
