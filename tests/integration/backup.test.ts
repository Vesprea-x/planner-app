import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { BackupService } from '../../src/main/services/backup-service'
import { SettingsService } from '../../src/main/services/settings-service'
import { DEFAULT_BACKUP_RETENTION_PATTERN } from '../../src/shared/settings'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

describe('M7 daily SQLite backup', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle
  let settings: SettingsService
  let backup: BackupService

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    settings = new SettingsService(handle.connection, handle.paths.backups)
    backup = new BackupService(
      handle.connection,
      settings,
      () => new Date(2026, 11, 19, 10, 0, 0)
    )
  })

  afterEach(() => {
    handle.close()
    temp.cleanup()
  })

  function backedUpNames(): string[] {
    return readdirSync(handle.paths.backups)
      .filter((name) => DEFAULT_BACKUP_RETENTION_PATTERN.test(name))
      .sort()
  }

  it('IT-BACKUP-01 creates the local-date backup once per day and keeps only the newest seven backups', async () => {
    const first = await backup.runDaily()
    const firstPath = join(handle.paths.backups, 'planner-20261219.db')

    expect(first).toEqual({
      date: '2026-12-19',
      fileName: 'planner-20261219.db',
      directory: handle.paths.backups,
      path: firstPath,
      created: true,
      deletedFiles: []
    })
    expect(existsSync(firstPath)).toBe(true)
    expect(statSync(firstPath).size).toBeGreaterThan(0)

    const second = await backup.runDaily()
    expect(second.created).toBe(false)
    expect(second.deletedFiles).toEqual([])
    expect(backup.getStatus()).toMatchObject({
      date: '2026-12-19',
      fileName: 'planner-20261219.db',
      directory: handle.paths.backups,
      exists: true,
      lastResult: second
    })

    for (let day = 1; day <= 8; day += 1) {
      writeFileSync(
        join(handle.paths.backups, `planner-2026120${day}.db`),
        `old backup ${day}`
      )
    }
    writeFileSync(join(handle.paths.backups, 'notes.txt'), 'keep me')
    writeFileSync(join(handle.paths.backups, 'other-backup.db'), 'keep me too')

    const third = await backup.runDaily()
    expect(third.created).toBe(false)
    expect(third.deletedFiles).toEqual(['planner-20261202.db', 'planner-20261201.db'])
    expect(backedUpNames()).toEqual([
      'planner-20261203.db',
      'planner-20261204.db',
      'planner-20261205.db',
      'planner-20261206.db',
      'planner-20261207.db',
      'planner-20261208.db',
      'planner-20261219.db'
    ])
    expect(existsSync(join(handle.paths.backups, 'notes.txt'))).toBe(true)
    expect(existsSync(join(handle.paths.backups, 'other-backup.db'))).toBe(true)
  })

  it('IT-BACKUP-01 switches the backup directory, runs immediately and resets to the default', async () => {
    const custom = join(temp.dir, 'custom-backups')
    const result = await backup.setDirectoryAndRun(custom)

    expect(result.settings).toMatchObject({
      backupDirectory: resolve(custom),
      effectiveBackupDirectory: resolve(custom)
    })
    expect(result.backup).toMatchObject({
      fileName: 'planner-20261219.db',
      directory: resolve(custom),
      created: true
    })
    expect(existsSync(join(custom, 'planner-20261219.db'))).toBe(true)

    const reset = await backup.setDirectoryAndRun('')
    expect(reset.settings).toMatchObject({
      backupDirectory: '',
      effectiveBackupDirectory: handle.paths.backups
    })
    expect(existsSync(join(handle.paths.backups, 'planner-20261219.db'))).toBe(true)
  })

  it('IT-BACKUP-01 surfaces an unwritable directory failure without changing the stored directory', async () => {
    const blocked = join(temp.dir, 'not-a-directory')
    writeFileSync(blocked, 'file, not a directory')

    await expect(
      backup.setDirectoryAndRun(join(blocked, 'nested'))
    ).rejects.toThrow('备份目录不可写')
    expect(settings.getSettings()).toMatchObject({
      backupDirectory: '',
      effectiveBackupDirectory: handle.paths.backups
    })
    expect(backup.getStatus().lastError).toContain('备份目录不可写')
    expect(backup.getStatus().exists).toBe(false)
  })
})
