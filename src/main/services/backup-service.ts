import type Database from 'better-sqlite3'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { todayKey } from '../../shared/date'
import {
  BACKUP_RETENTION_COUNT,
  DEFAULT_BACKUP_RETENTION_PATTERN,
  type BackupRunResult,
  type BackupStatus,
  type SetBackupDirectoryResult
} from '../../shared/settings'
import type { SettingsService } from './settings-service'

export class BackupService {
  private lastResult: BackupRunResult | null = null
  private lastError: string | null = null

  constructor(
    private readonly db: Database.Database,
    private readonly settings: SettingsService,
    private readonly now: () => Date = () => new Date()
  ) {}

  currentDate(): string {
    return todayKey(this.now())
  }

  private fileNameFor(date: string): string {
    return `planner-${date.replaceAll('-', '')}.db`
  }

  private assertWritable(directory: string): void {
    const probePath = join(directory, `.planner-write-test-${process.pid}-${randomUUID()}.tmp`)
    try {
      mkdirSync(directory, { recursive: true })
      if (!statSync(directory).isDirectory()) {
        throw new Error('目标不是目录')
      }
      writeFileSync(probePath, '')
      unlinkSync(probePath)
    } catch (error) {
      try {
        if (existsSync(probePath)) unlinkSync(probePath)
      } catch {
        // Best-effort probe cleanup.
      }
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(`备份目录不可写：${directory}（${reason}）`)
    }
  }

  private pruneBackups(directory: string): string[] {
    const candidates = readdirSync(directory, { withFileTypes: true })
      .filter(
        (entry) => entry.isFile() && DEFAULT_BACKUP_RETENTION_PATTERN.test(entry.name)
      )
      .map((entry) => entry.name)
      .sort()
      .reverse()
    const expired = candidates.slice(BACKUP_RETENTION_COUNT)
    for (const name of expired) {
      unlinkSync(join(directory, name))
    }
    return expired
  }

  async runDaily(): Promise<BackupRunResult> {
    const date = this.currentDate()
    const fileName = this.fileNameFor(date)
    const directory = this.settings.getSettings().effectiveBackupDirectory
    const path = join(directory, fileName)
    try {
      this.assertWritable(directory)
      let created = false
      if (!existsSync(path)) {
        const temporaryPath = join(
          directory,
          `.${fileName}.${process.pid}.${randomUUID()}.tmp`
        )
        try {
          await this.db.backup(temporaryPath)
          renameSync(temporaryPath, path)
          created = true
        } finally {
          try {
            if (existsSync(temporaryPath)) unlinkSync(temporaryPath)
          } catch {
            // Best-effort temp cleanup; the original failure is more important.
          }
        }
      }
      const deletedFiles = this.pruneBackups(directory)
      const result: BackupRunResult = {
        date,
        fileName,
        directory,
        path,
        created,
        deletedFiles
      }
      this.lastResult = result
      this.lastError = null
      return result
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error)
      throw error instanceof Error ? error : new Error(this.lastError)
    }
  }

  getStatus(): BackupStatus {
    const date = this.currentDate()
    const fileName = this.fileNameFor(date)
    const directory = this.settings.getSettings().effectiveBackupDirectory
    return {
      date,
      fileName,
      directory,
      exists: existsSync(join(directory, fileName)),
      lastResult: this.lastResult,
      lastError: this.lastError
    }
  }

  async setDirectoryAndRun(rawDirectory: string): Promise<SetBackupDirectoryResult> {
    if (typeof rawDirectory !== 'string') {
      throw new Error('备份目录必须是文本')
    }
    const current = this.settings.getSettings()
    const previousStored = current.backupDirectory
    const trimmed = rawDirectory.trim()
    let stored = ''
    let target: string
    try {
      target = trimmed ? resolve(trimmed) : current.defaultBackupDirectory
      stored = trimmed ? target : ''
    } catch {
      throw new Error('备份目录无效')
    }

    try {
      this.assertWritable(target)
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error)
      throw error instanceof Error ? error : new Error(String(error))
    }
    try {
      this.settings.setBackupDirectory(stored)
      const backup = await this.runDaily()
      return { settings: this.settings.getSettings(), backup }
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error)
      try {
        this.settings.setBackupDirectory(previousStored)
      } catch {
        // Preserve the original failure.
      }
      throw error instanceof Error ? error : new Error(String(error))
    }
  }
}

export function startDailyBackupScheduler(
  backupService: BackupService,
  intervalMs = 60_000
): () => void {
  let lastSuccessDate = ''
  let inFlight = false
  const check = (): void => {
    if (inFlight) return
    const date = backupService.currentDate()
    if (date === lastSuccessDate) return
    inFlight = true
    void backupService
      .runDaily()
      .then(() => {
        lastSuccessDate = date
      })
      .catch((error: unknown) => {
        console.error(
          '[backup] daily backup failed:',
          error instanceof Error ? error.message : String(error)
        )
      })
      .finally(() => {
        inFlight = false
      })
  }
  check()
  const timer = setInterval(check, intervalMs)
  timer.unref?.()
  return () => clearInterval(timer)
}
