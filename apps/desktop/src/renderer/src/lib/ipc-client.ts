import type {
  AppVersionResponse,
  AuthBiometricStatusResponse,
  AuthReauthStatusResponse,
  AuthRecoveryGenerateResponse,
  AuthRecoveryStatusResponse,
  AuthStatusResponse,
  BackupExportResponse,
  CsvExportPlaintextResponse,
  CsvImportCommitResponse,
  CsvImportPreviewResponse,
  CsvTemplateResponse,
  ActivityClearResponse,
  ActivityExportResponse,
  ActivityListResponse,
  IconClearCacheResponse,
  IconGetResponse,
  ProfileClearAvatarResponse,
  ProfileGetAvatarResponse,
  ProfileGetResponse,
  ProfileSetAvatarResponse,
  ProfileUpdateDisplayNameResponse,
  FolderDto,
  FolderListResponse,
  SearchQueryResponse,
  SettingsGetManyResponse,
  SettingsGetResponse,
  SettingsListResponse,
  SettingsSetResponse,
  TaskDto,
  TaskProjectionsResponse,
  IncomeDto,
  IncomeAggregationsResponse,
  GeneratorGenerateResponse,
  GeneratorCopyResponse,
  CalendarProjectionItemDto,
  VaultGetForEditResponse,
  VaultItemDetailDto,
  VaultItemSummaryDto
} from '@shared/ipc/contracts'

export const ipcClient = {
  app: {
    getVersion: (): Promise<AppVersionResponse> => window.vaultApi.getVersion()
  },
  auth: {
    status: (): Promise<AuthStatusResponse> => window.vaultApi.auth.status(),
    setup: (masterPassword: string): Promise<{ ok: boolean }> => window.vaultApi.auth.setup({ masterPassword }),
    unlock: (masterPassword: string): Promise<{ ok: boolean }> => window.vaultApi.auth.unlock({ masterPassword }),
    lock: (): Promise<{ ok: boolean }> => window.vaultApi.auth.lock(),
    reauth: (masterPassword: string): Promise<{ ok: boolean }> => window.vaultApi.auth.reauth({ masterPassword }),
    changeMasterPassword: (currentPassword: string, newMasterPassword: string): Promise<{ ok: boolean }> =>
      window.vaultApi.auth.changeMasterPassword({ currentPassword, newMasterPassword }),
    reauthStatus: (): Promise<AuthReauthStatusResponse> => window.vaultApi.auth.reauthStatus(),
    recoveryStatus: (): Promise<AuthRecoveryStatusResponse> => window.vaultApi.auth.recoveryStatus(),
    recoveryGenerate: (): Promise<AuthRecoveryGenerateResponse> => window.vaultApi.auth.recoveryGenerate(),
    recoveryUse: (recoveryCode: string, newMasterPassword: string): Promise<{ ok: boolean }> =>
      window.vaultApi.auth.recoveryUse({ recoveryCode, newMasterPassword }),
    resetVault: (confirmation: 'RESET VAULT', acknowledgeIrreversible: true): Promise<{ ok: boolean }> =>
      window.vaultApi.auth.resetVault({ confirmation, acknowledgeIrreversible }),
    biometricStatus: (): Promise<AuthBiometricStatusResponse> => window.vaultApi.auth.biometricStatus(),
    biometricEnroll: (): Promise<{ ok: boolean }> => window.vaultApi.auth.biometricEnroll(),
    biometricDisable: (): Promise<{ ok: boolean }> => window.vaultApi.auth.biometricDisable(),
    unlockBiometric: (): Promise<{ ok: boolean }> => window.vaultApi.auth.unlockBiometric(),
    reauthBiometric: (): Promise<{ ok: boolean }> => window.vaultApi.auth.reauthBiometric()
  },
  vault: {
    list: (request?: {
      type?: VaultItemSummaryDto['type']
      search?: string
      folderId?: string | null
      favoriteOnly?: boolean
    }): Promise<VaultItemSummaryDto[]> => window.vaultApi.vault.list(request),
    get: (id: string): Promise<VaultItemDetailDto | null> => window.vaultApi.vault.get({ id }),
    create: (request: {
      type: VaultItemDetailDto['type']
      title: string
      tags?: string[]
      folderId?: string | null
      isFavorite?: boolean
      sensitivePayload: Record<string, unknown>
    }): Promise<VaultItemDetailDto> => window.vaultApi.vault.create(request),
    update: (request: {
      id: string
      title?: string
      tags?: string[]
      folderId?: string | null
      isFavorite?: boolean
      sensitivePayload?: Record<string, unknown>
    }): Promise<VaultItemDetailDto> => window.vaultApi.vault.update(request),
    delete: (id: string): Promise<{ ok: boolean }> => window.vaultApi.vault.delete({ id }),
    revealField: (id: string, fieldKey: string): Promise<{ value: string | null }> =>
      window.vaultApi.vault.revealField({ id, fieldKey }),
    copyField: (id: string, fieldKey: string): Promise<{ ok: boolean }> =>
      window.vaultApi.vault.copyField({ id, fieldKey }),
    getForEdit: (id: string): Promise<VaultGetForEditResponse> => window.vaultApi.vault.getForEdit({ id }),
    setFavorite: (id: string, isFavorite: boolean): Promise<VaultItemDetailDto> =>
      window.vaultApi.vault.setFavorite({ id, isFavorite }),
    setFolder: (id: string, folderId: string | null): Promise<VaultItemDetailDto> =>
      window.vaultApi.vault.setFolder({ id, folderId }),
    duplicate: (id: string): Promise<VaultItemDetailDto> => window.vaultApi.vault.duplicate({ id })
  },
  folder: {
    list: (kind?: 'password' | 'note'): Promise<FolderListResponse> => window.vaultApi.folder.list(kind ? { kind } : undefined),
    create: (request: { kind: 'password' | 'note'; isFavorite?: boolean; colorToken?: string | null; payload: { displayName: string; description?: string } }): Promise<FolderDto> =>
      window.vaultApi.folder.create(request),
    update: (request: { id: string; kind?: 'password' | 'note'; isFavorite?: boolean; colorToken?: string | null; payload?: { displayName: string; description?: string } }): Promise<FolderDto> =>
      window.vaultApi.folder.update(request),
    delete: (id: string): Promise<{ ok: boolean }> => window.vaultApi.folder.delete({ id }),
    setFavorite: (id: string, isFavorite: boolean): Promise<FolderDto> => window.vaultApi.folder.setFavorite({ id, isFavorite })
  },
  task: {
    list: (request?: { status?: 'todo' | 'in_progress' | 'completed'; priority?: 'low' | 'medium' | 'high'; favoriteOnly?: boolean }): Promise<TaskDto[]> =>
      window.vaultApi.task.list(request),
    get: (id: string): Promise<TaskDto | null> => window.vaultApi.task.get({ id }),
    create: (request: {
      status?: 'todo' | 'in_progress' | 'completed'
      priority?: 'low' | 'medium' | 'high' | null
      dueAt?: string | null
      completedAt?: string | null
      isFavorite?: boolean
      payload: { title: string; description?: string; notes?: string; subtasks?: string[]; reminders?: string[]; tags?: string[] }
    }): Promise<TaskDto> => window.vaultApi.task.create(request),
    update: (request: {
      id: string
      status?: 'todo' | 'in_progress' | 'completed'
      priority?: 'low' | 'medium' | 'high' | null
      dueAt?: string | null
      completedAt?: string | null
      isFavorite?: boolean
      payload?: { title: string; description?: string; notes?: string; subtasks?: string[]; reminders?: string[]; tags?: string[] }
    }): Promise<TaskDto> => window.vaultApi.task.update(request),
    delete: (id: string): Promise<{ ok: boolean }> => window.vaultApi.task.delete({ id }),
    projections: (request?: { upcomingWindowDays?: number; limitPerGroup?: number }): Promise<TaskProjectionsResponse> =>
      window.vaultApi.task.projections(request)
  },
  income: {
    list: (request?: { recordDateFrom?: string; recordDateTo?: string; favoriteOnly?: boolean }): Promise<IncomeDto[]> =>
      window.vaultApi.income.list(request),
    get: (id: string): Promise<IncomeDto | null> => window.vaultApi.income.get({ id }),
    create: (request: {
      recordDate: string
      isFavorite?: boolean
      payload: { amount: string; currency?: string; source: string; category?: string; notes?: string }
    }): Promise<IncomeDto> => window.vaultApi.income.create(request),
    update: (request: {
      id: string
      recordDate?: string
      isFavorite?: boolean
      payload?: { amount: string; currency?: string; source: string; category?: string; notes?: string }
    }): Promise<IncomeDto> => window.vaultApi.income.update(request),
    delete: (id: string): Promise<{ ok: boolean }> => window.vaultApi.income.delete({ id }),
    aggregations: (): Promise<IncomeAggregationsResponse> => window.vaultApi.income.aggregations()
  },
  calendar: {
    list: (request: { from: string; to: string; sources?: Array<'task' | 'income'>; includeCompleted?: boolean }): Promise<CalendarProjectionItemDto[]> =>
      window.vaultApi.calendar.list(request)
  },
  search: {
    query: (request: { q: string; modules?: Array<'vault' | 'folder' | 'task' | 'income'>; limit?: number; vaultTypes?: Array<'password_login' | 'secure_note' | 'payment_card' | 'identity'>; favoriteOnly?: boolean }): Promise<SearchQueryResponse> =>
      window.vaultApi.search.query(request)
  },
  generator: {
    generate: (request: { length: number; uppercase: boolean; lowercase: boolean; numbers: boolean; symbols: boolean }): Promise<GeneratorGenerateResponse> =>
      window.vaultApi.generator.generate(request),
    copy: (password: string): Promise<GeneratorCopyResponse> => window.vaultApi.generator.copy({ password })
  },
  backup: {
    export: (exportPassphrase: string, confirmPassphrase: string): Promise<BackupExportResponse> =>
      window.vaultApi.backup.export({ exportPassphrase, confirmPassphrase })
  },
  csv: {
    template: (): Promise<CsvTemplateResponse> => window.vaultApi.csv.template(),
    exportPlaintext: (confirmedPlaintext: true, acknowledgeWarning: true): Promise<CsvExportPlaintextResponse> =>
      window.vaultApi.csv.exportPlaintext({ confirmedPlaintext, acknowledgeWarning }),
    importPreview: (): Promise<CsvImportPreviewResponse> => window.vaultApi.csv.importPreview(),
    importCommit: (importId: string): Promise<CsvImportCommitResponse> =>
      window.vaultApi.csv.importCommit({ importId })
  },
  activity: {
    list: (request?: {
      limit?: number
      offset?: number
      eventType?: string
      result?: 'success' | 'failure'
    }): Promise<ActivityListResponse> => window.vaultApi.activity.list(request),
    export: (): Promise<ActivityExportResponse> => window.vaultApi.activity.export(),
    clear: (confirmed: true): Promise<ActivityClearResponse> => window.vaultApi.activity.clear({ confirmed })
  },
  icons: {
    getForVaultItem: (itemId: string): Promise<IconGetResponse> => window.vaultApi.icons.getForVaultItem({ itemId }),
    clearCache: (): Promise<IconClearCacheResponse> => window.vaultApi.icons.clearCache()
  },
  profile: {
    get: (): Promise<ProfileGetResponse> => window.vaultApi.profile.get(),
    updateDisplayName: (displayName: string | null): Promise<ProfileUpdateDisplayNameResponse> =>
      window.vaultApi.profile.updateDisplayName({ displayName }),
    setAvatar: (): Promise<ProfileSetAvatarResponse> => window.vaultApi.profile.setAvatar(),
    clearAvatar: (): Promise<ProfileClearAvatarResponse> => window.vaultApi.profile.clearAvatar(),
    getAvatar: (): Promise<ProfileGetAvatarResponse> => window.vaultApi.profile.getAvatar()
  },
  settings: {
    get: (key: string): Promise<SettingsGetResponse> => window.vaultApi.settings.get({ key }),
    getMany: (keys: string[]): Promise<SettingsGetManyResponse> => window.vaultApi.settings.getMany({ keys }),
    set: (key: string, value: unknown): Promise<SettingsSetResponse> => window.vaultApi.settings.set({ key, value }),
    list: (): Promise<SettingsListResponse> => window.vaultApi.settings.list()
  }
}
