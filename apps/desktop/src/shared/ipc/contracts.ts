import { z } from 'zod'
import { VAULT_ITEM_TYPES } from '../domain/vault'
import {
  identityPayloadSchema,
  passwordLoginPayloadSchema,
  paymentCardPayloadSchema,
  secureNotePayloadSchema
} from '../domain/vault-schemas'
import { APP_SETTING_KEYS } from '../domain/settings-registry'
import { SEARCH_MODULES } from '../domain/search'
import { taskPayloadSchema, taskPrioritySchema, taskStatusSchema } from '../domain/task-schemas'
import { incomePayloadSchema, incomeRecordDateSchema } from '../domain/income-schemas'
import { AUDIT_EVENT_TYPES } from '../domain/audit'

export const emptyRequestSchema = z.void().optional()

export const appVersionResponseSchema = z.object({
  version: z.string().min(1)
})

export type AppVersionResponse = z.infer<typeof appVersionResponseSchema>

export const ipcErrorSchema = z.object({
  code: z.string(),
  message: z.string()
})

export type IpcError = z.infer<typeof ipcErrorSchema>

export const authStatusResponseSchema = z.object({
  initialized: z.boolean(),
  unlocked: z.boolean()
})
export type AuthStatusResponse = z.infer<typeof authStatusResponseSchema>

export const authSetupRequestSchema = z.object({
  masterPassword: z.string().min(8)
})
export const authUnlockRequestSchema = z.object({
  masterPassword: z.string().min(1)
})
export const authReauthRequestSchema = z.object({
  masterPassword: z.string().min(1)
})
export const authChangeMasterPasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newMasterPassword: z.string().min(8)
})
export type AuthChangeMasterPasswordRequest = z.infer<typeof authChangeMasterPasswordRequestSchema>
export const authReauthStatusResponseSchema = z.object({
  recent: z.boolean(),
  windowMs: z.number().int().positive()
})
export type AuthReauthStatusResponse = z.infer<typeof authReauthStatusResponseSchema>
export const authOkResponseSchema = z.object({ ok: z.boolean() })

export const authBiometricStatusResponseSchema = z.object({
  supported: z.boolean(),
  enrolled: z.boolean(),
  platform: z.enum(['macos', 'windows', 'linux', 'unknown']),
  reason: z.string().optional()
})
export type AuthBiometricStatusResponse = z.infer<typeof authBiometricStatusResponseSchema>

export const authRecoveryStatusResponseSchema = z.object({
  configured: z.boolean(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable()
})
export type AuthRecoveryStatusResponse = z.infer<typeof authRecoveryStatusResponseSchema>

export const authRecoveryGenerateResponseSchema = z.object({
  recoveryCode: z.string().min(1)
})
export type AuthRecoveryGenerateResponse = z.infer<typeof authRecoveryGenerateResponseSchema>

export const authRecoveryUseRequestSchema = z.object({
  recoveryCode: z.string().min(1),
  newMasterPassword: z.string().min(8)
})
export type AuthRecoveryUseRequest = z.infer<typeof authRecoveryUseRequestSchema>

export const authResetVaultRequestSchema = z.object({
  confirmation: z.literal('RESET VAULT'),
  acknowledgeIrreversible: z.literal(true)
})
export type AuthResetVaultRequest = z.infer<typeof authResetVaultRequestSchema>

export const vaultItemTypeSchema = z.enum(VAULT_ITEM_TYPES)

const vaultTagSchema = z.string().trim().min(1).max(32)
const vaultTagsSchema = z.array(vaultTagSchema).max(20)
const vaultFolderIdSchema = z.string().uuid().nullable()

export const vaultItemSummarySchema = z.object({
  id: z.string(),
  type: vaultItemTypeSchema,
  title: z.string(),
  tags: z.array(z.string()),
  folderId: vaultFolderIdSchema,
  isFavorite: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
  maskedPreview: z.string().optional()
})

export const vaultItemDetailSchema = vaultItemSummarySchema.extend({
  payloadVersion: z.number().int(),
  safeMetadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
})

export type VaultItemSummaryDto = z.infer<typeof vaultItemSummarySchema>
export type VaultItemDetailDto = z.infer<typeof vaultItemDetailSchema>

export const vaultListRequestSchema = z.object({
  type: vaultItemTypeSchema.optional(),
  search: z.string().optional(),
  folderId: vaultFolderIdSchema.optional(),
  favoriteOnly: z.boolean().optional()
}).optional()

export const vaultListResponseSchema = z.array(vaultItemSummarySchema)

export const vaultGetRequestSchema = z.object({ id: z.string().min(1) })
export const vaultGetResponseSchema = vaultItemDetailSchema.nullable()

const vaultCreateBaseSchema = z.object({
  title: z.string().min(1),
  tags: vaultTagsSchema.optional(),
  folderId: vaultFolderIdSchema.optional(),
  isFavorite: z.boolean().optional()
})

export const vaultCreateRequestSchema = z.discriminatedUnion('type', [
  vaultCreateBaseSchema.extend({ type: z.literal('password_login'), sensitivePayload: passwordLoginPayloadSchema }),
  vaultCreateBaseSchema.extend({ type: z.literal('secure_note'), sensitivePayload: secureNotePayloadSchema }),
  vaultCreateBaseSchema.extend({ type: z.literal('payment_card'), sensitivePayload: paymentCardPayloadSchema }),
  vaultCreateBaseSchema.extend({ type: z.literal('identity'), sensitivePayload: identityPayloadSchema })
])
export const vaultCreateResponseSchema = vaultItemDetailSchema

export const vaultUpdateRequestSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  tags: vaultTagsSchema.optional(),
  folderId: vaultFolderIdSchema.optional(),
  isFavorite: z.boolean().optional(),
  sensitivePayload: z.record(z.string(), z.unknown()).optional()
})
export const vaultUpdateResponseSchema = vaultItemDetailSchema

export const vaultGetForEditRequestSchema = z.object({ id: z.string().min(1) })
export const vaultGetForEditResponseSchema = z.object({
  id: z.string(),
  type: vaultItemTypeSchema,
  title: z.string(),
  sensitivePayload: z.record(z.string(), z.unknown())
})
export type VaultGetForEditResponse = z.infer<typeof vaultGetForEditResponseSchema>

export const vaultDeleteRequestSchema = z.object({ id: z.string().min(1) })
export const vaultDeleteResponseSchema = z.object({ ok: z.boolean() })

export const vaultSensitiveFieldRequestSchema = z.object({
  id: z.string().min(1),
  fieldKey: z.string().min(1)
})
export const vaultRevealFieldResponseSchema = z.object({
  value: z.string().nullable()
})
export const vaultCopyFieldResponseSchema = z.object({
  ok: z.boolean()
})

export const vaultSetFavoriteRequestSchema = z.object({
  id: z.string().min(1),
  isFavorite: z.boolean()
})
export const vaultSetFavoriteResponseSchema = vaultItemDetailSchema

export const vaultSetFolderRequestSchema = z.object({
  id: z.string().min(1),
  folderId: vaultFolderIdSchema
})
export const vaultSetFolderResponseSchema = vaultItemDetailSchema

export const vaultDuplicateRequestSchema = z.object({
  id: z.string().min(1)
})
export const vaultDuplicateResponseSchema = vaultItemDetailSchema
export type VaultDuplicateResponse = z.infer<typeof vaultDuplicateResponseSchema>

export const folderKindSchema = z.enum(['password', 'note'])
export const folderListRequestSchema = z
  .object({
    kind: folderKindSchema.optional()
  })
  .optional()
export const folderListItemSchema = z.object({
  id: z.string(),
  kind: folderKindSchema,
  isFavorite: z.boolean(),
  colorToken: z.string().nullable(),
  displayName: z.string()
})
export const folderListResponseSchema = z.array(folderListItemSchema)
export type FolderListItemDto = z.infer<typeof folderListItemSchema>
export type FolderListResponse = z.infer<typeof folderListResponseSchema>

export const folderPayloadSchema = z.object({
  displayName: z.string().min(1).max(80),
  description: z.string().max(280).optional()
})
export const folderDtoSchema = folderListItemSchema.extend({
  description: z.string().optional()
})
export type FolderDto = z.infer<typeof folderDtoSchema>

export const folderCreateRequestSchema = z.object({
  kind: folderKindSchema,
  isFavorite: z.boolean().optional(),
  colorToken: z.string().min(1).max(24).nullable().optional(),
  payload: folderPayloadSchema
})
export const folderCreateResponseSchema = folderDtoSchema

export const folderUpdateRequestSchema = z.object({
  id: z.string().min(1),
  kind: folderKindSchema.optional(),
  isFavorite: z.boolean().optional(),
  colorToken: z.string().min(1).max(24).nullable().optional(),
  payload: folderPayloadSchema.optional()
})
export const folderUpdateResponseSchema = folderDtoSchema

export const folderDeleteRequestSchema = z.object({ id: z.string().min(1) })
export const folderDeleteResponseSchema = z.object({ ok: z.boolean() })

export const folderSetFavoriteRequestSchema = z.object({ id: z.string().min(1), isFavorite: z.boolean() })
export const folderSetFavoriteResponseSchema = folderDtoSchema

export const taskDtoSchema = z.object({
  id: z.string(),
  status: taskStatusSchema,
  priority: taskPrioritySchema.nullable(),
  dueAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  isFavorite: z.boolean(),
  payloadVersion: z.number().int(),
  payload: taskPayloadSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable()
})
export type TaskDto = z.infer<typeof taskDtoSchema>

export const taskListRequestSchema = z
  .object({
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueFrom: z.string().optional(),
    dueTo: z.string().optional(),
    favoriteOnly: z.boolean().optional(),
    includeDeleted: z.boolean().optional()
  })
  .optional()
export const taskListResponseSchema = z.array(taskDtoSchema)

export const taskGetRequestSchema = z.object({ id: z.string().min(1) })
export const taskGetResponseSchema = taskDtoSchema.nullable()

const isoDateTimeSchema = z.string().datetime({ offset: true }).or(z.string().datetime())

export const taskCreateRequestSchema = z.object({
  status: taskStatusSchema.default('todo'),
  priority: taskPrioritySchema.nullable().optional(),
  dueAt: isoDateTimeSchema.nullable().optional(),
  completedAt: isoDateTimeSchema.nullable().optional(),
  isFavorite: z.boolean().optional(),
  payload: taskPayloadSchema
})
export const taskCreateResponseSchema = taskDtoSchema

export const taskUpdateRequestSchema = z.object({
  id: z.string().min(1),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.nullable().optional(),
  dueAt: isoDateTimeSchema.nullable().optional(),
  completedAt: isoDateTimeSchema.nullable().optional(),
  isFavorite: z.boolean().optional(),
  payload: taskPayloadSchema.optional()
})
export const taskUpdateResponseSchema = taskDtoSchema

export const taskDeleteRequestSchema = z.object({ id: z.string().min(1) })
export const taskDeleteResponseSchema = z.object({ ok: z.boolean() })

export const taskProjectionItemSchema = z.object({
  id: z.string(),
  source: z.literal('task'),
  sourceId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  dueAt: isoDateTimeSchema,
  title: z.string(),
  status: taskStatusSchema,
  priority: taskPrioritySchema.nullable(),
  isFavorite: z.boolean()
})
export type TaskProjectionItemDto = z.infer<typeof taskProjectionItemSchema>

export const taskProjectionsRequestSchema = z
  .object({
    upcomingWindowDays: z.number().int().min(1).max(30).optional(),
    limitPerGroup: z.number().int().min(1).max(50).optional()
  })
  .optional()

export const taskProjectionsResponseSchema = z.object({
  upcoming: z.array(taskProjectionItemSchema),
  overdue: z.array(taskProjectionItemSchema)
})
export type TaskProjectionsResponse = z.infer<typeof taskProjectionsResponseSchema>

export const incomeDtoSchema = z.object({
  id: z.string(),
  recordDate: incomeRecordDateSchema,
  isFavorite: z.boolean(),
  payloadVersion: z.number().int(),
  payload: incomePayloadSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable()
})
export type IncomeDto = z.infer<typeof incomeDtoSchema>

export const incomeListRequestSchema = z
  .object({
    recordDateFrom: incomeRecordDateSchema.optional(),
    recordDateTo: incomeRecordDateSchema.optional(),
    favoriteOnly: z.boolean().optional(),
    includeDeleted: z.boolean().optional()
  })
  .optional()
export const incomeListResponseSchema = z.array(incomeDtoSchema)

export const incomeGetRequestSchema = z.object({ id: z.string().min(1) })
export const incomeGetResponseSchema = incomeDtoSchema.nullable()

export const incomeCreateRequestSchema = z.object({
  recordDate: incomeRecordDateSchema,
  isFavorite: z.boolean().optional(),
  payload: incomePayloadSchema
})
export const incomeCreateResponseSchema = incomeDtoSchema

export const incomeUpdateRequestSchema = z.object({
  id: z.string().min(1),
  recordDate: incomeRecordDateSchema.optional(),
  isFavorite: z.boolean().optional(),
  payload: incomePayloadSchema.optional()
})
export const incomeUpdateResponseSchema = incomeDtoSchema

export const incomeDeleteRequestSchema = z.object({ id: z.string().min(1) })
export const incomeDeleteResponseSchema = z.object({ ok: z.boolean() })

export const incomeCurrencyBucketSchema = z.string().min(1)

export const incomeTotalsBucketSchema = z.object({
  currency: incomeCurrencyBucketSchema,
  thisMonthTotal: z.string(),
  allTimeTotal: z.string(),
  thisMonthIncome: z.string(),
  thisMonthExpense: z.string(),
  allTimeIncome: z.string(),
  allTimeExpense: z.string(),
  recordCountThisMonth: z.number().int().nonnegative(),
  recordCountAllTime: z.number().int().nonnegative()
})

export const incomeMonthlyActivityPointSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'),
  currency: incomeCurrencyBucketSchema,
  total: z.string(),
  incomeTotal: z.string(),
  expenseTotal: z.string(),
  recordCount: z.number().int().nonnegative()
})

export const incomeAggregationsRequestSchema = z.void().optional()

export const incomeAggregationsResponseSchema = z.object({
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  thisMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'),
  totalsByCurrency: z.array(incomeTotalsBucketSchema),
  monthlyActivity: z.array(incomeMonthlyActivityPointSchema)
})

export type IncomeAggregationsResponse = z.infer<typeof incomeAggregationsResponseSchema>

export const generatorGenerateRequestSchema = z
  .object({
    length: z.number().int().min(8).max(128),
    uppercase: z.boolean(),
    lowercase: z.boolean(),
    numbers: z.boolean(),
    symbols: z.boolean()
  })
  .refine((v) => v.uppercase || v.lowercase || v.numbers || v.symbols, {
    message: 'At least one character set must be enabled'
  })
export const generatorGenerateResponseSchema = z.object({
  password: z.string().min(1)
})
export type GeneratorGenerateRequest = z.infer<typeof generatorGenerateRequestSchema>
export type GeneratorGenerateResponse = z.infer<typeof generatorGenerateResponseSchema>

export const generatorCopyRequestSchema = z.object({
  password: z.string().min(1).max(256)
})
export const generatorCopyResponseSchema = z.object({
  ok: z.boolean()
})
export type GeneratorCopyRequest = z.infer<typeof generatorCopyRequestSchema>
export type GeneratorCopyResponse = z.infer<typeof generatorCopyResponseSchema>

const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')

export const calendarProjectionItemSchema = z.object({
  id: z.string(),
  source: z.enum(['task', 'income']),
  sourceId: z.string(),
  date: calendarDateSchema,
  title: z.string(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.nullable().optional(),
  isFavorite: z.boolean(),
  safeMetadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional()
})
export type CalendarProjectionItemDto = z.infer<typeof calendarProjectionItemSchema>

export const calendarListRequestSchema = z.object({
  from: calendarDateSchema,
  to: calendarDateSchema,
  sources: z.array(z.enum(['task', 'income'])).optional(),
  includeCompleted: z.boolean().optional()
})
export const calendarListResponseSchema = z.array(calendarProjectionItemSchema)

export const searchModuleSchema = z.enum(SEARCH_MODULES)
export const searchQueryRequestSchema = z.object({
  q: z.string().min(1).max(120),
  modules: z.array(searchModuleSchema).min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  vaultTypes: z.array(vaultItemTypeSchema).optional(),
  favoriteOnly: z.boolean().optional()
})
export const searchResultItemSchema = z.object({
  id: z.string(),
  module: searchModuleSchema,
  entityId: z.string(),
  type: z.string().optional(),
  title: z.string(),
  snippet: z.string().optional(),
  matchedFields: z.array(z.string()),
  isFavorite: z.boolean(),
  updatedAt: z.string()
})
export const searchQueryResponseSchema = z.object({
  items: z.array(searchResultItemSchema),
  totalByModule: z.record(z.string(), z.number().int().nonnegative())
})
export type SearchQueryRequest = z.infer<typeof searchQueryRequestSchema>
export type SearchQueryResponse = z.infer<typeof searchQueryResponseSchema>

export const backupExportRequestSchema = z.object({
  exportPassphrase: z.string().min(1),
  confirmPassphrase: z.string().min(1)
})

export const backupExportResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), basename: z.string().min(1) }),
  z.object({ ok: z.literal(false), cancelled: z.literal(true) })
])

export type BackupExportRequest = z.infer<typeof backupExportRequestSchema>
export type BackupExportResponse = z.infer<typeof backupExportResponseSchema>

export const csvTemplateResponseSchema = z.object({
  csv: z.string().min(1)
})
export type CsvTemplateResponse = z.infer<typeof csvTemplateResponseSchema>

export const csvExportPlaintextRequestSchema = z.object({
  confirmedPlaintext: z.literal(true),
  acknowledgeWarning: z.literal(true)
})

export const csvExportPlaintextResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), basename: z.string().min(1), itemCount: z.number().int().nonnegative() }),
  z.object({ ok: z.literal(false), cancelled: z.literal(true) })
])
export type CsvExportPlaintextRequest = z.infer<typeof csvExportPlaintextRequestSchema>
export type CsvExportPlaintextResponse = z.infer<typeof csvExportPlaintextResponseSchema>

export const csvImportPreviewResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    importId: z.string().min(1),
    totalRows: z.number().int().nonnegative(),
    validCount: z.number().int().nonnegative(),
    invalidCount: z.number().int().nonnegative()
  }),
  z.object({ ok: z.literal(false), cancelled: z.literal(true) })
])
export type CsvImportPreviewResponse = z.infer<typeof csvImportPreviewResponseSchema>

export const csvImportCommitRequestSchema = z.object({
  importId: z.string().min(1)
})
export const csvImportCommitResponseSchema = z.object({
  ok: z.literal(true),
  importedCount: z.number().int().nonnegative(),
  skippedInvalidCount: z.number().int().nonnegative()
})
export type CsvImportCommitRequest = z.infer<typeof csvImportCommitRequestSchema>
export type CsvImportCommitResponse = z.infer<typeof csvImportCommitResponseSchema>

export const appSettingKeySchema = z.enum(APP_SETTING_KEYS)
export type AppSettingKeyDto = z.infer<typeof appSettingKeySchema>

export const settingsGetRequestSchema = z.object({
  key: appSettingKeySchema
})
export const settingsGetResponseSchema = z.object({
  key: appSettingKeySchema,
  value: z.unknown()
})

export const settingsGetManyRequestSchema = z.object({
  keys: z.array(appSettingKeySchema).min(1).max(50)
})
export const settingsGetManyResponseSchema = z.object({
  settings: z.record(z.string(), z.unknown())
})

export const settingsSetRequestSchema = z.object({
  key: appSettingKeySchema,
  value: z.unknown()
})
export const settingsSetResponseSchema = z.object({
  key: appSettingKeySchema,
  value: z.unknown()
})

export const settingsListResponseSchema = z.array(
  z.object({
    key: appSettingKeySchema,
    value: z.unknown(),
    stored: z.boolean().optional()
  })
)

export type SettingsGetRequest = z.infer<typeof settingsGetRequestSchema>
export type SettingsGetResponse = z.infer<typeof settingsGetResponseSchema>
export type SettingsGetManyRequest = z.infer<typeof settingsGetManyRequestSchema>
export type SettingsGetManyResponse = z.infer<typeof settingsGetManyResponseSchema>
export type SettingsSetRequest = z.infer<typeof settingsSetRequestSchema>
export type SettingsSetResponse = z.infer<typeof settingsSetResponseSchema>
export type SettingsListResponse = z.infer<typeof settingsListResponseSchema>

export const auditEventTypeSchema = z.enum(AUDIT_EVENT_TYPES)
export const auditEventResultSchema = z.enum(['success', 'failure'])
export const auditEventMetadataSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))

export const auditEventDtoSchema = z.object({
  id: z.string().min(1),
  eventType: auditEventTypeSchema,
  itemId: z.string().nullable().optional(),
  itemType: z.string().nullable().optional(),
  result: auditEventResultSchema,
  metadata: auditEventMetadataSchema.optional(),
  createdAt: z.string().min(1)
})
export type AuditEventDto = z.infer<typeof auditEventDtoSchema>

export const activityListRequestSchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
  eventType: auditEventTypeSchema.optional(),
  result: auditEventResultSchema.optional()
}).optional()

export const activityListResponseSchema = z.object({
  items: z.array(auditEventDtoSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().min(1).max(100),
  offset: z.number().int().min(0)
})
export type ActivityListRequest = z.infer<typeof activityListRequestSchema>
export type ActivityListResponse = z.infer<typeof activityListResponseSchema>

export const activityExportResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), basename: z.string().min(1), itemCount: z.number().int().nonnegative() }),
  z.object({ ok: z.literal(false), cancelled: z.literal(true) })
])
export type ActivityExportResponse = z.infer<typeof activityExportResponseSchema>

export const activityClearRequestSchema = z
  .object({
    confirmed: z.literal(true)
  })
  .strict()
export const activityClearResponseSchema = z.object({
  ok: z.literal(true),
  clearedCount: z.number().int().nonnegative()
})
export type ActivityClearRequest = z.infer<typeof activityClearRequestSchema>
export type ActivityClearResponse = z.infer<typeof activityClearResponseSchema>

export const profileAvatarMetaDtoSchema = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  sizeBytes: z.number().int().nonnegative(),
  updatedAt: z.string().min(1)
})

export const profileDtoSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().nullable(),
  avatar: profileAvatarMetaDtoSchema.nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1)
})
export type ProfileDto = z.infer<typeof profileDtoSchema>

export const profileGetResponseSchema = profileDtoSchema.nullable()
export type ProfileGetResponse = z.infer<typeof profileGetResponseSchema>

export const profileUpdateDisplayNameRequestSchema = z.object({
  displayName: z.string().max(80).nullable()
})
export const profileUpdateDisplayNameResponseSchema = profileDtoSchema
export type ProfileUpdateDisplayNameRequest = z.infer<typeof profileUpdateDisplayNameRequestSchema>
export type ProfileUpdateDisplayNameResponse = z.infer<typeof profileUpdateDisplayNameResponseSchema>

export const profileSetAvatarResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), profile: profileDtoSchema }),
  z.object({ ok: z.literal(false), cancelled: z.literal(true) })
])
export type ProfileSetAvatarResponse = z.infer<typeof profileSetAvatarResponseSchema>

export const profileClearAvatarResponseSchema = profileDtoSchema
export type ProfileClearAvatarResponse = z.infer<typeof profileClearAvatarResponseSchema>

export const profileGetAvatarResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    dataUrl: z.string().min(1),
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    updatedAt: z.string().min(1)
  }),
  z.object({ ok: z.literal(false), reason: z.literal('not_found') })
])
export type ProfileGetAvatarResponse = z.infer<typeof profileGetAvatarResponseSchema>

export const iconGetForVaultItemRequestSchema = z.object({
  itemId: z.string().uuid()
})
export const iconReasonSchema = z.enum(['disabled', 'not_found', 'invalid', 'fetch_failed', 'unsupported'])
export const iconGetResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    dataUrl: z.string().min(1),
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/x-icon', 'image/webp']),
    cached: z.boolean()
  }),
  z.object({
    ok: z.literal(false),
    reason: iconReasonSchema
  })
])
export type IconGetForVaultItemRequest = z.infer<typeof iconGetForVaultItemRequestSchema>
export type IconGetResponse = z.infer<typeof iconGetResponseSchema>

export const iconClearCacheResponseSchema = z.object({
  ok: z.literal(true),
  clearedEntries: z.number().int().nonnegative()
})
export type IconClearCacheResponse = z.infer<typeof iconClearCacheResponseSchema>
