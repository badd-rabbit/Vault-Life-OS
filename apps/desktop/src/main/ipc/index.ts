import type { IpcMain } from 'electron'
import { registerAppHandlers } from './handlers/app.handler'
import { registerAuthHandlers } from './handlers/auth.handler'
import { registerVaultHandlers } from './handlers/vault.handler'
import { registerBackupHandlers } from './handlers/backup.handler'
import { registerCsvHandlers } from './handlers/csv.handler'
import { registerSettingsHandlers } from './handlers/settings.handler'
import { registerFolderHandlers } from './handlers/folder.handler'
import { registerSearchHandlers } from './handlers/search.handler'
import { registerActivityHandlers } from './handlers/activity.handler'
import { registerProfileHandlers } from './handlers/profile.handler'
import { registerIconsHandlers } from './handlers/icons.handler'
import { registerTaskHandlers } from './handlers/task.handler'
import { registerIncomeHandlers } from './handlers/income.handler'
import { registerCalendarHandlers } from './handlers/calendar.handler'
import { registerGeneratorHandlers } from './handlers/generator.handler'
import type { AuthService } from '../services/auth/auth-service'
import type { VaultService } from '../services/vault/vault-service'
import type { ActivityService } from '../services/activity/activity-service'
import type { ClipboardService } from '../services/clipboard/clipboard-service'
import type { ExportService } from '../services/backup/export-service'
import type { SettingsService } from '../services/settings/settings-service'
import type { FolderService } from '../services/folder/folder-service'
import type { SearchService } from '../services/search/search-service'
import type { TaskService } from '../services/task/task-service'
import type { IncomeService } from '../services/income/income-service'
import type { CalendarService } from '../services/calendar/calendar-service'
import type { PasswordGeneratorService } from '../services/password-generator/password-generator.service'
import type { CsvImportExportService } from '../services/csv/csv-import-export-service'
import type { ProfileService } from '../services/profile/profile-service'
import type { IconService } from '../services/icons/icon-service'

export function registerIpcHandlers(
  ipcMain: IpcMain,
  services: {
    auth: AuthService
    vault: VaultService
    activity: ActivityService
    clipboard: ClipboardService
    export: ExportService
    settings: SettingsService
    folder: FolderService
    search: SearchService
    task: TaskService
    income: IncomeService
    calendar: CalendarService
    generator: PasswordGeneratorService
    csv: CsvImportExportService
    profile: ProfileService
    icons: IconService
  }
): void {
  registerAppHandlers(ipcMain)
  registerAuthHandlers(ipcMain, services.auth)
  registerVaultHandlers(ipcMain, services)
  registerBackupHandlers(ipcMain, services)
  registerCsvHandlers(ipcMain, services)
  registerSettingsHandlers(ipcMain, services.settings, services.activity)
  registerFolderHandlers(ipcMain, services.folder)
  registerTaskHandlers(ipcMain, services.task)
  registerIncomeHandlers(ipcMain, services.income)
  registerCalendarHandlers(ipcMain, services.calendar)
  registerGeneratorHandlers(ipcMain, { generator: services.generator, clipboard: services.clipboard, activity: services.activity })
  registerSearchHandlers(ipcMain, services.search)
  registerActivityHandlers(ipcMain, services)
  registerProfileHandlers(ipcMain, services)
  registerIconsHandlers(ipcMain, services)
}
