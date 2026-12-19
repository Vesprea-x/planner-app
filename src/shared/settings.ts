import type { ThemeBase } from './theme'

export const SETTING_KEYS = {
  themeBase: 'theme.base',
  themeScheme: 'theme.scheme',
  backupDirectory: 'backup.directory',
  seedDefaultsApplied: 'seed.defaults.v1',
} as const

export const DEFAULT_SETTINGS: Readonly<Record<string, string>> = {
  [SETTING_KEYS.themeBase]: 'light',
  [SETTING_KEYS.themeScheme]: '',
  [SETTING_KEYS.backupDirectory]: '',
}

export const BACKUP_FILE_PREFIX = 'planner-'
export const BACKUP_FILE_EXTENSION = '.db'
export const BACKUP_RETENTION_COUNT = 7
export const DEFAULT_BACKUP_FILE_PATTERN = /^planner-\d{8}\.db$/
export const DEFAULT_BACKUP_RETENTION_PATTERN = /^planner-.*\.db$/

export interface SettingsData {
  readonly themeBase: ThemeBase
  readonly themeScheme: string
  readonly backupDirectory: string
  readonly effectiveBackupDirectory: string
  readonly defaultBackupDirectory: string
}

export interface SetThemeInput {
  readonly base: ThemeBase
  readonly schemeId: string
}

export interface SetBackupDirectoryInput {
  readonly directory: string
}

export interface BackupRunResult {
  readonly date: string
  readonly fileName: string
  readonly directory: string
  readonly path: string
  readonly created: boolean
  readonly deletedFiles: readonly string[]
}

export interface BackupStatus {
  readonly date: string
  readonly fileName: string
  readonly directory: string
  readonly exists: boolean
  readonly lastResult: BackupRunResult | null
  readonly lastError: string | null
}

export interface SetBackupDirectoryResult {
  readonly settings: SettingsData
  readonly backup: BackupRunResult
}

export interface ExportResult {
  readonly canceled: boolean
  readonly path: string | null
}
