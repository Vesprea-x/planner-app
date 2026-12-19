import type Database from 'better-sqlite3'
import { resolve } from 'node:path'
import { SETTING_KEYS, type SettingsData, type SetThemeInput } from '../../shared/settings'
import { isThemeBase, isThemeSchemeId, type ThemeBase } from '../../shared/theme'

interface SettingRow {
  value: string
}

export class SettingsService {
  private readonly defaultBackupDirectory: string

  constructor(
    private readonly db: Database.Database,
    defaultBackupDirectory: string
  ) {
    this.defaultBackupDirectory = resolve(defaultBackupDirectory)
  }

  private readValue(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | SettingRow
      | undefined
    if (!row) return undefined

    // Earlier seeds stored values with JSON.stringify, so string defaults such as
    // backup.directory ended up as the literal '""'. Accept both forms so
    // existing local databases keep working without a destructive migration.
    if (row.value.startsWith('"') && row.value.endsWith('"')) {
      try {
        const decoded: unknown = JSON.parse(row.value)
        if (typeof decoded === 'string') return decoded
      } catch {
        // Not a JSON string; fall through and use the stored text as-is.
      }
    }
    return row.value
  }

  private writeValue(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value)
  }

  getStoredBackupDirectory(): string {
    return (this.readValue(SETTING_KEYS.backupDirectory) ?? '').trim()
  }

  getSettings(): SettingsData {
    const storedBase = this.readValue(SETTING_KEYS.themeBase)
    const themeBase: ThemeBase = isThemeBase(storedBase) ? storedBase : 'light'
    const storedScheme = this.readValue(SETTING_KEYS.themeScheme) ?? ''
    const themeScheme = storedScheme === '' || isThemeSchemeId(storedScheme) ? storedScheme : ''
    const backupDirectory = this.getStoredBackupDirectory()
    const effectiveBackupDirectory = backupDirectory
      ? resolve(backupDirectory)
      : this.defaultBackupDirectory

    return {
      themeBase,
      themeScheme,
      backupDirectory,
      effectiveBackupDirectory,
      defaultBackupDirectory: this.defaultBackupDirectory
    }
  }

  setTheme(input: SetThemeInput): SettingsData {
    if (!isThemeBase(input.base)) {
      throw new Error('主题基础档无效')
    }
    if (input.schemeId !== '' && !isThemeSchemeId(input.schemeId)) {
      throw new Error('主题配色方案无效')
    }
    this.db.transaction(() => {
      this.writeValue(SETTING_KEYS.themeBase, input.base)
      this.writeValue(SETTING_KEYS.themeScheme, input.schemeId)
    })()
    return this.getSettings()
  }

  setBackupDirectory(rawDirectory: string): SettingsData {
    if (typeof rawDirectory !== 'string') {
      throw new Error('备份目录必须是文本')
    }
    const trimmed = rawDirectory.trim()
    let stored = ''
    if (trimmed) {
      try {
        stored = resolve(trimmed)
      } catch {
        throw new Error('备份目录无效')
      }
    }
    this.writeValue(SETTING_KEYS.backupDirectory, stored)
    return this.getSettings()
  }
}
