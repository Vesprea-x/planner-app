import type {
  DailyPageData,
  SaveDailyFreeNotesInput,
  SaveDailyTimelineInput,
  SetDailyStatusInput,
  SetHabitFocusInput,
  SetHabitStateInput
} from '../shared/daily'
import type {
  CreateHabitInput,
  CreateRewardInput,
  HabitOverview,
  UpdateHabitInput,
  UpdateRewardInput
} from '../shared/habits'
import {
  IPC_CHANNELS,
  WISH_CHANGED_CHANNEL,
  type AppInfo,
  type DatabaseStatus,
  type IpcChannel,
  type IpcResult,
  type PlannerApi
} from '../shared/ipc'
import type {
  HabitPeriodProgress,
  MonthPageData,
  SaveMonthNoteInput,
  SaveWeekNoteInput,
  SaveWeekPlanInput,
  SaveYearGoalsInput,
  SaveYearSummaryInput,
  WeekPageData,
  YearPageData
} from '../shared/period'
import type {
  AddPlanItemInput,
  DeletePlanItemInput,
  PeriodHabitCheckInput,
  PlanItem,
  RecordPlanItemWishInput,
  TogglePlanItemInput,
  UpdatePlanItemInput
} from '../shared/plans'
import type {
  CreateDiaryEntryInput,
  DeleteDiaryEntryInput,
  DiaryEntry,
  DiaryPageData,
  UpdateDiaryEntryInput
} from '../shared/diary'
import type {
  AttachmentPreview,
  CleanupAttachmentsInput,
  CleanupAttachmentsResult,
  ImportAttachmentsInput,
  ImportAttachmentsResult,
  OpenAttachmentResult
} from '../shared/attachments'
import type {
  CreateCustomModuleInput,
  CreateModuleItemInput,
  DeleteCustomModuleInput,
  DeleteModuleItemInput,
  ModuleDefinition,
  ModulePageData,
  UpdateModuleDefinitionInput,
  UpdateModuleItemInput
} from '../shared/modules'
import type {
  CreateFinanceInput,
  DeleteFinanceInput,
  FinancePageData,
  UpdateFinanceInput
} from '../shared/finance'
import type {
  CreateWishInput,
  DeleteWishInput,
  SetManualWishInput,
  UpdateWishInput,
  WishEvaluationResult,
  WishPageData
} from '../shared/wishes'
import type { MatrixPageData } from '../shared/matrix'
import type {
  BackupRunResult,
  BackupStatus,
  ExportResult,
  SetBackupDirectoryInput,
  SetBackupDirectoryResult,
  SetThemeInput,
  SettingsData
} from '../shared/settings'

export type PlannerInvoke = <T>(
  channel: IpcChannel,
  ...args: readonly unknown[]
) => Promise<IpcResult<T>>

export type PlannerSubscribe = (
  channel: string,
  listener: (payload: unknown) => void
) => () => void

export function createPlannerApi(
  invoke: PlannerInvoke,
  subscribe?: PlannerSubscribe
): PlannerApi {
  return {
    app: {
      getInfo: () => invoke<AppInfo>(IPC_CHANNELS.appInfo)
    },
    database: {
      getStatus: () => invoke<DatabaseStatus>(IPC_CHANNELS.databaseStatus)
    },
    daily: {
      get: (date) => invoke<DailyPageData>(IPC_CHANNELS.dailyGet, date),
      setStatus: (input: SetDailyStatusInput) =>
        invoke<DailyPageData>(IPC_CHANNELS.dailySetStatus, input),
      saveTimeline: (input: SaveDailyTimelineInput) =>
        invoke<DailyPageData>(IPC_CHANNELS.dailySaveTimeline, input),
      saveFreeNotes: (input: SaveDailyFreeNotesInput) =>
        invoke<DailyPageData>(IPC_CHANNELS.dailySaveFreeNotes, input),
      setHabitState: (input: SetHabitStateInput) =>
        invoke<DailyPageData>(IPC_CHANNELS.dailySetHabitState, input),
      setHabitFocus: (input: SetHabitFocusInput) =>
        invoke<DailyPageData>(IPC_CHANNELS.dailySetHabitFocus, input)
    },
    habits: {
      getOverview: () => invoke<HabitOverview>(IPC_CHANNELS.habitsOverview),
      create: (input: CreateHabitInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.habitsCreate, input),
      update: (input: UpdateHabitInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.habitsUpdate, input),
      delete: (id: number) => invoke<HabitOverview>(IPC_CHANNELS.habitsDelete, id),
      setPeriodCount: (input: PeriodHabitCheckInput) =>
        invoke<HabitPeriodProgress>(IPC_CHANNELS.habitsSetPeriodCount, input)
    },
    tasks: {
      add: (input: AddPlanItemInput) => invoke<PlanItem>(IPC_CHANNELS.tasksAdd, input),
      toggle: (input: TogglePlanItemInput) =>
        invoke<PlanItem>(IPC_CHANNELS.tasksToggle, input),
      update: (input: UpdatePlanItemInput) =>
        invoke<PlanItem>(IPC_CHANNELS.tasksUpdate, input),
      delete: (input: DeletePlanItemInput) =>
        invoke<void>(IPC_CHANNELS.tasksDelete, input),
      recordWish: (input: RecordPlanItemWishInput) =>
        invoke<PlanItem>(IPC_CHANNELS.tasksRecordWish, input)
    },
    diary: {
      getPage: () => invoke<DiaryPageData>(IPC_CHANNELS.diaryGetPage),
      create: (input: CreateDiaryEntryInput) =>
        invoke<DiaryEntry>(IPC_CHANNELS.diaryCreate, input),
      update: (input: UpdateDiaryEntryInput) =>
        invoke<DiaryEntry>(IPC_CHANNELS.diaryUpdate, input),
      delete: (input: DeleteDiaryEntryInput) =>
        invoke<void>(IPC_CHANNELS.diaryDelete, input)
    },
    rewards: {
      create: (input: CreateRewardInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.rewardsCreate, input),
      update: (input: UpdateRewardInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.rewardsUpdate, input),
      delete: (id: number) => invoke<HabitOverview>(IPC_CHANNELS.rewardsDelete, id)
    },
    week: {
      get: (date: string) => invoke<WeekPageData>(IPC_CHANNELS.weekGet, date),
      savePlan: (input: SaveWeekPlanInput) =>
        invoke<WeekPageData>(IPC_CHANNELS.weekSavePlan, input),
      saveNote: (input: SaveWeekNoteInput) =>
        invoke<WeekPageData>(IPC_CHANNELS.weekSaveNote, input)
    },
    month: {
      get: (month: string) => invoke<MonthPageData>(IPC_CHANNELS.monthGet, month),
      saveNote: (input: SaveMonthNoteInput) =>
        invoke<MonthPageData>(IPC_CHANNELS.monthSaveNote, input)
    },
    year: {
      get: (year: string) => invoke<YearPageData>(IPC_CHANNELS.yearGet, year),
      saveGoals: (input: SaveYearGoalsInput) =>
        invoke<YearPageData>(IPC_CHANNELS.yearSaveGoals, input),
      saveSummary: (input: SaveYearSummaryInput) =>
        invoke<YearPageData>(IPC_CHANNELS.yearSaveSummary, input)
    },
    modules: {
      getPage: (moduleKey: string) =>
        invoke<ModulePageData>(IPC_CHANNELS.modulesGet, moduleKey),
      createItem: (input: CreateModuleItemInput) =>
        invoke<ModulePageData>(IPC_CHANNELS.modulesCreateItem, input),
      updateItem: (input: UpdateModuleItemInput) =>
        invoke<ModulePageData>(IPC_CHANNELS.modulesUpdateItem, input),
      deleteItem: (input: DeleteModuleItemInput) =>
        invoke<ModulePageData>(IPC_CHANNELS.modulesDeleteItem, input),
      getDefinitions: () =>
        invoke<ModuleDefinition[]>(IPC_CHANNELS.modulesGetDefinitions),
      createCustomModule: (input: CreateCustomModuleInput) =>
        invoke<ModuleDefinition[]>(IPC_CHANNELS.modulesCreateCustomModule, input),
      updateModuleDefinition: (input: UpdateModuleDefinitionInput) =>
        invoke<ModuleDefinition[]>(IPC_CHANNELS.modulesUpdateDefinition, input),
      deleteCustomModule: (input: DeleteCustomModuleInput) =>
        invoke<ModuleDefinition[]>(IPC_CHANNELS.modulesDeleteCustomModule, input)
    },
    attachments: {
      importFiles: (input: ImportAttachmentsInput) =>
        invoke<ImportAttachmentsResult>(IPC_CHANNELS.attachmentsImport, input),
      preview: (path: string) =>
        invoke<AttachmentPreview>(IPC_CHANNELS.attachmentsPreview, path),
      open: (path: string) => invoke<OpenAttachmentResult>(IPC_CHANNELS.attachmentsOpen, path),
      cleanup: (input: CleanupAttachmentsInput) =>
        invoke<CleanupAttachmentsResult>(IPC_CHANNELS.attachmentsCleanup, input)
    },
    finance: {
      getPage: (month: string) =>
        invoke<FinancePageData>(IPC_CHANNELS.financeGet, month),
      createRecord: (input: CreateFinanceInput) =>
        invoke<FinancePageData>(IPC_CHANNELS.financeCreateRecord, input),
      updateRecord: (input: UpdateFinanceInput) =>
        invoke<FinancePageData>(IPC_CHANNELS.financeUpdateRecord, input),
      deleteRecord: (input: DeleteFinanceInput) =>
        invoke<FinancePageData>(IPC_CHANNELS.financeDeleteRecord, input)
    },
    wishes: {
      getPage: () => invoke<WishPageData>(IPC_CHANNELS.wishesGet),
      evaluate: () => invoke<WishEvaluationResult>(IPC_CHANNELS.wishesEvaluate),
      create: (input: CreateWishInput) =>
        invoke<WishEvaluationResult>(IPC_CHANNELS.wishesCreate, input),
      update: (input: UpdateWishInput) =>
        invoke<WishEvaluationResult>(IPC_CHANNELS.wishesUpdate, input),
      delete: (input: DeleteWishInput) =>
        invoke<WishEvaluationResult>(IPC_CHANNELS.wishesDelete, input),
      setManualAchieved: (input: SetManualWishInput) =>
        invoke<WishEvaluationResult>(IPC_CHANNELS.wishesSetManualAchieved, input),
      onChanged: (listener) => {
        if (!subscribe) {
          return () => undefined
        }
        return subscribe(WISH_CHANGED_CHANNEL, (payload) => {
          listener(payload as WishEvaluationResult)
        })
      }
    },
    matrix: {
      get: (month: string) => invoke<MatrixPageData>(IPC_CHANNELS.matrixGet, month)
    },
    settings: {
      get: () => invoke<SettingsData>(IPC_CHANNELS.settingsGet),
      setTheme: (input: SetThemeInput) =>
        invoke<SettingsData>(IPC_CHANNELS.settingsSetTheme, input),
      setBackupDirectory: (input: SetBackupDirectoryInput) =>
        invoke<SetBackupDirectoryResult>(IPC_CHANNELS.settingsSetBackupDirectory, input),
      runBackup: () => invoke<BackupRunResult>(IPC_CHANNELS.settingsRunBackup),
      getBackupStatus: () => invoke<BackupStatus>(IPC_CHANNELS.settingsGetBackupStatus),
      exportJson: () => invoke<ExportResult>(IPC_CHANNELS.settingsExportJson),
      exportCsv: () => invoke<ExportResult>(IPC_CHANNELS.settingsExportCsv)
    }
  }
}
