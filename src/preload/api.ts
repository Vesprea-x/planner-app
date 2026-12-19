import type {
  DailyPageData,
  SaveDailyFreeNotesInput,
  SaveDailyTimelineInput,
  SetDailyStatusInput,
  SetHabitFocusInput,
  SetHabitStateInput
} from '../shared/daily'
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseStatus,
  type IpcChannel,
  type IpcResult,
  type PlannerApi
} from '../shared/ipc'

export type PlannerInvoke = <T>(
  channel: IpcChannel,
  ...args: readonly unknown[]
) => Promise<IpcResult<T>>

export function createPlannerApi(invoke: PlannerInvoke): PlannerApi {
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
    }
  }
}
