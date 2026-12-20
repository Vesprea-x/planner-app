import { describe, expect, it } from 'vitest'
import { createPlannerApi, type PlannerInvoke } from '../../src/preload/api'
import type { CreateHabitInput, CreateRewardInput } from '../../src/shared/habits'
import type {
  CreateCustomModuleInput,
  CreateModuleItemInput,
  DeleteCustomModuleInput,
  DeleteModuleItemInput,
  UpdateModuleDefinitionInput,
  UpdateModuleItemInput
} from '../../src/shared/modules'
import type {
  CleanupAttachmentsInput,
  ImportAttachmentsInput
} from '../../src/shared/attachments'
import type {
  CreateFinanceInput,
  DeleteFinanceInput,
  UpdateFinanceInput
} from '../../src/shared/finance'
import type {
  CreateWishInput,
  DeleteWishInput,
  SetManualWishInput,
  UpdateWishInput
} from '../../src/shared/wishes'
import type { SetBackupDirectoryInput, SetThemeInput } from '../../src/shared/settings'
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

    expect(Object.keys(api).sort()).toEqual([
      'app',
      'attachments',
      'daily',
      'database',
      'diary',
      'finance',
      'habits',
      'matrix',
      'modules',
      'month',
      'rewards',
      'settings',
      'tasks',
      'week',
      'wishes',
      'year'
    ])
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
    expect(Object.keys(api.habits)).toEqual([
      'getOverview',
      'create',
      'update',
      'delete',
      'setPeriodCount'
    ])
    expect(Object.keys(api.tasks)).toEqual(['add', 'toggle', 'update', 'delete', 'recordWish'])
    expect(Object.keys(api.diary)).toEqual(['getPage', 'create', 'update', 'delete'])
    expect(Object.keys(api.rewards)).toEqual(['create', 'update', 'delete'])
    expect(Object.keys(api.week)).toEqual(['get', 'savePlan', 'saveNote'])
    expect(Object.keys(api.month)).toEqual(['get', 'saveNote'])
    expect(Object.keys(api.year)).toEqual(['get', 'saveGoals', 'saveSummary'])
    expect(Object.keys(api.modules)).toEqual([
      'getPage',
      'createItem',
      'updateItem',
      'deleteItem',
      'getDefinitions',
      'createCustomModule',
      'updateModuleDefinition',
      'deleteCustomModule'
    ])
    expect(Object.keys(api.attachments)).toEqual(['importFiles', 'preview', 'open', 'cleanup'])
    expect(Object.keys(api.finance)).toEqual([
      'getPage',
      'createRecord',
      'updateRecord',
      'deleteRecord'
    ])
    expect(Object.keys(api.wishes)).toEqual([
      'getPage',
      'evaluate',
      'create',
      'update',
      'delete',
      'setManualAchieved',
      'onChanged'
    ])
    expect(Object.keys(api.matrix)).toEqual(['get'])
    expect(Object.keys(api.settings)).toEqual([
      'get',
      'setTheme',
      'setBackupDirectory',
      'runBackup',
      'getBackupStatus',
      'exportJson',
      'exportCsv'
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

    const weekStart = '2026-12-28'
    const month = '2026-12'
    const year = '2026'
    const restAllowance = { daily: 0, weekly: 1, monthly: 0, yearly: 0 }
    const habitInput: CreateHabitInput = { name: '晨跑', scope: ['weekly'], restAllowance }
    const rewardInput: CreateRewardInput = {
      text: '休息一下',
      period: 'weekly',
      requireAll: true,
      habitIds: [2]
    }
    await api.habits.getOverview()
    await api.habits.create({ ...habitInput, rewardIds: [] })
    await api.habits.update({ id: 2, name: habitInput.name, scope: ['weekly'], restAllowance, rewardIds: [] })
    await api.habits.delete(2)
    await api.rewards.create(rewardInput)
    await api.rewards.update({ id: 3, ...rewardInput, requireAll: false })
    await api.rewards.delete(3)
    await api.week.get(date)
    await api.week.savePlan({ date, text: '读完一章' })
    await api.week.saveNote({ weekStart, text: '本周总结' })
    await api.month.get(month)
    await api.month.saveNote({ month, text: '月度总结' })
    await api.year.get(year)
    await api.year.saveGoals({ year, goals: [{ id: 'g1', text: '读完 12 本书' }] })
    await api.year.saveSummary({ year, summary: '充实的一年' })

    const moduleCreateInput: CreateModuleItemInput = {
      moduleKey: 'books',
      title: '一本小书',
      extra: { book_type: '小说', finish_date: '2026-12-19' },
      reflection: '读完了',
      photoPaths: ['attachments/cover.png']
    }
    const moduleUpdateInput: UpdateModuleItemInput = {
      id: 4,
      moduleKey: 'books',
      title: '一本小书',
      extra: { book_type: '小说', finish_date: '2026-12-20' },
      reflection: '还想再读',
      photoPaths: ['attachments/cover.png']
    }
    const moduleDeleteInput: DeleteModuleItemInput = {
      moduleKey: 'books',
      id: 4,
      deleteFiles: true
    }
    const attachmentImportInput: ImportAttachmentsInput = {
      files: [
        { name: '封面.png', data: new Uint8Array([1, 2, 3]) },
        { name: '读书笔记.txt', data: new Uint8Array([4, 5]) }
      ],
      existingCount: 0
    }
    const attachmentCleanupInput: CleanupAttachmentsInput = {
      paths: ['attachments/one.png', 'attachments/two.txt']
    }

    await api.modules.getPage('books')
    await api.modules.createItem(moduleCreateInput)
    await api.modules.updateItem(moduleUpdateInput)
    await api.modules.deleteItem(moduleDeleteInput)
    await api.attachments.importFiles(attachmentImportInput)
    await api.attachments.preview('attachments/one.png')
    await api.attachments.open('attachments/one.png')
    await api.attachments.cleanup(attachmentCleanupInput)

    const financeInput: CreateFinanceInput = {
      type: '支出',
      category: '餐饮',
      amount: 12345,
      place: '楼下小馆',
      recordDate: date,
      note: '午饭',
      photoPaths: []
    }
    const financeUpdateInput: UpdateFinanceInput = {
      id: 5,
      ...financeInput,
      amount: 12999
    }
    const financeDeleteInput: DeleteFinanceInput = { id: 5, deleteFiles: true }
    await api.finance.getPage(month)
    await api.finance.createRecord(financeInput)
    await api.finance.updateRecord(financeUpdateInput)
    await api.finance.deleteRecord(financeDeleteInput)

    const customModuleCreateInput: CreateCustomModuleInput = {
      name: '咖啡',
      fields: [{ label: '产地', type: 'text', required: false }]
    }
    const customModuleDeleteInput: DeleteCustomModuleInput = {
      moduleKey: 'custom-00000000-0000-4000-8000-000000000000',
      deleteFiles: true
    }
    const moduleDefinitionUpdateInput: UpdateModuleDefinitionInput = {
      moduleKey: 'books',
      name: '阅读书单',
      description: '读过的书都收在这里。'
    }
    await api.modules.getDefinitions()
    await api.modules.createCustomModule(customModuleCreateInput)
    await api.modules.updateModuleDefinition(moduleDefinitionUpdateInput)
    await api.modules.deleteCustomModule(customModuleDeleteInput)

    const wishCreateInput: CreateWishInput = {
      content: '本月读书全勤',
      condition: { type: 'habit', habitIds: [1], period: 'monthly', requireAll: true }
    }
    const wishUpdateInput: UpdateWishInput = {
      id: 6,
      content: '把手动心愿标记完成',
      condition: { type: 'manual' }
    }
    const wishDeleteInput: DeleteWishInput = { id: 6 }
    const wishManualInput: SetManualWishInput = { id: 6, achieved: true }
    await api.wishes.getPage()
    await api.wishes.evaluate()
    await api.wishes.create(wishCreateInput)
    await api.wishes.update(wishUpdateInput)
    await api.wishes.delete(wishDeleteInput)
    await api.wishes.setManualAchieved(wishManualInput)
    await api.matrix.get(month)

    const themeInput: SetThemeInput = { base: 'dark', schemeId: 'tri-01' }
    const backupDirectoryInput: SetBackupDirectoryInput = { directory: 'C:\\planner-backups' }
    await api.settings.get()
    await api.settings.setTheme(themeInput)
    await api.settings.setBackupDirectory(backupDirectoryInput)
    await api.settings.runBackup()
    await api.settings.getBackupStatus()
    await api.settings.exportJson()
    await api.settings.exportCsv()

    const periodCheckInput = {
      habitId: 1,
      period: 'weekly' as const,
      periodKey: '2026-12-14',
      count: 1
    }
    const planAddInput = { period: 'daily' as const, periodKey: date, title: '写周报' }
    const planUpdateInput = { id: 7, title: '写周报（已归档）' }
    const diaryCreateInput = { entryDate: date, title: '周末随想', content: '慢一点。' }
    const diaryUpdateInput = { ...diaryCreateInput, id: 9, content: '再慢一点。' }
    await api.habits.setPeriodCount(periodCheckInput)
    await api.tasks.add(planAddInput)
    await api.tasks.toggle({ id: 7 })
    await api.tasks.update(planUpdateInput)
    await api.tasks.recordWish({ id: 7 })
    await api.tasks.delete({ id: 7 })
    await api.diary.getPage()
    await api.diary.create(diaryCreateInput)
    await api.diary.update(diaryUpdateInput)
    await api.diary.delete({ id: 9 })

    expect(calls).toEqual([
      { channel: IPC_CHANNELS.appInfo, args: [] },
      { channel: IPC_CHANNELS.databaseStatus, args: [] },
      { channel: IPC_CHANNELS.dailyGet, args: [date] },
      { channel: IPC_CHANNELS.dailySetStatus, args: [{ date, key: 'weather', value: 1 }] },
      { channel: IPC_CHANNELS.dailySaveTimeline, args: [{ date, notes }] },
      { channel: IPC_CHANNELS.dailySaveFreeNotes, args: [{ date, text: '今天很好' }] },
      { channel: IPC_CHANNELS.dailySetHabitState, args: [{ habitId: 1, date, state: 'done' }] },
      { channel: IPC_CHANNELS.dailySetHabitFocus, args: [{ habitId: 1, date, isFocus: true }] },
      { channel: IPC_CHANNELS.habitsOverview, args: [] },
      {
        channel: IPC_CHANNELS.habitsCreate,
        args: [{ ...habitInput, rewardIds: [] }]
      },
      {
        channel: IPC_CHANNELS.habitsUpdate,
        args: [{ id: 2, name: habitInput.name, scope: ['weekly'], restAllowance, rewardIds: [] }]
      },
      { channel: IPC_CHANNELS.habitsDelete, args: [2] },
      { channel: IPC_CHANNELS.rewardsCreate, args: [rewardInput] },
      {
        channel: IPC_CHANNELS.rewardsUpdate,
        args: [{ id: 3, ...rewardInput, requireAll: false }]
      },
      { channel: IPC_CHANNELS.rewardsDelete, args: [3] },
      { channel: IPC_CHANNELS.weekGet, args: [date] },
      { channel: IPC_CHANNELS.weekSavePlan, args: [{ date, text: '读完一章' }] },
      { channel: IPC_CHANNELS.weekSaveNote, args: [{ weekStart, text: '本周总结' }] },
      { channel: IPC_CHANNELS.monthGet, args: [month] },
      { channel: IPC_CHANNELS.monthSaveNote, args: [{ month, text: '月度总结' }] },
      { channel: IPC_CHANNELS.yearGet, args: [year] },
      { channel: IPC_CHANNELS.yearSaveGoals, args: [{ year, goals: [{ id: 'g1', text: '读完 12 本书' }] }] },
      { channel: IPC_CHANNELS.yearSaveSummary, args: [{ year, summary: '充实的一年' }] },
      { channel: IPC_CHANNELS.modulesGet, args: ['books'] },
      { channel: IPC_CHANNELS.modulesCreateItem, args: [moduleCreateInput] },
      { channel: IPC_CHANNELS.modulesUpdateItem, args: [moduleUpdateInput] },
      { channel: IPC_CHANNELS.modulesDeleteItem, args: [moduleDeleteInput] },
      { channel: IPC_CHANNELS.attachmentsImport, args: [attachmentImportInput] },
      { channel: IPC_CHANNELS.attachmentsPreview, args: ['attachments/one.png'] },
      { channel: IPC_CHANNELS.attachmentsOpen, args: ['attachments/one.png'] },
      { channel: IPC_CHANNELS.attachmentsCleanup, args: [attachmentCleanupInput] },
      { channel: IPC_CHANNELS.financeGet, args: [month] },
      { channel: IPC_CHANNELS.financeCreateRecord, args: [financeInput] },
      { channel: IPC_CHANNELS.financeUpdateRecord, args: [financeUpdateInput] },
      { channel: IPC_CHANNELS.financeDeleteRecord, args: [financeDeleteInput] },
      { channel: IPC_CHANNELS.modulesGetDefinitions, args: [] },
      { channel: IPC_CHANNELS.modulesCreateCustomModule, args: [customModuleCreateInput] },
      { channel: IPC_CHANNELS.modulesUpdateDefinition, args: [moduleDefinitionUpdateInput] },
      { channel: IPC_CHANNELS.modulesDeleteCustomModule, args: [customModuleDeleteInput] },
      { channel: IPC_CHANNELS.wishesGet, args: [] },
      { channel: IPC_CHANNELS.wishesEvaluate, args: [] },
      { channel: IPC_CHANNELS.wishesCreate, args: [wishCreateInput] },
      { channel: IPC_CHANNELS.wishesUpdate, args: [wishUpdateInput] },
      { channel: IPC_CHANNELS.wishesDelete, args: [wishDeleteInput] },
      { channel: IPC_CHANNELS.wishesSetManualAchieved, args: [wishManualInput] },
      { channel: IPC_CHANNELS.matrixGet, args: [month] },
      { channel: IPC_CHANNELS.settingsGet, args: [] },
      { channel: IPC_CHANNELS.settingsSetTheme, args: [themeInput] },
      { channel: IPC_CHANNELS.settingsSetBackupDirectory, args: [backupDirectoryInput] },
      { channel: IPC_CHANNELS.settingsRunBackup, args: [] },
      { channel: IPC_CHANNELS.settingsGetBackupStatus, args: [] },
      { channel: IPC_CHANNELS.settingsExportJson, args: [] },
      { channel: IPC_CHANNELS.settingsExportCsv, args: [] },
      { channel: IPC_CHANNELS.habitsSetPeriodCount, args: [periodCheckInput] },
      { channel: IPC_CHANNELS.tasksAdd, args: [planAddInput] },
      { channel: IPC_CHANNELS.tasksToggle, args: [{ id: 7 }] },
      { channel: IPC_CHANNELS.tasksUpdate, args: [planUpdateInput] },
      { channel: IPC_CHANNELS.tasksRecordWish, args: [{ id: 7 }] },
      { channel: IPC_CHANNELS.tasksDelete, args: [{ id: 7 }] },
      { channel: IPC_CHANNELS.diaryGetPage, args: [] },
      { channel: IPC_CHANNELS.diaryCreate, args: [diaryCreateInput] },
      { channel: IPC_CHANNELS.diaryUpdate, args: [diaryUpdateInput] },
      { channel: IPC_CHANNELS.diaryDelete, args: [{ id: 9 }] }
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
