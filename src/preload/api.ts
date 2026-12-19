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
  type AppInfo,
  type DatabaseStatus,
  type IpcChannel,
  type IpcResult,
  type PlannerApi
} from '../shared/ipc'
import type {
  MonthPageData,
  SaveMonthNoteInput,
  SaveWeekNoteInput,
  SaveWeekPlanInput,
  SaveYearGoalsInput,
  SaveYearSummaryInput,
  WeekPageData,
  YearPageData
} from '../shared/period'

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
    },
    habits: {
      getOverview: () => invoke<HabitOverview>(IPC_CHANNELS.habitsOverview),
      create: (input: CreateHabitInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.habitsCreate, input),
      update: (input: UpdateHabitInput) =>
        invoke<HabitOverview>(IPC_CHANNELS.habitsUpdate, input),
      delete: (id: number) => invoke<HabitOverview>(IPC_CHANNELS.habitsDelete, id)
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
    }
  }
}
