export const GENERATOR_PREFILL_STATE_KEY = 'generatorPrefill' as const

export type GeneratorPrefillCredentialType = 'password_login'

export interface GeneratorPrefillState {
  prefillGeneratedPassword: string
  prefillCredentialType: GeneratorPrefillCredentialType
}

export interface GeneratorPrefillPatch {
  password: string
  credentialType: GeneratorPrefillCredentialType
}

export function parseGeneratorPrefillState(state: unknown): GeneratorPrefillPatch | null {
  if (!state || typeof state !== 'object') return null
  const s = state as Record<string, unknown>
  if (s.prefillCredentialType !== 'password_login') return null
  if (typeof s.prefillGeneratedPassword !== 'string') return null
  const password = s.prefillGeneratedPassword
  if (password.trim().length === 0) return null
  return { password, credentialType: 'password_login' }
}
