import { ipcMain } from 'electron'
import type { AppInfo, DatabaseStatus, IpcChannel, IpcResult } from '../shared/ipc'
import { IPC_CHANNELS } from '../shared/ipc'

interface IpcHandlerDependencies {
  getAppInfo: () => AppInfo
  getDatabaseStatus: () => DatabaseStatus
}

function registerSafeHandler<T>(
  channel: IpcChannel,
  handler: () => T | Promise<T>
): void {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, async (): Promise<IpcResult<T>> => {
    try {
      return { ok: true, data: await handler() }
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
}
