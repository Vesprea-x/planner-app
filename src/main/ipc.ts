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
import type { DailyService } from './services/daily-service'

interface IpcHandlerDependencies {
  getAppInfo: () => AppInfo
  getDatabaseStatus: () => DatabaseStatus
  daily: DailyService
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
}
