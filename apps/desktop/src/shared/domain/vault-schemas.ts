import { z } from 'zod'

export const passwordLoginPayloadSchema = z
  .object({
    website: z.string().optional().default(''),
    url: z.string().optional().default(''),
    username: z.string().optional().default(''),
    password: z.string().optional().default(''),
    notes: z.string().optional().default('')
  })
  .strict()

export const secureNotePayloadSchema = z
  .object({
    noteBody: z.string().optional().default('')
  })
  .strict()

export const paymentCardPayloadSchema = z
  .object({
    subtype: z.literal('payment_card').default('payment_card'),
    cardholderName: z.string().optional().default(''),
    cardNumber: z.string().optional().default(''),
    expiryMonth: z.string().optional().default(''),
    expiryYear: z.string().optional().default(''),
    cvv: z.string().optional().default(''),
    billingNotes: z.string().optional().default('')
  })
  .strict()

export const identityPayloadSchema = z
  .object({
    subtype: z.literal('identity').default('identity'),
    fullName: z.string().optional().default(''),
    idNumber: z.string().optional().default(''),
    address: z.string().optional().default(''),
    notes: z.string().optional().default('')
  })
  .strict()

export const vaultPayloadSchemas = {
  password_login: passwordLoginPayloadSchema,
  secure_note: secureNotePayloadSchema,
  payment_card: paymentCardPayloadSchema,
  identity: identityPayloadSchema
} as const

export type VaultItemTypeKey = keyof typeof vaultPayloadSchemas

export const SENSITIVE_FIELD_ALLOWLIST: Record<VaultItemTypeKey, readonly string[]> = {
  password_login: ['password', 'notes'],
  secure_note: ['noteBody'],
  payment_card: ['cardNumber', 'expiryMonth', 'expiryYear', 'cvv', 'billingNotes'],
  identity: ['idNumber', 'address', 'notes']
}

export function validatePayloadForType(type: VaultItemTypeKey, payload: unknown) {
  return vaultPayloadSchemas[type].parse(payload)
}
