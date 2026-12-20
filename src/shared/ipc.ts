import type {
  DailyPageData,
  SaveDailyFreeNotesInput,
  SaveDailyTimelineInput,
  SetDailyStatusInput,
  SetHabitFocusInput,
  SetHabitStateInput
} from './daily'
import type {
  CreateHabitInput,
  CreateRewardInput,
  HabitOverview,
  UpdateHabitInput,
  UpdateRewardInput
} from './habits'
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
} from './period'
import type {
  AddPlanItemInput,
  DeletePlanItemInput,
  PeriodHabitCheckInput,
  PlanItem,
  RecordPlanItemWishInput,
  TogglePlanItemInput,
  UpdatePlanItemInput
} from './plans'
import type {
  CreateDiaryEntryInput,
  DeleteDiaryEntryInput,
  DiaryEntry,
  DiaryPageData,
  UpdateDiaryEntryInput
} from './diary'
import type {
  AttachmentPreview,
  CleanupAttachmentsInput,
  CleanupAttachmentsResult,
  ImportAttachmentsInput,
  ImportAttachmentsResult,
  OpenAttachmentResult
} from './attachments'
import type {
  CreateCustomModuleInput,
  CreateModuleItemInput,
  DeleteCustomModuleInput,
  DeleteModuleItemInput,
  ModuleDefinition,
  ModulePageData,
  UpdateModuleDefinitionInput,
  UpdateModuleItemInput
} from './modules'
import type {
  CreateFinanceInput,
  DeleteFinanceInput,
  FinancePageData,
  UpdateFinanceInput
} from './finance'
import type {
  CreateWishInput,
  DeleteWishInput,
  SetManualWishInput,
  UpdateWishInput,
  WishEvaluationResult,
  WishPageData
} from './wishes'
import type { MatrixPageData } from './matrix'
import type {
  BackupRunResult,
  BackupStatus,
  ExportResult,
  SetBackupDirectoryInput,
  SetBackupDirectoryResult,
  SetThemeInput,
  SettingsData
} from './settings'

export const IPC_CHANNELS = {
  appInfo: 'planner:app-info',
  databaseStatus: 'planner:database-status',
  dailyGet: 'planner:daily:get',
  dailySetStatus: 'planner:daily:set-status',
  dailySaveTimeline: 'planner:daily:save-timeline',
  dailySaveFreeNotes: 'planner:daily:save-free-notes',
  dailySetHabitState: 'planner:daily:set-habit-state',
  dailySetHabitFocus: 'planner:daily:set-habit-focus',
  habitsOverview: 'planner:habits:overview',
  habitsCreate: 'planner:habits:create',
  habitsUpdate: 'planner:habits:update',
  habitsDelete: 'planner:habits:delete',
  habitsSetPeriodCount: 'planner:habits:set-period-count',
  tasksAdd: 'planner:tasks:add',
  tasksToggle: 'planner:tasks:toggle',
  tasksUpdate: 'planner:tasks:update',
  tasksDelete: 'planner:tasks:delete',
  tasksRecordWish: 'planner:tasks:record-wish',
  diaryGetPage: 'planner:diary:get-page',
  diaryCreate: 'planner:diary:create',
  diaryUpdate: 'planner:diary:update',
  diaryDelete: 'planner:diary:delete',
  rewardsCreate: 'planner:rewards:create',
  rewardsUpdate: 'planner:rewards:update',
  rewardsDelete: 'planner:rewards:delete',
  weekGet: 'planner:week:get',
  weekSavePlan: 'planner:week:save-plan',
  weekSaveNote: 'planner:week:save-note',
  monthGet: 'planner:month:get',
  monthSaveNote: 'planner:month:save-note',
  yearGet: 'planner:year:get',
  yearSaveGoals: 'planner:year:save-goals',
  yearSaveSummary: 'planner:year:save-summary',
  modulesGet: 'planner:modules:get',
  modulesCreateItem: 'planner:modules:create-item',
  modulesUpdateItem: 'planner:modules:update-item',
  modulesDeleteItem: 'planner:modules:delete-item',
  modulesGetDefinitions: 'planner:modules:get-definitions',
  modulesCreateCustomModule: 'planner:modules:create-custom-module',
  modulesUpdateDefinition: 'planner:modules:update-definition',
  modulesDeleteCustomModule: 'planner:modules:delete-custom-module',
  attachmentsImport: 'planner:attachments:import',
  attachmentsPreview: 'planner:attachments:preview',
  attachmentsOpen: 'planner:attachments:open',
  attachmentsCleanup: 'planner:attachments:cleanup',
  financeGet: 'planner:finance:get',
  financeCreateRecord: 'planner:finance:create-record',
  financeUpdateRecord: 'planner:finance:update-record',
  financeDeleteRecord: 'planner:finance:delete-record',
  wishesGet: 'planner:wishes:get',
  wishesEvaluate: 'planner:wishes:evaluate',
  wishesCreate: 'planner:wishes:create',
  wishesUpdate: 'planner:wishes:update',
  wishesDelete: 'planner:wishes:delete',
  wishesSetManualAchieved: 'planner:wishes:set-manual-achieved',
  matrixGet: 'planner:matrix:get',
  settingsGet: 'planner:settings:get',
  settingsSetTheme: 'planner:settings:set-theme',
  settingsSetBackupDirectory: 'planner:settings:set-backup-directory',
  settingsRunBackup: 'planner:settings:run-backup',
  settingsGetBackupStatus: 'planner:settings:get-backup-status',
  settingsExportJson: 'planner:settings:export-json',
  settingsExportCsv: 'planner:settings:export-csv'
} as const

/** Fixed event sent by main when wish achievement state was evaluated. */
export const WISH_CHANGED_CHANNEL = 'planner:wishes:changed' as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const ALLOWED_IPC_CHANNELS: readonly IpcChannel[] = Object.freeze(
  Object.values(IPC_CHANNELS)
)

export interface IpcErrorPayload {
  code: string
  message: string
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: IpcErrorPayload }

export interface RuntimeVersions {
  electron: string
  node: string
  chrome: string
}

export interface AppInfo {
  name: string
  version: string
  userDataPath: string
  plannerDataPath: string
  databasePath: string
  attachmentsPath: string
  backupsPath: string
  runtimeVersions: RuntimeVersions
}

export interface DatabaseStatus {
  path: string
  schemaVersion: number
  journalMode: string
  foreignKeysEnabled: boolean
  tables: string[]
}

export interface PlannerApi {
  app: {
    getInfo: () => Promise<IpcResult<AppInfo>>
  }
  database: {
    getStatus: () => Promise<IpcResult<DatabaseStatus>>
  }
  daily: {
    get: (date: string) => Promise<IpcResult<DailyPageData>>
    setStatus: (input: SetDailyStatusInput) => Promise<IpcResult<DailyPageData>>
    saveTimeline: (input: SaveDailyTimelineInput) => Promise<IpcResult<DailyPageData>>
    saveFreeNotes: (input: SaveDailyFreeNotesInput) => Promise<IpcResult<DailyPageData>>
    setHabitState: (input: SetHabitStateInput) => Promise<IpcResult<DailyPageData>>
    setHabitFocus: (input: SetHabitFocusInput) => Promise<IpcResult<DailyPageData>>
  }
  habits: {
    getOverview: () => Promise<IpcResult<HabitOverview>>
    create: (input: CreateHabitInput) => Promise<IpcResult<HabitOverview>>
    update: (input: UpdateHabitInput) => Promise<IpcResult<HabitOverview>>
    delete: (id: number) => Promise<IpcResult<HabitOverview>>
    setPeriodCount: (input: PeriodHabitCheckInput) => Promise<IpcResult<HabitPeriodProgress>>
  }
  tasks: {
    add: (input: AddPlanItemInput) => Promise<IpcResult<PlanItem>>
    toggle: (input: TogglePlanItemInput) => Promise<IpcResult<PlanItem>>
    update: (input: UpdatePlanItemInput) => Promise<IpcResult<PlanItem>>
    delete: (input: DeletePlanItemInput) => Promise<IpcResult<void>>
    recordWish: (input: RecordPlanItemWishInput) => Promise<IpcResult<PlanItem>>
  }
  diary: {
    getPage: () => Promise<IpcResult<DiaryPageData>>
    create: (input: CreateDiaryEntryInput) => Promise<IpcResult<DiaryEntry>>
    update: (input: UpdateDiaryEntryInput) => Promise<IpcResult<DiaryEntry>>
    delete: (input: DeleteDiaryEntryInput) => Promise<IpcResult<void>>
  }
  rewards: {
    create: (input: CreateRewardInput) => Promise<IpcResult<HabitOverview>>
    update: (input: UpdateRewardInput) => Promise<IpcResult<HabitOverview>>
    delete: (id: number) => Promise<IpcResult<HabitOverview>>
  }
  week: {
    get: (date: string) => Promise<IpcResult<WeekPageData>>
    savePlan: (input: SaveWeekPlanInput) => Promise<IpcResult<WeekPageData>>
    saveNote: (input: SaveWeekNoteInput) => Promise<IpcResult<WeekPageData>>
  }
  month: {
    get: (month: string) => Promise<IpcResult<MonthPageData>>
    saveNote: (input: SaveMonthNoteInput) => Promise<IpcResult<MonthPageData>>
  }
  year: {
    get: (year: string) => Promise<IpcResult<YearPageData>>
    saveGoals: (input: SaveYearGoalsInput) => Promise<IpcResult<YearPageData>>
    saveSummary: (input: SaveYearSummaryInput) => Promise<IpcResult<YearPageData>>
  }
  modules: {
    getPage: (moduleKey: string) => Promise<IpcResult<ModulePageData>>
    createItem: (input: CreateModuleItemInput) => Promise<IpcResult<ModulePageData>>
    updateItem: (input: UpdateModuleItemInput) => Promise<IpcResult<ModulePageData>>
    deleteItem: (input: DeleteModuleItemInput) => Promise<IpcResult<ModulePageData>>
    getDefinitions: () => Promise<IpcResult<ModuleDefinition[]>>
    createCustomModule: (input: CreateCustomModuleInput) => Promise<IpcResult<ModuleDefinition[]>>
    updateModuleDefinition: (
      input: UpdateModuleDefinitionInput
    ) => Promise<IpcResult<ModuleDefinition[]>>
    deleteCustomModule: (input: DeleteCustomModuleInput) => Promise<IpcResult<ModuleDefinition[]>>
  }
  attachments: {
    importFiles: (input: ImportAttachmentsInput) => Promise<IpcResult<ImportAttachmentsResult>>
    preview: (path: string) => Promise<IpcResult<AttachmentPreview>>
    open: (path: string) => Promise<IpcResult<OpenAttachmentResult>>
    cleanup: (input: CleanupAttachmentsInput) => Promise<IpcResult<CleanupAttachmentsResult>>
  }
  finance: {
    getPage: (month: string) => Promise<IpcResult<FinancePageData>>
    createRecord: (input: CreateFinanceInput) => Promise<IpcResult<FinancePageData>>
    updateRecord: (input: UpdateFinanceInput) => Promise<IpcResult<FinancePageData>>
    deleteRecord: (input: DeleteFinanceInput) => Promise<IpcResult<FinancePageData>>
  }
  wishes: {
    getPage: () => Promise<IpcResult<WishPageData>>
    evaluate: () => Promise<IpcResult<WishEvaluationResult>>
    create: (input: CreateWishInput) => Promise<IpcResult<WishEvaluationResult>>
    update: (input: UpdateWishInput) => Promise<IpcResult<WishEvaluationResult>>
    delete: (input: DeleteWishInput) => Promise<IpcResult<WishEvaluationResult>>
    setManualAchieved: (input: SetManualWishInput) => Promise<IpcResult<WishEvaluationResult>>
    onChanged: (listener: (result: WishEvaluationResult) => void) => () => void
  }
  matrix: {
    get: (month: string) => Promise<IpcResult<MatrixPageData>>
  }
  settings: {
    get: () => Promise<IpcResult<SettingsData>>
    setTheme: (input: SetThemeInput) => Promise<IpcResult<SettingsData>>
    setBackupDirectory: (
      input: SetBackupDirectoryInput
    ) => Promise<IpcResult<SetBackupDirectoryResult>>
    runBackup: () => Promise<IpcResult<BackupRunResult>>
    getBackupStatus: () => Promise<IpcResult<BackupStatus>>
    exportJson: () => Promise<IpcResult<ExportResult>>
    exportCsv: () => Promise<IpcResult<ExportResult>>
  }
}
