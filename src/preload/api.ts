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
    }
  }
}
