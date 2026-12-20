import { expect, type Page } from '@playwright/test'
import type {
  CreateHabitInput,
  CreateRewardInput,
  HabitOverview,
  HabitRecord,
  RewardRecord
} from '../../src/shared/habits'
import type { PlannerApi } from '../../src/shared/ipc'
import type { MonthPageData, WeekPageData, YearPageData } from '../../src/shared/period'

export async function getHabitOverview(page: Page): Promise<HabitOverview> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.getOverview()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  })
}

export async function createHabit(page: Page, input: CreateHabitInput): Promise<HabitOverview> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.create(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, input)
}

export async function createReward(page: Page, input: CreateRewardInput): Promise<HabitOverview> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.rewards.create(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, input)
}

export async function setHabitStates(
  page: Page,
  habitId: number,
  dates: readonly string[],
  state: 'todo' | 'done' | 'rest'
): Promise<void> {
  await page.evaluate(async ({ habitId: id, dates: dayList, state: dayState }) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    for (const date of dayList) {
      const result = await planner.daily.setHabitState({
        habitId: id,
        date,
        state: dayState
      })
      if (!result.ok) {
        throw new Error(`${date}: ${result.error.message}`)
      }
    }
  }, { habitId, dates, state })
}

export async function setHabitPeriodCount(
  page: Page,
  habitId: number,
  period: 'weekly' | 'monthly' | 'yearly',
  periodKey: string,
  count: number
): Promise<void> {
  await page.evaluate(async ({ habitId: id, period: scope, periodKey: key, count: value }) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.setPeriodCount({
      habitId: id,
      period: scope,
      periodKey: key,
      count: value
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  }, { habitId, period, periodKey, count })
}

export async function openHabits(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.location.hash = '#/habits'
  })
  await expect(page.getByTestId('page-title')).toHaveText('习惯管理')
  await expect(page.getByTestId('habit-settings-panel')).toBeVisible({ timeout: 30_000 })
}

export async function getWeek(page: Page, date: string): Promise<WeekPageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.week.get(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, date)
}

export async function getMonth(page: Page, month: string): Promise<MonthPageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.month.get(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, month)
}

export async function getYear(page: Page, year: string): Promise<YearPageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.year.get(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, year)
}

export function findHabitByName(overview: HabitOverview, name: string): HabitRecord {
  const habit = overview.habits.find((candidate) => candidate.name === name)
  if (!habit) {
    throw new Error(`Habit not found: ${name}`)
  }
  return habit
}

export function findRewardByText(overview: HabitOverview, text: string): RewardRecord {
  const reward = overview.rewards.find((candidate) => candidate.text === text)
  if (!reward) {
    throw new Error(`Reward not found: ${text}`)
  }
  return reward
}

export async function openWeek(page: Page, date: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/week/${value}`
  }, date)
  await expect(page.getByTestId('page-title')).toHaveText('周计划')
  await expect(page.getByTestId('week-table')).toBeVisible({ timeout: 30_000 })
}

export async function openMonth(page: Page, month: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/month/${value}`
  }, month)
  await expect(page.getByTestId('page-title')).toHaveText('月计划')
  await expect(page.getByTestId('month-calendar')).toBeVisible({ timeout: 30_000 })
}

export async function openYear(page: Page, year: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/year/${value}`
  }, year)
  await expect(page.getByTestId('page-title')).toHaveText('年计划')
  await expect(page.getByTestId('year-month-grid')).toBeVisible({ timeout: 30_000 })
}

export async function openSettings(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.location.hash = '#/preferences'
  })
  await expect(page.getByTestId('page-title')).toHaveText('偏好设置')
  await expect(page.getByTestId('preferences-page')).toBeVisible({ timeout: 30_000 })
}
