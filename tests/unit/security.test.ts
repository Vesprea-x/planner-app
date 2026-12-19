import { describe, expect, it } from 'vitest'
import { createPlannerApi, type PlannerInvoke } from '../../src/preload/api'
import { getWindowOptions } from '../../src/main/window-options'
import { WINDOW_SECURITY } from '../../src/shared/security'
import {
  ALLOWED_IPC_CHANNELS,
  IPC_CHANNELS,
  type IpcChannel,
  type IpcResult
} from '../../src/shared/ipc'

describe('M0 bridge and window policy', () => {
  it('IT-SECURITY-01 exposes only the fixed planner channels and secure window options', async () => {
    const calls: { channel: IpcChannel; args: unknown[] }[] = []
    const invoke: PlannerInvoke = async <T>(
      channel: IpcChannel,
      ...args: readonly unknown[]
    ): Promise<IpcResult<T>> => {
      calls.push({ channel, args: [...args] })
      return { ok: true, data: { channel } as unknown as T }
    }

    const api = createPlannerApi(invoke)

    expect(Object.keys(api).sort()).toEqual(['app', 'database'])
    expect(Object.keys(api.app)).toEqual(['getInfo'])
    expect(Object.keys(api.database)).toEqual(['getStatus'])
    expect((api as unknown as Record<string, unknown>).invoke).toBeUndefined()
    expect((api as unknown as Record<string, unknown>).ipcRenderer).toBeUndefined()

    expect(await api.app.getInfo()).toEqual({
      ok: true,
      data: { channel: IPC_CHANNELS.appInfo }
    })
    expect(await api.database.getStatus()).toEqual({
      ok: true,
      data: { channel: IPC_CHANNELS.databaseStatus }
    })

    expect(calls).toEqual([
      { channel: IPC_CHANNELS.appInfo, args: [] },
      { channel: IPC_CHANNELS.databaseStatus, args: [] }
    ])
    expect([...ALLOWED_IPC_CHANNELS].sort()).toEqual(
      [IPC_CHANNELS.appInfo, IPC_CHANNELS.databaseStatus].sort()
    )

    const options = getWindowOptions('C:/app/out/preload/index.js')
    expect(options.webPreferences).toMatchObject({
      preload: 'C:/app/out/preload/index.js',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false
    })
    expect(Object.isFrozen(WINDOW_SECURITY)).toBe(true)
  })
})
