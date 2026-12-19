import type { Page } from '@playwright/test'
import type { FinancePageData } from '../../src/shared/finance'
import type { HabitOverview } from '../../src/shared/habits'
import type { PlannerApi } from '../../src/shared/ipc'
import type { ModuleDefinition, ModulePageData } from '../../src/shared/modules'
import type { WishRecord } from '../../src/shared/wishes'
import type { YearPageData } from '../../src/shared/period'
import { currentMonthKey, todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { getModulePage, openModule, getModuleDefinitions } from './module-helpers'
import { openSettings, openYear } from './period-helpers'

async function getFinancePage(page: Page, month: string): Promise<FinancePageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.finance.getPage(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, month)
}

async function getWishes(page: Page): Promise<WishRecord[]> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.wishes.getPage()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data.wishes
  })
}

async function getYear(page: Page, year: string): Promise<YearPageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.year.get(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, year)
}

async function getHabitOverview(page: Page): Promise<HabitOverview> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.getOverview()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  })
}

async function deleteAllHabits(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const overview = await planner.habits.getOverview()
    if (!overview.ok) {
      throw new Error(overview.error.message)
    }
    for (const habit of overview.data.habits) {
      const result = await planner.habits.delete(habit.id)
      if (!result.ok) {
        throw new Error(result.error.message)
      }
    }
  })
}

test.describe('M8 D13 ruled notebook empty states', () => {
  test('E2E-EMPTY-01 empty lists are ruled notebooks and save inline with Enter or blur', async ({
    planner
  }) => {
    const { page } = planner
    const today = todayKey()
    const month = currentMonthKey()
    const year = today.slice(0, 4)

    await openModule(page, 'books', '阅读记录')
    await expect(page.getByTestId('module-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('module-empty-input').fill('小王子')
    await page.getByTestId('module-empty-input').press('Enter')
    await expect(page.getByTestId('module-empty')).toHaveCount(0)
    await expect
      .poll(async () => (await getModulePage(page, 'books')).items.length)
      .toBe(1)
    const books = await getModulePage(page, 'books')
    expect(books.items[0]).toMatchObject({
      title: '小王子',
      extra: { book_type: '未分类', finish_date: today }
    })

    await page.getByTestId('nav-item-finance').click()
    await expect(page.getByTestId('finance-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('finance-empty-input').fill('28.50')
    await page.getByTestId('finance-empty-input').press('Tab')
    await expect
      .poll(async () => (await getFinancePage(page, month)).records.length)
      .toBe(1)
    const finance = await getFinancePage(page, month)
    expect(finance.records[0]).toMatchObject({
      type: '支出',
      category: '其他',
      amount: 2850,
      recordDate: today
    })

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wish-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('wish-empty-input').fill('学会做一道新菜')
    await page.getByTestId('wish-empty-input').press('Enter')
    await expect
      .poll(async () => (await getWishes(page)).map((wish) => wish.content))
      .toContain('学会做一道新菜')

    await openYear(page, year)
    await expect(page.getByTestId('year-goals-empty')).toBeVisible({ timeout: 30_000 })
    const goalInput = page.getByTestId('year-goal-empty-input')
    await goalInput.fill('这个目标先取消')
    await goalInput.press('Escape')
    await expect(goalInput).toHaveValue('')
    expect((await getYear(page, year)).goals).toEqual([])
    await goalInput.fill('完成一次半程马拉松')
    await goalInput.press('Enter')
    await expect
      .poll(async () => (await getYear(page, year)).goals.map((goal) => goal.text))
      .toEqual(['完成一次半程马拉松'])

    await openSettings(page)
    await expect(page.getByTestId('rewards-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('rewards-empty-input').fill('周末看一场电影')
    await page.getByTestId('rewards-empty-input').press('Enter')
    await expect
      .poll(async () => (await getHabitOverview(page)).rewards.map((reward) => reward.text))
      .toContain('周末看一场电影')

    await expect(page.getByTestId('custom-module-empty-input')).toBeVisible()
    await page.getByTestId('custom-module-empty-input').fill('咖啡手记')
    await page.getByTestId('custom-module-empty-input').press('Enter')
    await expect
      .poll(async () =>
        (await getModuleDefinitions(page)).some(
          (module: ModuleDefinition) => module.kind === 'custom' && module.name === '咖啡手记'
        )
      )
      .toBe(true)

    await deleteAllHabits(page)
    await page.reload()
    await openSettings(page)
    await expect(page.getByTestId('habits-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('habits-empty-input').fill('早睡')
    await page.getByTestId('habits-empty-input').press('Enter')
    await expect
      .poll(async () => (await getHabitOverview(page)).habits.map((habit) => habit.name))
      .toContain('早睡')
  })

  test('E2E-ACPT-11 empty daily habits and matrix are ruled notebooks and accept inline entries', async ({
    planner
  }) => {
    const { page } = planner

    await deleteAllHabits(page)

    await page.getByTestId('nav-item-day').click()
    await expect(page.getByTestId('daily-habit-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('daily-habit-empty-input').fill('早睡')
    await page.getByTestId('daily-habit-empty-input').press('Enter')
    await expect
      .poll(async () => (await getHabitOverview(page)).habits.map((habit) => habit.name))
      .toContain('早睡')

    await deleteAllHabits(page)
    await page.getByTestId('nav-item-matrix').click()
    await expect(page.getByTestId('matrix-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('matrix-empty-input').fill('晨间拉伸')
    await page.getByTestId('matrix-empty-input').press('Enter')
    await expect
      .poll(async () => (await getHabitOverview(page)).habits.map((habit) => habit.name))
      .toContain('晨间拉伸')
  })
})
