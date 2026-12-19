import { ipcMain } from 'electron'
import type { AppInfo, DatabaseStatus, IpcChannel, IpcResult } from '../shared/ipc'
import { IPC_CHANNELS } from '../shared/ipc'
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
import type { AggregationService } from './services/aggregation-service'
import type { DailyService } from './services/daily-service'
import type { HabitService } from './services/habit-service'

interface IpcHandlerDependencies {
  getAppInfo: () => AppInfo
  getDatabaseStatus: () => DatabaseStatus
  daily: DailyService
  habits: HabitService
  aggregation: AggregationService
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
  registerSafeHandler(IPC_CHANNELS.dailySetHabitState, (input: SetHabitStateInput) =>
    dependencies.daily.setHabitState(input)
  )
  registerSafeHandler(IPC_CHANNELS.dailySetHabitFocus, (input: SetHabitFocusInput) =>
    dependencies.daily.setHabitFocus(input)
  )

  registerSafeHandler(IPC_CHANNELS.habitsOverview, () => dependencies.habits.getOverview())
  registerSafeHandler(IPC_CHANNELS.habitsCreate, (input: CreateHabitInput) =>
    dependencies.habits.createHabit(input)
  )
  registerSafeHandler(IPC_CHANNELS.habitsUpdate, (input: UpdateHabitInput) =>
    dependencies.habits.updateHabit(input)
  )
  registerSafeHandler(IPC_CHANNELS.habitsDelete, (id: number) =>
    dependencies.habits.deleteHabit(id)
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
}
