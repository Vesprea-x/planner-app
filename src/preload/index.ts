import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { IpcChannel, IpcResult } from '../shared/ipc'
import { createPlannerApi } from './api'

const plannerApi = createPlannerApi(
  <T>(channel: IpcChannel, ...args: readonly unknown[]) =>
    ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<T>>,
  (channel, listener) => {
    const handler = (_event: IpcRendererEvent, payload: unknown): void => {
      listener(payload)
    }
    ipcRenderer.on(channel, handler)
    return () => {
      ipcRenderer.removeListener(channel, handler)
    }
  }
)

contextBridge.exposeInMainWorld('planner', plannerApi)
