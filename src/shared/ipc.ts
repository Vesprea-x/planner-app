export const IPC_CHANNELS = {
  appInfo: 'planner:app-info',
  databaseStatus: 'planner:database-status'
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
}
