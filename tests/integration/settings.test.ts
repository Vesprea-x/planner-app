import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { join, resolve } from 'node:path'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { SettingsService } from '../../src/main/services/settings-service'
import { SETTING_KEYS } from '../../src/shared/settings'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

describe('M7 theme settings persistence', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle

  function service(): SettingsService {
    return new SettingsService(handle.connection, handle.paths.backups)
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
  })

  afterEach(() => {
    handle.close()
    temp.cleanup()
  })

  it('IT-THEME-01 returns the default theme and backup directory', () => {
    const current = service().getSettings()

    expect(current).toEqual({
      themeBase: 'light',
      themeScheme: '',
      backupDirectory: '',
      effectiveBackupDirectory: handle.paths.backups,
      defaultBackupDirectory: handle.paths.backups
    })
    expect(service().getStoredBackupDirectory()).toBe('')
  })

  it('IT-THEME-01 saves valid themes and backup directories and rejects invalid input', () => {
    const settings = service()

    expect(settings.setTheme({ base: 'dark', schemeId: 'tri-01' })).toMatchObject({
      themeBase: 'dark',
      themeScheme: 'tri-01'
    })
    expect(() => settings.setTheme({ base: 'sepia' as never, schemeId: '' })).toThrow(
      '主题基础档无效'
    )
    expect(() => settings.setTheme({ base: 'dark', schemeId: 'tri-99' })).toThrow(
      '主题配色方案无效'
    )
    expect(settings.getSettings()).toMatchObject({ themeBase: 'dark', themeScheme: 'tri-01' })

    const custom = join(temp.dir, 'my-backups')
    expect(settings.setBackupDirectory(`  ${custom}  `)).toMatchObject({
      backupDirectory: resolve(custom),
      effectiveBackupDirectory: resolve(custom)
    })
    expect(settings.getStoredBackupDirectory()).toBe(resolve(custom))
    expect(() => settings.setBackupDirectory(42 as never)).toThrow('备份目录必须是文本')

    expect(settings.setBackupDirectory('')).toMatchObject({
      backupDirectory: '',
      effectiveBackupDirectory: handle.paths.backups
    })
  })

  it('IT-THEME-01 persists across reopen and sanitizes invalid stored values', () => {
    const custom = join(temp.dir, 'persisted-backups')
    service().setTheme({ base: 'dark', schemeId: 'dual-24' })
    service().setBackupDirectory(custom)

    handle.close()
    handle = openPlannerDatabase(temp.dir)
    expect(service().getSettings()).toMatchObject({
      themeBase: 'dark',
      themeScheme: 'dual-24',
      backupDirectory: resolve(custom),
      effectiveBackupDirectory: resolve(custom)
    })

    handle.connection
      .prepare('UPDATE settings SET value = ? WHERE key = ?')
      .run('not-a-theme', SETTING_KEYS.themeBase)
    handle.connection
      .prepare('UPDATE settings SET value = ? WHERE key = ?')
      .run('not-a-scheme', SETTING_KEYS.themeScheme)
    expect(service().getSettings()).toMatchObject({ themeBase: 'light', themeScheme: '' })
  })
})
