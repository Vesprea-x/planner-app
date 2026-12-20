import { expect, test } from '@playwright/test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { PlannerApi } from '../../src/shared/ipc'
import { launchPlannerApp } from './launch-planner-app'

test('E2E-SMOKE-01 opens the built app with isolated userData, secure window and a ready database', async () => {
  const userDataDir = mkdtempSync(join(tmpdir(), 'e-planner-e2e-'))
  let electronApp: Awaited<ReturnType<typeof launchPlannerApp>> | undefined

  try {
    electronApp = await launchPlannerApp(userDataDir)

    const page = await electronApp.firstWindow()
    await page.waitForLoadState('domcontentloaded')

    await expect(page.getByTestId('app-title')).toHaveText('电子计划本')
    await expect(page.getByTestId('schema-version')).toHaveText('3', { timeout: 30_000 })
    await expect(page.getByTestId('database-path')).toContainText('planner.db')
    await expect(page.getByTestId('startup-error')).toHaveCount(0)

    const mainUserData = await electronApp.evaluate(({ app }) => app.getPath('userData'))
    expect(resolve(mainUserData).toLowerCase()).toBe(resolve(userDataDir).toLowerCase())

    const appName = await electronApp.evaluate(({ app }) => app.getName())

    const webPreferences = await electronApp.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      if (!window) {
        return null
      }
      const contents = window.webContents as unknown as {
        getLastWebPreferences: () => Record<string, unknown>
      }
      return contents.getLastWebPreferences()
    })
    expect(webPreferences).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    })

    const results = await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      return {
        info: await planner.app.getInfo(),
        status: await planner.database.getStatus()
      }
    })

    if (!results.info.ok) {
      throw new Error(results.info.error.message)
    }
    if (!results.status.ok) {
      throw new Error(results.status.error.message)
    }

    const info = results.info.data
    const status = results.status.data

    expect(info.name).toBe(appName)
    expect(info.version).toBe('0.1.0')
    expect(resolve(info.userDataPath).toLowerCase()).toBe(resolve(userDataDir).toLowerCase())
    expect(resolve(info.databasePath).toLowerCase()).toBe(
      resolve(join(userDataDir, 'planner-data', 'planner.db')).toLowerCase()
    )
    expect(existsSync(join(userDataDir, 'planner-data', 'attachments'))).toBe(true)
    expect(existsSync(join(userDataDir, 'planner-data', 'backups'))).toBe(true)
    expect(existsSync(join(userDataDir, 'databases'))).toBe(false)

    expect(status.schemaVersion).toBe(3)
    expect(status.journalMode).toBe('wal')
    expect(status.foreignKeysEnabled).toBe(true)
    expect(status.tables).toContain('schema_version')
    expect(status.tables).toHaveLength(18)

    const exposure = await page.evaluate(() => {
      const root = window as unknown as Record<string, unknown>
      const planner = root.planner as Record<string, unknown>
      return {
        hasRequire: typeof root.require,
        hasIpcRenderer: typeof root.ipcRenderer,
        hasGenericInvoke: typeof planner.invoke,
        hasNodeProcess: typeof (root.process as { versions?: { node?: string } } | undefined)?.versions
          ?.node,
        plannerKeys: Object.keys(planner).sort(),
        appMethods: Object.keys(planner.app as object),
        databaseMethods: Object.keys(planner.database as object),
        dailyMethods: Object.keys(planner.daily as object),
        habitsMethods: Object.keys(planner.habits as object),
        tasksMethods: Object.keys(planner.tasks as object),
        diaryMethods: Object.keys(planner.diary as object),
        rewardsMethods: Object.keys(planner.rewards as object),
        weekMethods: Object.keys(planner.week as object),
        monthMethods: Object.keys(planner.month as object),
        yearMethods: Object.keys(planner.year as object),
        modulesMethods: Object.keys(planner.modules as object),
        attachmentsMethods: Object.keys(planner.attachments as object),
        financeMethods: Object.keys(planner.finance as object),
        wishesMethods: Object.keys(planner.wishes as object),
        matrixMethods: Object.keys(planner.matrix as object),
        settingsMethods: Object.keys(planner.settings as object)
      }
    })

    expect(exposure.hasRequire).toBe('undefined')
    expect(exposure.hasIpcRenderer).toBe('undefined')
    expect(exposure.hasGenericInvoke).toBe('undefined')
    expect(exposure.hasNodeProcess).toBe('undefined')
    expect(exposure.plannerKeys).toEqual([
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
    expect(exposure.appMethods).toEqual(['getInfo'])
    expect(exposure.databaseMethods).toEqual(['getStatus'])
    expect(exposure.dailyMethods).toEqual([
      'get',
      'setStatus',
      'saveTimeline',
      'saveFreeNotes',
      'setHabitState',
      'setHabitFocus'
    ])
    expect(exposure.habitsMethods).toEqual([
      'getOverview',
      'create',
      'update',
      'delete',
      'setPeriodCount'
    ])
    expect(exposure.tasksMethods).toEqual(['add', 'toggle', 'update', 'delete', 'recordWish'])
    expect(exposure.diaryMethods).toEqual(['getPage', 'create', 'update', 'delete'])
    expect(exposure.rewardsMethods).toEqual(['create', 'update', 'delete'])
    expect(exposure.weekMethods).toEqual(['get', 'savePlan', 'saveNote'])
    expect(exposure.monthMethods).toEqual(['get', 'saveNote'])
    expect(exposure.yearMethods).toEqual(['get', 'saveGoals', 'saveSummary'])
    expect(exposure.modulesMethods).toEqual([
      'getPage',
      'createItem',
      'updateItem',
      'deleteItem',
      'getDefinitions',
      'createCustomModule',
      'updateModuleDefinition',
      'deleteCustomModule'
    ])
    expect(exposure.attachmentsMethods).toEqual(['importFiles', 'preview', 'open', 'cleanup'])
    expect(exposure.financeMethods).toEqual([
      'getPage',
      'createRecord',
      'updateRecord',
      'deleteRecord'
    ])
    expect(exposure.wishesMethods).toEqual([
      'getPage',
      'evaluate',
      'create',
      'update',
      'delete',
      'setManualAchieved',
      'onChanged'
    ])
    expect(exposure.matrixMethods).toEqual(['get'])
    expect(exposure.settingsMethods).toEqual([
      'get',
      'setTheme',
      'setBackupDirectory',
      'runBackup',
      'getBackupStatus',
      'exportJson',
      'exportCsv'
    ])

    const screenshotPath = process.env.E_PLANNER_E2E_SCREENSHOT_PATH
    if (screenshotPath) {
      await page.screenshot({ path: screenshotPath })
    }
  } finally {
    if (electronApp) {
      await electronApp.close().catch(() => undefined)
    }
    rmSync(userDataDir, { recursive: true, force: true })
  }
})
