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

    expect(Object.keys(api).sort()).toEqual(['app', 'daily', 'database'])
    expect(Object.keys(api.app)).toEqual(['getInfo'])
    expect(Object.keys(api.database)).toEqual(['getStatus'])
    expect(Object.keys(api.daily)).toEqual([
      'get',
      'setStatus',
      'saveTimeline',
      'saveFreeNotes',
      'setHabitState',
      'setHabitFocus'
    ])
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

    const date = '2026-12-19'
    const notes = [{ hour: 9, text: '整理桌面' }]
    await api.daily.get(date)
    await api.daily.setStatus({ date, key: 'weather', value: 1 })
    await api.daily.saveTimeline({ date, notes })
    await api.daily.saveFreeNotes({ date, text: '今天很好' })
    await api.daily.setHabitState({ habitId: 1, date, state: 'done' })
    await api.daily.setHabitFocus({ habitId: 1, date, isFocus: true })

    expect(calls).toEqual([
      { channel: IPC_CHANNELS.appInfo, args: [] },
      { channel: IPC_CHANNELS.databaseStatus, args: [] },
      { channel: IPC_CHANNELS.dailyGet, args: [date] },
      { channel: IPC_CHANNELS.dailySetStatus, args: [{ date, key: 'weather', value: 1 }] },
      { channel: IPC_CHANNELS.dailySaveTimeline, args: [{ date, notes }] },
      { channel: IPC_CHANNELS.dailySaveFreeNotes, args: [{ date, text: '今天很好' }] },
      { channel: IPC_CHANNELS.dailySetHabitState, args: [{ habitId: 1, date, state: 'done' }] },
      { channel: IPC_CHANNELS.dailySetHabitFocus, args: [{ habitId: 1, date, isFocus: true }] }
    ])
    expect([...ALLOWED_IPC_CHANNELS].sort()).toEqual(Object.values(IPC_CHANNELS).sort())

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
