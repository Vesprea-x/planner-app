import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import type { AppInfo, DatabaseStatus, IpcChannel, IpcResult } from '../shared/ipc'
import { IPC_CHANNELS, WISH_CHANGED_CHANNEL } from '../shared/ipc'
import type {
  SaveDailyFreeNotesInput,
  SaveDailyTimelineInput,
  SetDailyStatusInput,
  SetHabitFocusInput,
  SetHabitStateInput
} from '../shared/daily'
import type {
  CreateHabitInput,
  CreateRewardInput,
  UpdateHabitInput,
  UpdateRewardInput
} from '../shared/habits'
import type {
  SaveMonthNoteInput,
  SaveWeekNoteInput,
  SaveWeekPlanInput,
  SaveYearGoalsInput,
  SaveYearSummaryInput
} from '../shared/period'
import type {
  AddPlanItemInput,
  DeletePlanItemInput,
  PeriodHabitCheckInput,
  RecordPlanItemWishInput,
  TogglePlanItemInput,
  UpdatePlanItemInput
} from '../shared/plans'
import type {
  CreateDiaryEntryInput,
  DeleteDiaryEntryInput,
  UpdateDiaryEntryInput
} from '../shared/diary'
import type {
  CleanupAttachmentsInput,
  ImportAttachmentsInput
} from '../shared/attachments'
import type {
  CreateCustomModuleInput,
  CreateModuleItemInput,
  DeleteCustomModuleInput,
  DeleteModuleItemInput,
  UpdateModuleDefinitionInput,
  UpdateModuleItemInput
} from '../shared/modules'
import type {
  CreateFinanceInput,
  DeleteFinanceInput,
  UpdateFinanceInput
} from '../shared/finance'
import type {
  CreateWishInput,
  DeleteWishInput,
  SetManualWishInput,
  UpdateWishInput,
  WishEvaluationResult
} from '../shared/wishes'
import type {
  SetBackupDirectoryInput,
  SetThemeInput
} from '../shared/settings'
import type { AggregationService } from './services/aggregation-service'
import type { AttachmentService } from './services/attachment-service'
import type { BackupService } from './services/backup-service'
import type { DailyService } from './services/daily-service'
import type { DiaryService } from './services/diary-service'
import type { ExportService } from './services/export-service'
import type { FinanceService } from './services/finance-service'
import type { HabitService } from './services/habit-service'
import type { ModuleService } from './services/module-service'
import type { PlanService } from './services/plan-service'
import type { SettingsService } from './services/settings-service'
import type { WishService } from './services/wish-service'

interface IpcHandlerDependencies {
  getAppInfo: () => AppInfo
  getDatabaseStatus: () => DatabaseStatus
  daily: DailyService
  habits: HabitService
  plans: PlanService
  diary: DiaryService
  aggregation: AggregationService
  modules: ModuleService
  attachments: AttachmentService
  finance: FinanceService
  wishes: WishService
  settings: SettingsService
  backup: BackupService
  exportService: ExportService
}

function exportStamp(): string {
  const now = new Date()
  const pad = (value: number): string => value.toString().padStart(2, '0')
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join('')
}

async function chooseExportPath(kind: 'json' | 'csv'): Promise<string | null> {
  const defaultPath = join(
    app.getPath('documents'),
    `planner-export-${exportStamp()}.${kind}`
  )
  const options =
    kind === 'json'
      ? {
          title: '导出 JSON 备份',
          defaultPath,
          filters: [{ name: 'JSON 备份', extensions: ['json'] }]
        }
      : {
          title: '导出财务 CSV',
          defaultPath,
          filters: [{ name: 'CSV 表格', extensions: ['csv'] }]
        }
  const focused = BrowserWindow.getFocusedWindow()
  const result = focused
    ? await dialog.showSaveDialog(focused, options)
    : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) {
    return null
  }
  return result.filePath
}

function registerSafeHandler<Args extends unknown[], T>(
  channel: IpcChannel,
  handler: (...args: Args) => T | Promise<T>
): void {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, async (_event, ...args: Args): Promise<IpcResult<T>> => {
    try {
      return { ok: true, data: await handler(...args) }
    } catch (error) {
      console.error(`[ipc] ${channel} failed`, error)
      return {
        ok: false,
        error: {
          code: 'IPC_ERROR',
          message: error instanceof Error ? error.message : '未知错误'
        }
      }
    }
  })
}

export function registerIpcHandlers(dependencies: IpcHandlerDependencies): void {
  const broadcastWishes = (result: WishEvaluationResult): void => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(WISH_CHANGED_CHANNEL, result)
      }
    }
  }

  const evaluateAndBroadcast = async (): Promise<void> => {
    try {
      const result = dependencies.wishes.evaluate()
      broadcastWishes(result)
    } catch (error) {
      console.error('[wishes] Failed to refresh wish state', error)
    }
  }

  const registerWishAwareHandler = <Args extends unknown[], T>(
    channel: IpcChannel,
    handler: (...args: Args) => T | Promise<T>
  ): void => {
    registerSafeHandler(channel, async (...args: Args) => {
      const value = await handler(...args)
      await evaluateAndBroadcast()
      return value
    })
  }

  const registerWishHandler = <Args extends unknown[], T>(
    channel: IpcChannel,
    handler: (...args: Args) => T
  ): void => {
    registerSafeHandler(channel, (...args: Args) => {
      const result = handler(...args)
      broadcastWishes(result as WishEvaluationResult)
      return result
    })
  }

  registerSafeHandler(IPC_CHANNELS.appInfo, dependencies.getAppInfo)
  registerSafeHandler(IPC_CHANNELS.databaseStatus, dependencies.getDatabaseStatus)

  registerSafeHandler(IPC_CHANNELS.dailyGet, (date: string) =>
    dependencies.daily.getDay(date)
  )
  registerSafeHandler(IPC_CHANNELS.dailySetStatus, (input: SetDailyStatusInput) =>
    dependencies.daily.setStatus(input)
  )
  registerSafeHandler(IPC_CHANNELS.dailySaveTimeline, (input: SaveDailyTimelineInput) =>
    dependencies.daily.saveTimeline(input)
  )
  registerSafeHandler(IPC_CHANNELS.dailySaveFreeNotes, (input: SaveDailyFreeNotesInput) =>
    dependencies.daily.saveFreeNotes(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.dailySetHabitState, (input: SetHabitStateInput) =>
    dependencies.daily.setHabitState(input)
  )
  registerSafeHandler(IPC_CHANNELS.dailySetHabitFocus, (input: SetHabitFocusInput) =>
    dependencies.daily.setHabitFocus(input)
  )

  registerSafeHandler(IPC_CHANNELS.habitsOverview, () => dependencies.habits.getOverview())
  registerWishAwareHandler(IPC_CHANNELS.habitsCreate, (input: CreateHabitInput) =>
    dependencies.habits.createHabit(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.habitsUpdate, (input: UpdateHabitInput) =>
    dependencies.habits.updateHabit(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.habitsDelete, (id: number) =>
    dependencies.habits.deleteHabit(id)
  )
  registerWishAwareHandler(
    IPC_CHANNELS.habitsSetPeriodCount,
    (input: PeriodHabitCheckInput) => dependencies.aggregation.setHabitPeriodCount(input)
  )

  registerSafeHandler(IPC_CHANNELS.tasksAdd, (input: AddPlanItemInput) =>
    dependencies.plans.add(input)
  )
  registerSafeHandler(IPC_CHANNELS.tasksToggle, (input: TogglePlanItemInput) =>
    dependencies.plans.toggle(input)
  )
  registerSafeHandler(IPC_CHANNELS.tasksUpdate, (input: UpdatePlanItemInput) =>
    dependencies.plans.update(input)
  )
  registerSafeHandler(IPC_CHANNELS.tasksDelete, (input: DeletePlanItemInput) =>
    dependencies.plans.delete(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.tasksRecordWish, (input: RecordPlanItemWishInput) =>
    dependencies.plans.recordWish(input)
  )

  registerSafeHandler(IPC_CHANNELS.diaryGetPage, () => dependencies.diary.getPage())
  registerSafeHandler(IPC_CHANNELS.diaryCreate, (input: CreateDiaryEntryInput) =>
    dependencies.diary.create(input)
  )
  registerSafeHandler(IPC_CHANNELS.diaryUpdate, (input: UpdateDiaryEntryInput) =>
    dependencies.diary.update(input)
  )
  registerSafeHandler(IPC_CHANNELS.diaryDelete, (input: DeleteDiaryEntryInput) =>
    dependencies.diary.delete(input)
  )

  registerSafeHandler(IPC_CHANNELS.rewardsCreate, (input: CreateRewardInput) =>
    dependencies.habits.createReward(input)
  )
  registerSafeHandler(IPC_CHANNELS.rewardsUpdate, (input: UpdateRewardInput) =>
    dependencies.habits.updateReward(input)
  )
  registerSafeHandler(IPC_CHANNELS.rewardsDelete, (id: number) =>
    dependencies.habits.deleteReward(id)
  )

  registerSafeHandler(IPC_CHANNELS.weekGet, (date: string) => dependencies.aggregation.getWeek(date))
  registerSafeHandler(IPC_CHANNELS.weekSavePlan, (input: SaveWeekPlanInput) =>
    dependencies.aggregation.saveWeekPlan(input)
  )
  registerSafeHandler(IPC_CHANNELS.weekSaveNote, (input: SaveWeekNoteInput) =>
    dependencies.aggregation.saveWeekNote(input)
  )

  registerSafeHandler(IPC_CHANNELS.monthGet, (month: string) =>
    dependencies.aggregation.getMonth(month)
  )
  registerSafeHandler(IPC_CHANNELS.monthSaveNote, (input: SaveMonthNoteInput) =>
    dependencies.aggregation.saveMonthNote(input)
  )

  registerSafeHandler(IPC_CHANNELS.yearGet, (year: string) =>
    dependencies.aggregation.getYear(year)
  )
  registerSafeHandler(IPC_CHANNELS.yearSaveGoals, (input: SaveYearGoalsInput) =>
    dependencies.aggregation.saveYearGoals(input)
  )
  registerSafeHandler(IPC_CHANNELS.yearSaveSummary, (input: SaveYearSummaryInput) =>
    dependencies.aggregation.saveYearSummary(input)
  )
  registerSafeHandler(IPC_CHANNELS.matrixGet, (month: string) =>
    dependencies.aggregation.getMatrix(month)
  )

  registerSafeHandler(IPC_CHANNELS.modulesGet, (moduleKey: string) =>
    dependencies.modules.getPage(moduleKey)
  )
  registerWishAwareHandler(IPC_CHANNELS.modulesCreateItem, (input: CreateModuleItemInput) =>
    dependencies.modules.createItem(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.modulesUpdateItem, (input: UpdateModuleItemInput) =>
    dependencies.modules.updateItem(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.modulesDeleteItem, (input: DeleteModuleItemInput) =>
    dependencies.modules.deleteItem(input)
  )
  registerSafeHandler(IPC_CHANNELS.modulesGetDefinitions, () =>
    dependencies.modules.listDefinitions()
  )
  registerSafeHandler(
    IPC_CHANNELS.modulesUpdateDefinition,
    (input: UpdateModuleDefinitionInput) => dependencies.modules.updateModuleDefinition(input)
  )
  registerWishAwareHandler(
    IPC_CHANNELS.modulesCreateCustomModule,
    (input: CreateCustomModuleInput) => dependencies.modules.createCustomModule(input)
  )
  registerWishAwareHandler(
    IPC_CHANNELS.modulesDeleteCustomModule,
    (input: DeleteCustomModuleInput) => dependencies.modules.deleteCustomModule(input)
  )

  registerSafeHandler(IPC_CHANNELS.attachmentsImport, (input: ImportAttachmentsInput) =>
    dependencies.attachments.importFiles(input)
  )
  registerSafeHandler(IPC_CHANNELS.attachmentsPreview, (path: string) =>
    dependencies.attachments.preview(path)
  )
  registerSafeHandler(IPC_CHANNELS.attachmentsOpen, async (path: string) => {
    const absolutePath = dependencies.attachments.resolveForOpen(path)
    const openError = await shell.openPath(absolutePath)
    if (openError) {
      throw new Error(`无法打开附件：${openError}`)
    }
    return { path }
  })
  registerSafeHandler(IPC_CHANNELS.attachmentsCleanup, (input: CleanupAttachmentsInput) =>
    dependencies.attachments.cleanup(input)
  )

  registerSafeHandler(IPC_CHANNELS.financeGet, (month: string) =>
    dependencies.finance.getPage(month)
  )
  registerWishAwareHandler(IPC_CHANNELS.financeCreateRecord, (input: CreateFinanceInput) =>
    dependencies.finance.createRecord(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.financeUpdateRecord, (input: UpdateFinanceInput) =>
    dependencies.finance.updateRecord(input)
  )
  registerWishAwareHandler(IPC_CHANNELS.financeDeleteRecord, (input: DeleteFinanceInput) =>
    dependencies.finance.deleteRecord(input)
  )

  registerSafeHandler(IPC_CHANNELS.wishesGet, () => dependencies.wishes.getPage())
  registerWishHandler(IPC_CHANNELS.wishesEvaluate, () => dependencies.wishes.evaluate())
  registerWishHandler(IPC_CHANNELS.wishesCreate, (input: CreateWishInput) =>
    dependencies.wishes.create(input)
  )
  registerWishHandler(IPC_CHANNELS.wishesUpdate, (input: UpdateWishInput) =>
    dependencies.wishes.update(input)
  )
  registerWishHandler(IPC_CHANNELS.wishesDelete, (input: DeleteWishInput) =>
    dependencies.wishes.deleteWish(input)
  )
  registerWishHandler(
    IPC_CHANNELS.wishesSetManualAchieved,
    (input: SetManualWishInput) => dependencies.wishes.setManualAchieved(input)
  )

  registerSafeHandler(IPC_CHANNELS.settingsGet, () => dependencies.settings.getSettings())
  registerSafeHandler(IPC_CHANNELS.settingsSetTheme, (input: SetThemeInput) =>
    dependencies.settings.setTheme(input)
  )
  registerSafeHandler(
    IPC_CHANNELS.settingsSetBackupDirectory,
    (input: SetBackupDirectoryInput) => dependencies.backup.setDirectoryAndRun(input.directory)
  )
  registerSafeHandler(IPC_CHANNELS.settingsRunBackup, () => dependencies.backup.runDaily())
  registerSafeHandler(IPC_CHANNELS.settingsGetBackupStatus, () => dependencies.backup.getStatus())
  registerSafeHandler(IPC_CHANNELS.settingsExportJson, async () => {
    const filePath = await chooseExportPath('json')
    if (!filePath) {
      return { canceled: true, path: null }
    }
    dependencies.exportService.writeJson(filePath)
    return { canceled: false, path: filePath }
  })
  registerSafeHandler(IPC_CHANNELS.settingsExportCsv, async () => {
    const filePath = await chooseExportPath('csv')
    if (!filePath) {
      return { canceled: true, path: null }
    }
    dependencies.exportService.writeCsv(filePath)
    return { canceled: false, path: filePath }
  })
}
