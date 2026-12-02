import { CryptoService } from './crypto/crypto-service'
import { DbService } from './db/db-service'
import { AuthService } from './auth/auth-service'
import { VaultService } from './vault/vault-service'
import { ActivityService } from './activity/activity-service'
import { ClipboardService } from './clipboard/clipboard-service'
import { BiometricsService, type BiometricDeps } from './biometrics/biometrics-service'
import { ExportService } from './backup/export-service'
import { ProfileService } from './profile/profile-service'
import { SettingsService } from './settings/settings-service'
import { FolderService } from './folder/folder-service'
import { SearchService } from './search/search-service'
import { TaskService } from './task/task-service'
import { IncomeService } from './income/income-service'
import { CalendarService } from './calendar/calendar-service'
import { PasswordGeneratorService } from './password-generator/password-generator.service'
import { CsvImportExportService } from './csv/csv-import-export-service'
import { IconService } from './icons/icon-service'

export interface AppServices {
  crypto: CryptoService
  db: DbService
  auth: AuthService
  vault: VaultService
  activity: ActivityService
  clipboard: ClipboardService
  biometrics: BiometricsService
  export: ExportService
  profile: ProfileService
  settings: SettingsService
  folder: FolderService
  search: SearchService
  task: TaskService
  income: IncomeService
  calendar: CalendarService
  generator: PasswordGeneratorService
  csv: CsvImportExportService
  icons: IconService
}

export function createAppServices(
  paths: { dbPath: string; metaPath: string; biometricKeyPath: string; profileDir: string; iconCacheDir: string },
  biometricDeps: BiometricDeps,
  appVersion: string
): AppServices {
  const crypto = new CryptoService()
  const db = new DbService()
  const activity = new ActivityService()
  const vault = new VaultService(crypto, activity)
  const biometrics = new BiometricsService({ keyPath: paths.biometricKeyPath, deps: biometricDeps })
  const profile = new ProfileService(crypto, paths.profileDir, activity)
  const settings = new SettingsService()
  const folder = new FolderService(crypto, activity)
  const search = new SearchService(crypto)
  const task = new TaskService(crypto, activity)
  const income = new IncomeService(crypto, activity)
  const calendar = new CalendarService(crypto)
  const clipboard = new ClipboardService()
  settings.setOnSettingSet((key, value) => {
    if (key === 'security.clipboardClearSeconds' && typeof value === 'number') {
      clipboard.setDefaultTimeoutMs(value * 1000)
    }
  })
  const exportSvc = new ExportService({ crypto, vault, activity, appVersion })
  const generator = new PasswordGeneratorService()
  const csv = new CsvImportExportService({ vault, activity })
  const icons = new IconService({ settings, vault, cacheDir: paths.iconCacheDir })
  const auth = new AuthService({ dbPath: paths.dbPath, metaPath: paths.metaPath, biometricKeyPath: paths.biometricKeyPath, profileDir: paths.profileDir, crypto, db, vault, activity, biometrics, profile, settings, folder, search, task, income, calendar, csv })
  return { crypto, db, auth, vault, activity, clipboard, biometrics, export: exportSvc, profile, settings, folder, search, task, income, calendar, generator, csv, icons }
}
