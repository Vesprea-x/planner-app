import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getAppInfo } from './app-info'
import { openPlannerDatabase, type PlannerDatabaseHandle } from './db/database'
import { registerIpcHandlers } from './ipc'
import { AggregationService } from './services/aggregation-service'
import { AttachmentService } from './services/attachment-service'
import {
  BackupService,
  startDailyBackupScheduler
} from './services/backup-service'
import { DailyService } from './services/daily-service'
import { DiaryService } from './services/diary-service'
import { ExportService } from './services/export-service'
import { FinanceService } from './services/finance-service'
import { HabitService } from './services/habit-service'
import { ModuleService } from './services/module-service'
import { PlanService } from './services/plan-service'
import { SettingsService } from './services/settings-service'
import { WishService } from './services/wish-service'
import { getWindowOptions } from './window-options'

let database: PlannerDatabaseHandle | null = null
let stopBackupScheduler: (() => void) | null = null

function isAllowedNavigation(targetUrl: string): boolean {
  const devServerUrl = process.env.ELECTRON_RENDERER_URL

  if (!app.isPackaged && devServerUrl) {
    try {
      return new URL(targetUrl).origin === new URL(devServerUrl).origin
    } catch {
      return false
    }
  }

  return targetUrl.startsWith(pathToFileURL(join(__dirname, '../renderer')).href)
}

function createMainWindow(): void {
  const window = new BrowserWindow(getWindowOptions(join(__dirname, '../preload/index.js')))

  window.once('ready-to-show', () => {
    window.show()
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault()
    }
  })
  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })

  const devServerUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(devServerUrl).catch((error: unknown) => {
      console.error('[window] Failed to load the development renderer', error)
    })
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html')).catch((error: unknown) => {
      console.error('[window] Failed to load the built renderer', error)
    })
  }
}

function startupErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function startApplication(): void {
  try {
    const openedDatabase = openPlannerDatabase(app.getPath('userData'))
    database = openedDatabase

    const attachments = new AttachmentService(
      openedDatabase.paths.attachments,
      openedDatabase.connection
    )
    const settings = new SettingsService(
      openedDatabase.connection,
      openedDatabase.paths.backups
    )
    const backup = new BackupService(openedDatabase.connection, settings)
    const exportService = new ExportService(openedDatabase.connection)

    registerIpcHandlers({
      getAppInfo,
      getDatabaseStatus: () => openedDatabase.getStatus(),
      daily: new DailyService(openedDatabase.connection),
      habits: new HabitService(openedDatabase.connection),
      plans: new PlanService(openedDatabase.connection),
      diary: new DiaryService(openedDatabase.connection),
      aggregation: new AggregationService(openedDatabase.connection),
      attachments,
      modules: new ModuleService(openedDatabase.connection, attachments),
      finance: new FinanceService(openedDatabase.connection, attachments),
      wishes: new WishService(openedDatabase.connection),
      settings,
      backup,
      exportService
    })

    stopBackupScheduler = startDailyBackupScheduler(backup)
    createMainWindow()
  } catch (error) {
    console.error('[startup] Failed to initialize the planner', error)
    dialog.showErrorBox(
      '电子计划本启动失败',
      `无法初始化本地数据库：${startupErrorText(error)}`
    )
    app.quit()
  }
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.eplanner.desktop')
}

void app
  .whenReady()
  .then(() => {
    startApplication()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && database) {
        try {
          createMainWindow()
        } catch (error) {
          console.error('[window] Failed to recreate the window', error)
        }
      }
    })
  })
  .catch((error: unknown) => {
    console.error('[startup] app.whenReady failed', error)
    app.quit()
  })

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  stopBackupScheduler?.()
  stopBackupScheduler = null
  database?.close()
  database = null
})
