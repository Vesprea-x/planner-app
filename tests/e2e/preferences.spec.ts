import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import Database from 'better-sqlite3'
import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './planner-fixture'
import { openSettings } from './period-helpers'
import { openDay } from './daily-helpers'
import type { PlannerApi } from '../../src/shared/ipc'
import { todayKey } from '../../src/shared/date'
import { contrastRatio, resolveTheme } from '../../src/shared/theme'

async function openPreferences(page: Page): Promise<void> {
  await openSettings(page)
  await expect(page.getByTestId('theme-preferences')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('backup-preferences')).toBeVisible()
}

async function readCssVars(page: Page): Promise<{
  primary: string
  secondary: string
  background: string
  text: string
  panel: string
}> {
  return page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    const read = (name: string): string => style.getPropertyValue(name).trim()
    return {
      primary: read('--planner-primary'),
      secondary: read('--planner-secondary'),
      background: read('--planner-background'),
      text: read('--planner-text'),
      panel: read('--planner-panel')
    }
  })
}

async function setSaveDialog(
  electronApp: ElectronApplication,
  filePath: string | null
): Promise<void> {
  await electronApp.evaluate(({ dialog }, target) => {
    const stub = dialog as unknown as {
      showSaveDialog: (...args: unknown[]) => Promise<{ canceled: boolean; filePath: string }>
    }
    stub.showSaveDialog = async () =>
      target
        ? { canceled: false, filePath: target }
        : { canceled: true, filePath: '' }
  }, filePath)
}

test.describe('M7 themes, backup, export and performance', () => {
  test('E2E-THEME-01 switches base and scheme, applies CSS variables and persists', async ({
    planner
  }) => {
    const { page } = planner
    await openPreferences(page)

    await expect(page.getByText('选择基础档和配色方案', { exact: false })).toHaveCount(0)
    await expect(page.getByText('每天首次打开应用时自动生成', { exact: false })).toHaveCount(0)
    await expect(page.getByTestId('export-attachment-notice')).toHaveCount(0)
    await expect(page.getByTestId('theme-base-light')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-testid^="theme-scheme-"]')).toHaveCount(41)

    await page.getByTestId('theme-scheme-tri-01').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.themeScheme))
      .toBe('tri-01')
    const lightVars = await readCssVars(page)
    const lightExpected = resolveTheme('light', 'tri-01')
    expect(lightVars.primary.toLowerCase()).toBe(lightExpected.primary.toLowerCase())
    expect(lightVars.secondary.toLowerCase()).toBe(lightExpected.secondary.toLowerCase())
    expect(lightVars.background.toLowerCase()).toBe(lightExpected.background.toLowerCase())
    expect(contrastRatio(lightVars.text, lightVars.background)).toBeGreaterThanOrEqual(4.5)

    await page.getByTestId('theme-base-dark').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark')
    await expect(page.getByTestId('theme-save-status')).toHaveCount(0)
    const darkVars = await readCssVars(page)
    const darkExpected = resolveTheme('dark', 'tri-01')
    expect(darkVars.primary.toLowerCase()).toBe(darkExpected.primary.toLowerCase())
    expect(darkVars.secondary.toLowerCase()).toBe(darkExpected.secondary.toLowerCase())
    expect(darkVars.background.toLowerCase()).toBe(darkExpected.background.toLowerCase())
    expect(darkVars.text.toLowerCase()).toBe(darkExpected.text.toLowerCase())
    expect(contrastRatio(darkVars.text, darkVars.background)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(darkVars.text, darkVars.panel)).toBeGreaterThanOrEqual(4.5)

    await page.reload()
    await expect(page.getByTestId('theme-preferences')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark')
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.themeScheme))
      .toBe('tri-01')
    await expect(page.getByTestId('theme-base-dark')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('theme-scheme-tri-01')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('theme-current-name')).toContainText('三色 01')

    const persisted = await page.evaluate(async () => {
      const plannerApi = (window as unknown as { planner: PlannerApi }).planner
      const result = await plannerApi.settings.get()
      if (!result.ok) throw new Error(result.error.message)
      return { base: result.data.themeBase, scheme: result.data.themeScheme }
    })
    expect(persisted).toEqual({ base: 'dark', scheme: 'tri-01' })
  })

  test('E2E-BACKUP-01 saves to a custom directory, reports errors and resets to default', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    await openPreferences(page)
    const today = todayKey(new Date())
    const fileName = `planner-${today.replaceAll('-', '')}.db`
    const customDirectory = join(userDataDir, 'custom-backups')
    const defaultDirectory = join(userDataDir, 'planner-data', 'backups')

    await page.getByTestId('backup-directory-input').fill(customDirectory)
    await page.getByTestId('backup-directory-save').click()
    await expect(page.getByTestId('backup-effective-directory')).toHaveText(
      resolve(customDirectory)
    )
    await expect(page.getByTestId('backup-status-file')).toHaveText(fileName)
    await expect.poll(() => existsSync(join(customDirectory, fileName))).toBe(true)

    const blocked = join(userDataDir, 'blocked-backup-path')
    writeFileSync(blocked, 'file, not a directory')
    await page.getByTestId('backup-directory-input').fill(join(blocked, 'nested'))
    await page.getByTestId('backup-directory-save').click()
    await expect(page.getByTestId('backup-error')).toContainText('备份目录不可写')
    await expect(page.getByTestId('backup-effective-directory')).toHaveText(
      resolve(customDirectory)
    )

    await page.getByTestId('backup-directory-reset').click()
    await expect(page.getByTestId('backup-effective-directory')).toHaveText(
      resolve(defaultDirectory)
    )
    await expect.poll(() => existsSync(join(defaultDirectory, fileName))).toBe(true)
  })

  test('E2E-EXPORT-01 exports JSON and CSV through the save dialog and handles cancel', async ({
    planner
  }) => {
    const { page, userDataDir, electronApp } = planner
    await openPreferences(page)

    const today = todayKey(new Date())
    await page.evaluate(async (recordDate) => {
      const plannerApi = (window as unknown as { planner: PlannerApi }).planner
      const result = await plannerApi.finance.createRecord({
        type: '支出',
        category: '餐饮',
        amount: 2880,
        place: '街角小馆',
        recordDate,
        note: '午饭'
      })
      if (!result.ok) throw new Error(result.error.message)
    }, today)

    const jsonPath = join(userDataDir, 'export-test.json')
    await setSaveDialog(electronApp, jsonPath)
    await page.getByTestId('export-json').click()
    await expect(page.getByTestId('export-status')).toContainText('已导出到：')
    await expect.poll(() => existsSync(jsonPath)).toBe(true)
    const snapshot = JSON.parse(readFileSync(jsonPath, 'utf8')) as {
      schema_version: number
      finance: Array<{
        type: string
        category: string
        amount: number
        place: string
        record_date: string
      }>
    }
    expect(snapshot.schema_version).toBe(3)
    expect(snapshot.finance).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: '支出',
          category: '餐饮',
          amount: 2880,
          place: '街角小馆',
          record_date: today
        })
      ])
    )

    const csvPath = join(userDataDir, 'export-test.csv')
    await setSaveDialog(electronApp, csvPath)
    await page.getByTestId('export-csv').click()
    await expect.poll(() => existsSync(csvPath)).toBe(true)
    const csvBytes = readFileSync(csvPath)
    expect(Array.from(csvBytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    const csvText = csvBytes.toString('utf8')
    expect(csvText).toContain('日期,类型,分类,金额(元),地点,备注\r\n')
    expect(csvText).toContain('支出,餐饮,28.80,街角小馆,午饭')

    await setSaveDialog(electronApp, null)
    await page.getByTestId('export-json').click()
    await expect(page.getByTestId('export-status')).toHaveText('已取消导出')
  })

  test('E2E-ACPT-10 switches theme bases and prunes old backups', async ({ planner }) => {
    const { page, userDataDir } = planner
    await openPreferences(page)

    await page.getByTestId('theme-base-dark').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark')
    await page.getByTestId('theme-scheme-dual-08').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.themeScheme))
      .toBe('dual-08')
    await page.getByTestId('theme-base-light').click()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('light')

    const backupDirectory = join(userDataDir, 'acceptance-backups')
    mkdirSync(backupDirectory, { recursive: true })
    for (let day = 1; day <= 9; day += 1) {
      writeFileSync(
        join(backupDirectory, `planner-2019110${day}.db`),
        `old backup ${day}`
      )
    }

    await page.getByTestId('backup-directory-input').fill(backupDirectory)
    await page.getByTestId('backup-directory-save').click()
    await expect(page.getByTestId('backup-effective-directory')).toHaveText(
      resolve(backupDirectory)
    )
    await expect
      .poll(
        () =>
          readdirSync(backupDirectory).filter(
            (name) => name.startsWith('planner-') && name.endsWith('.db')
          ).length
      )
      .toBe(7)
    const names = readdirSync(backupDirectory)
    expect(names).toContain('planner-20191109.db')
    expect(names).not.toContain('planner-20191101.db')
    await expect(page.getByTestId('backup-status-result')).toContainText('清理 3 份旧备份')
  })

  test('E2E-PERF-01 keeps month switching and check-in responsive with 500 logs', async ({
    planner
  }) => {
    test.setTimeout(120_000)
    const { page, userDataDir } = planner
    const databasePath = join(userDataDir, 'planner-data', 'planner.db')
    const db = new Database(databasePath)
    db.pragma('busy_timeout = 5000')

    const habitRows = db
      .prepare('SELECT id FROM habits ORDER BY id LIMIT 2')
      .all() as Array<{ id: number }>
    expect(habitRows).toHaveLength(2)
    const insert = db.prepare(
      'INSERT OR IGNORE INTO habit_logs (habit_id, date, completed, is_rest_day) VALUES (?, ?, 1, 0)'
    )
    const seed = db.transaction(() => {
      for (let index = 0; index < 365; index += 1) {
        const date = new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10)
        insert.run(habitRows[0].id, date)
        if (index < 135) insert.run(habitRows[1].id, date)
      }
    })
    seed()
    const logCount = (db.prepare('SELECT COUNT(*) AS count FROM habit_logs').get() as {
      count: number
    }).count
    db.close()
    expect(logCount).toBe(500)

    await expect(page.getByTestId('home-page')).toBeVisible({ timeout: 30_000 })
    const beforeMonth = await page.getByTestId('calendar-month').getAttribute('data-month')
    const monthSwitchStarted = Date.now()
    await page.getByTestId('calendar-next').click()
    await expect
      .poll(() => page.getByTestId('calendar-month').getAttribute('data-month'))
      .not.toBe(beforeMonth)
    const monthSwitchMs = Date.now() - monthSwitchStarted

    const today = todayKey(new Date())
    await openDay(page, today)
    const habitId = habitRows[0].id
    const row = page.getByTestId(`habit-row-${habitId}`)
    const beforeState = await row.getAttribute('data-state')
    const checkinStarted = Date.now()
    await page.getByTestId(`habit-checkbox-${habitId}`).click()
    await expect.poll(() => row.getAttribute('data-state')).not.toBe(beforeState)
    const checkinMs = Date.now() - checkinStarted

    console.log(
      'E2E-PERF-01',
      JSON.stringify({ logs: 500, monthSwitchMs, checkinMs })
    )
    expect(monthSwitchMs).toBeLessThan(1000)
    expect(checkinMs).toBeLessThan(1000)
  })
})
