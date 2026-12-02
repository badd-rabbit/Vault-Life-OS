import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import {
  appVersionResponseSchema,
  authBiometricStatusResponseSchema,
  authChangeMasterPasswordRequestSchema,
  authOkResponseSchema,
  authReauthRequestSchema,
  authReauthStatusResponseSchema,
  authRecoveryGenerateResponseSchema,
  authRecoveryStatusResponseSchema,
  authRecoveryUseRequestSchema,
  authResetVaultRequestSchema,
  authSetupRequestSchema,
  authStatusResponseSchema,
  authUnlockRequestSchema,
  backupExportRequestSchema,
  backupExportResponseSchema,
  csvExportPlaintextRequestSchema,
  csvExportPlaintextResponseSchema,
  csvImportCommitRequestSchema,
  csvImportCommitResponseSchema,
  csvImportPreviewResponseSchema,
  csvTemplateResponseSchema,
  activityClearRequestSchema,
  activityClearResponseSchema,
  activityExportResponseSchema,
  activityListRequestSchema,
  activityListResponseSchema,
  iconClearCacheResponseSchema,
  iconGetForVaultItemRequestSchema,
  iconGetResponseSchema,
  profileClearAvatarResponseSchema,
  profileGetAvatarResponseSchema,
  profileGetResponseSchema,
  profileSetAvatarResponseSchema,
  profileUpdateDisplayNameRequestSchema,
  profileUpdateDisplayNameResponseSchema,
  emptyRequestSchema,
  folderCreateRequestSchema,
  folderCreateResponseSchema,
  folderDeleteRequestSchema,
  folderDeleteResponseSchema,
  folderListRequestSchema,
  folderListResponseSchema,
  folderSetFavoriteRequestSchema,
  folderSetFavoriteResponseSchema,
  folderUpdateRequestSchema,
  folderUpdateResponseSchema,
  searchQueryRequestSchema,
  searchQueryResponseSchema,
  taskCreateRequestSchema,
  taskCreateResponseSchema,
  taskDeleteRequestSchema,
  taskDeleteResponseSchema,
  taskGetRequestSchema,
  taskGetResponseSchema,
  taskListRequestSchema,
  taskListResponseSchema,
  taskUpdateRequestSchema,
  taskUpdateResponseSchema,
  taskProjectionsRequestSchema,
  taskProjectionsResponseSchema,
  incomeAggregationsRequestSchema,
  incomeAggregationsResponseSchema,
  generatorGenerateRequestSchema,
  generatorGenerateResponseSchema,
  generatorCopyRequestSchema,
  generatorCopyResponseSchema,
  incomeCreateRequestSchema,
  incomeCreateResponseSchema,
  incomeDeleteRequestSchema,
  incomeDeleteResponseSchema,
  incomeGetRequestSchema,
  incomeGetResponseSchema,
  incomeListRequestSchema,
  incomeListResponseSchema,
  incomeUpdateRequestSchema,
  incomeUpdateResponseSchema,
  calendarListRequestSchema,
  calendarListResponseSchema,
  settingsGetManyRequestSchema,
  settingsGetManyResponseSchema,
  settingsGetRequestSchema,
  settingsGetResponseSchema,
  settingsListResponseSchema,
  settingsSetRequestSchema,
  settingsSetResponseSchema,
  vaultCreateRequestSchema,
  vaultCreateResponseSchema,
  vaultCopyFieldResponseSchema,
  vaultDeleteRequestSchema,
  vaultDeleteResponseSchema,
  vaultGetForEditRequestSchema,
  vaultGetForEditResponseSchema,
  vaultGetRequestSchema,
  vaultGetResponseSchema,
  vaultListRequestSchema,
  vaultListResponseSchema,
  vaultRevealFieldResponseSchema,
  vaultSensitiveFieldRequestSchema,
  vaultDuplicateRequestSchema,
  vaultDuplicateResponseSchema,
  vaultSetFavoriteRequestSchema,
  vaultSetFavoriteResponseSchema,
  vaultSetFolderRequestSchema,
  vaultSetFolderResponseSchema,
  vaultUpdateRequestSchema,
  vaultUpdateResponseSchema,
  type AppVersionResponse,
  type AuthBiometricStatusResponse,
  type AuthReauthStatusResponse,
  type AuthRecoveryGenerateResponse,
  type AuthRecoveryStatusResponse,
  type AuthStatusResponse,
  type BackupExportResponse,
  type CsvExportPlaintextResponse,
  type CsvImportCommitResponse,
  type CsvImportPreviewResponse,
  type CsvTemplateResponse,
  type ActivityClearResponse,
  type ActivityExportResponse,
  type ActivityListResponse,
  type IconClearCacheResponse,
  type IconGetResponse,
  type ProfileClearAvatarResponse,
  type ProfileGetAvatarResponse,
  type ProfileGetResponse,
  type ProfileSetAvatarResponse,
  type ProfileUpdateDisplayNameResponse,
  type FolderListResponse,
  type SettingsGetManyResponse,
  type SettingsGetResponse,
  type SettingsListResponse,
  type SettingsSetResponse,
  type TaskDto,
  type TaskProjectionsResponse,
  type IncomeDto,
  type IncomeAggregationsResponse,
  type GeneratorGenerateResponse,
  type GeneratorCopyResponse,
  type CalendarProjectionItemDto,
  type VaultGetForEditResponse,
  type VaultItemDetailDto,
  type VaultItemSummaryDto
} from '@shared/ipc/contracts'

const vaultApi = {
  getVersion: async (): Promise<AppVersionResponse> => {
    const result = await ipcRenderer.invoke(IPC_CHANNELS.app.version)
    return appVersionResponseSchema.parse(result)
  },
  auth: {
    status: async (): Promise<AuthStatusResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.status, emptyRequestSchema.parse(undefined))
      return authStatusResponseSchema.parse(result)
    },
    setup: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authSetupRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.setup, req)
      return authOkResponseSchema.parse(result)
    },
    unlock: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authUnlockRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.unlock, req)
      return authOkResponseSchema.parse(result)
    },
    lock: async (): Promise<{ ok: boolean }> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.lock, emptyRequestSchema.parse(undefined))
      return authOkResponseSchema.parse(result)
    },
    reauth: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authReauthRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.reauth, req)
      return authOkResponseSchema.parse(result)
    },
    changeMasterPassword: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authChangeMasterPasswordRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.changeMasterPassword, req)
      return authOkResponseSchema.parse(result)
    },
    reauthStatus: async (): Promise<AuthReauthStatusResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.reauthStatus, emptyRequestSchema.parse(undefined))
      return authReauthStatusResponseSchema.parse(result)
    },
    recoveryStatus: async (): Promise<AuthRecoveryStatusResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.recoveryStatus, emptyRequestSchema.parse(undefined))
      return authRecoveryStatusResponseSchema.parse(result)
    },
    recoveryGenerate: async (): Promise<AuthRecoveryGenerateResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.recoveryGenerate, emptyRequestSchema.parse(undefined))
      return authRecoveryGenerateResponseSchema.parse(result)
    },
    recoveryUse: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authRecoveryUseRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.recoveryUse, req)
      return authOkResponseSchema.parse(result)
    },
    resetVault: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = authResetVaultRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.resetVault, req)
      return authOkResponseSchema.parse(result)
    },
    biometricStatus: async (): Promise<AuthBiometricStatusResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.biometricStatus, emptyRequestSchema.parse(undefined))
      return authBiometricStatusResponseSchema.parse(result)
    },
    biometricEnroll: async (): Promise<{ ok: boolean }> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.biometricEnroll, emptyRequestSchema.parse(undefined))
      return authOkResponseSchema.parse(result)
    },
    biometricDisable: async (): Promise<{ ok: boolean }> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.biometricDisable, emptyRequestSchema.parse(undefined))
      return authOkResponseSchema.parse(result)
    },
    unlockBiometric: async (): Promise<{ ok: boolean }> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.unlockBiometric, emptyRequestSchema.parse(undefined))
      return authOkResponseSchema.parse(result)
    },
    reauthBiometric: async (): Promise<{ ok: boolean }> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.auth.reauthBiometric, emptyRequestSchema.parse(undefined))
      return authOkResponseSchema.parse(result)
    }
  },
  vault: {
    list: async (request?: unknown): Promise<VaultItemSummaryDto[]> => {
      const req = vaultListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.list, req)
      return vaultListResponseSchema.parse(result)
    },
    get: async (request: unknown): Promise<VaultItemDetailDto | null> => {
      const req = vaultGetRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.get, req)
      return vaultGetResponseSchema.parse(result)
    },
    create: async (request: unknown): Promise<VaultItemDetailDto> => {
      const req = vaultCreateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.create, req)
      return vaultCreateResponseSchema.parse(result)
    },
    update: async (request: unknown): Promise<VaultItemDetailDto> => {
      const req = vaultUpdateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.update, req)
      return vaultUpdateResponseSchema.parse(result)
    },
    delete: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = vaultDeleteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.delete, req)
      return vaultDeleteResponseSchema.parse(result)
    },
    revealField: async (request: unknown): Promise<{ value: string | null }> => {
      const req = vaultSensitiveFieldRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.revealField, req)
      return vaultRevealFieldResponseSchema.parse(result)
    },
    copyField: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = vaultSensitiveFieldRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.copyField, req)
      return vaultCopyFieldResponseSchema.parse(result)
    },
    getForEdit: async (request: unknown): Promise<VaultGetForEditResponse> => {
      const req = vaultGetForEditRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.getForEdit, req)
      return vaultGetForEditResponseSchema.parse(result)
    },
    setFavorite: async (request: unknown): Promise<VaultItemDetailDto> => {
      const req = vaultSetFavoriteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.setFavorite, req)
      return vaultSetFavoriteResponseSchema.parse(result)
    },
    setFolder: async (request: unknown): Promise<VaultItemDetailDto> => {
      const req = vaultSetFolderRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.setFolder, req)
      return vaultSetFolderResponseSchema.parse(result)
    },
    duplicate: async (request: unknown): Promise<VaultItemDetailDto> => {
      const req = vaultDuplicateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.vault.duplicate, req)
      return vaultDuplicateResponseSchema.parse(result)
    }
  },
  folder: {
    list: async (request?: unknown): Promise<FolderListResponse> => {
      const req = folderListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.folder.list, req)
      return folderListResponseSchema.parse(result)
    },
    create: async (request: unknown): Promise<import('@shared/ipc/contracts').FolderDto> => {
      const req = folderCreateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.folder.create, req)
      return folderCreateResponseSchema.parse(result)
    },
    update: async (request: unknown): Promise<import('@shared/ipc/contracts').FolderDto> => {
      const req = folderUpdateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.folder.update, req)
      return folderUpdateResponseSchema.parse(result)
    },
    delete: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = folderDeleteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.folder.delete, req)
      return folderDeleteResponseSchema.parse(result)
    },
    setFavorite: async (request: unknown): Promise<import('@shared/ipc/contracts').FolderDto> => {
      const req = folderSetFavoriteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.folder.setFavorite, req)
      return folderSetFavoriteResponseSchema.parse(result)
    }
  },
  task: {
    list: async (request?: unknown): Promise<TaskDto[]> => {
      const req = taskListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.list, req)
      return taskListResponseSchema.parse(result)
    },
    get: async (request: unknown): Promise<TaskDto | null> => {
      const req = taskGetRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.get, req)
      return taskGetResponseSchema.parse(result)
    },
    create: async (request: unknown): Promise<TaskDto> => {
      const req = taskCreateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.create, req)
      return taskCreateResponseSchema.parse(result)
    },
    update: async (request: unknown): Promise<TaskDto> => {
      const req = taskUpdateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.update, req)
      return taskUpdateResponseSchema.parse(result)
    },
    delete: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = taskDeleteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.delete, req)
      return taskDeleteResponseSchema.parse(result)
    },
    projections: async (request?: unknown): Promise<TaskProjectionsResponse> => {
      const req = taskProjectionsRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.task.projections, req)
      return taskProjectionsResponseSchema.parse(result)
    }
  },
  income: {
    list: async (request?: unknown): Promise<IncomeDto[]> => {
      const req = incomeListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.list, req)
      return incomeListResponseSchema.parse(result)
    },
    get: async (request: unknown): Promise<IncomeDto | null> => {
      const req = incomeGetRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.get, req)
      return incomeGetResponseSchema.parse(result)
    },
    create: async (request: unknown): Promise<IncomeDto> => {
      const req = incomeCreateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.create, req)
      return incomeCreateResponseSchema.parse(result)
    },
    update: async (request: unknown): Promise<IncomeDto> => {
      const req = incomeUpdateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.update, req)
      return incomeUpdateResponseSchema.parse(result)
    },
    delete: async (request: unknown): Promise<{ ok: boolean }> => {
      const req = incomeDeleteRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.delete, req)
      return incomeDeleteResponseSchema.parse(result)
    },
    aggregations: async (): Promise<IncomeAggregationsResponse> => {
      const req = incomeAggregationsRequestSchema.parse(undefined)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.income.aggregations, req)
      return incomeAggregationsResponseSchema.parse(result)
    }
  },
  calendar: {
    list: async (request: unknown): Promise<CalendarProjectionItemDto[]> => {
      const req = calendarListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.calendar.list, req)
      return calendarListResponseSchema.parse(result)
    }
  },
  search: {
    query: async (request: unknown): Promise<import('@shared/ipc/contracts').SearchQueryResponse> => {
      const req = searchQueryRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.search.query, req)
      return searchQueryResponseSchema.parse(result)
    }
  },
  generator: {
    generate: async (request: unknown): Promise<GeneratorGenerateResponse> => {
      const req = generatorGenerateRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.generator.generate, req)
      return generatorGenerateResponseSchema.parse(result)
    },
    copy: async (request: unknown): Promise<GeneratorCopyResponse> => {
      const req = generatorCopyRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.generator.copy, req)
      return generatorCopyResponseSchema.parse(result)
    }
  },
  backup: {
    export: async (request: unknown): Promise<BackupExportResponse> => {
      const req = backupExportRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.backup.export, req)
      return backupExportResponseSchema.parse(result)
    }
  },
  csv: {
    template: async (): Promise<CsvTemplateResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.csv.template, emptyRequestSchema.parse(undefined))
      return csvTemplateResponseSchema.parse(result)
    },
    exportPlaintext: async (request: unknown): Promise<CsvExportPlaintextResponse> => {
      const req = csvExportPlaintextRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.csv.exportPlaintext, req)
      return csvExportPlaintextResponseSchema.parse(result)
    },
    importPreview: async (): Promise<CsvImportPreviewResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.csv.importPreview, emptyRequestSchema.parse(undefined))
      return csvImportPreviewResponseSchema.parse(result)
    },
    importCommit: async (request: unknown): Promise<CsvImportCommitResponse> => {
      const req = csvImportCommitRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.csv.importCommit, req)
      return csvImportCommitResponseSchema.parse(result)
    }
  },
  activity: {
    list: async (request?: unknown): Promise<ActivityListResponse> => {
      const req = activityListRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.activity.list, req)
      return activityListResponseSchema.parse(result)
    },
    export: async (): Promise<ActivityExportResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.activity.export, emptyRequestSchema.parse(undefined))
      return activityExportResponseSchema.parse(result)
    },
    clear: async (request: unknown): Promise<ActivityClearResponse> => {
      const req = activityClearRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.activity.clear, req)
      return activityClearResponseSchema.parse(result)
    }
  },
  icons: {
    getForVaultItem: async (request: unknown): Promise<IconGetResponse> => {
      const req = iconGetForVaultItemRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.icons.getForVaultItem, req)
      return iconGetResponseSchema.parse(result)
    },
    clearCache: async (): Promise<IconClearCacheResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.icons.clearCache, emptyRequestSchema.parse(undefined))
      return iconClearCacheResponseSchema.parse(result)
    }
  },
  profile: {
    get: async (): Promise<ProfileGetResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.profile.get, emptyRequestSchema.parse(undefined))
      return profileGetResponseSchema.parse(result)
    },
    updateDisplayName: async (request: unknown): Promise<ProfileUpdateDisplayNameResponse> => {
      const req = profileUpdateDisplayNameRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.profile.updateDisplayName, req)
      return profileUpdateDisplayNameResponseSchema.parse(result)
    },
    setAvatar: async (): Promise<ProfileSetAvatarResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.profile.setAvatar, emptyRequestSchema.parse(undefined))
      return profileSetAvatarResponseSchema.parse(result)
    },
    clearAvatar: async (): Promise<ProfileClearAvatarResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.profile.clearAvatar, emptyRequestSchema.parse(undefined))
      return profileClearAvatarResponseSchema.parse(result)
    },
    getAvatar: async (): Promise<ProfileGetAvatarResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.profile.getAvatar, emptyRequestSchema.parse(undefined))
      return profileGetAvatarResponseSchema.parse(result)
    }
  },
  settings: {
    get: async (request: unknown): Promise<SettingsGetResponse> => {
      const req = settingsGetRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.settings.get, req)
      return settingsGetResponseSchema.parse(result)
    },
    getMany: async (request: unknown): Promise<SettingsGetManyResponse> => {
      const req = settingsGetManyRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.settings.getMany, req)
      return settingsGetManyResponseSchema.parse(result)
    },
    set: async (request: unknown): Promise<SettingsSetResponse> => {
      const req = settingsSetRequestSchema.parse(request)
      const result = await ipcRenderer.invoke(IPC_CHANNELS.settings.set, req)
      return settingsSetResponseSchema.parse(result)
    },
    list: async (): Promise<SettingsListResponse> => {
      const result = await ipcRenderer.invoke(IPC_CHANNELS.settings.list, emptyRequestSchema.parse(undefined))
      return settingsListResponseSchema.parse(result)
    }
  }
}

export type VaultApi = typeof vaultApi

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('vaultApi', vaultApi)
} else {
  // Fallback should not be used in production; contextIsolation must remain enabled.
  ;(window as unknown as { vaultApi: VaultApi }).vaultApi = vaultApi
}
