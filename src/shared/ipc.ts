import type {
  DailyPageData,
  SaveDailyFreeNotesInput,
  SaveDailyTimelineInput,
  SetDailyStatusInput,
  SetHabitFocusInput,
  SetHabitStateInput
} from './daily'

export const IPC_CHANNELS = {
  appInfo: 'planner:app-info',
  databaseStatus: 'planner:database-status',
  dailyGet: 'planner:daily:get',
  dailySetStatus: 'planner:daily:set-status',
  dailySaveTimeline: 'planner:daily:save-timeline',
  dailySaveFreeNotes: 'planner:daily:save-free-notes',
  dailySetHabitState: 'planner:daily:set-habit-state',
  dailySetHabitFocus: 'planner:daily:set-habit-focus'
} as const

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
}
