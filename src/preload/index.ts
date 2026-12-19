import { contextBridge, ipcRenderer } from 'electron'
import type { IpcChannel, IpcResult } from '../shared/ipc'
import { createPlannerApi } from './api'

const plannerApi = createPlannerApi(
  <T>(channel: IpcChannel, ...args: readonly unknown[]) =>
    ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<T>>
)

contextBridge.exposeInMainWorld('planner', plannerApi)
