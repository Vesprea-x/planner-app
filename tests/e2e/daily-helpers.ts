import { expect, type Page } from '@playwright/test'
import type { DailyHabit, DailyPageData } from '../../src/shared/daily'
import type { PlannerApi } from '../../src/shared/ipc'

export async function openDay(page: Page, date: string): Promise<void> {
  await page.evaluate((value) => {
    window.location.hash = `#/day/${value}`
  }, date)
  await expect(page.getByTestId('day-date')).toHaveText(date)
  await expect(page.getByTestId('daily-grid')).toBeVisible({ timeout: 30_000 })
}

export async function reloadDay(page: Page, date: string): Promise<void> {
  await page.reload()
  await expect(page.getByTestId('day-date')).toHaveText(date, { timeout: 30_000 })
  await expect(page.getByTestId('daily-grid')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('page-title')).toHaveText('日计划')
}

export async function getDaily(page: Page, date: string): Promise<DailyPageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.daily.get(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, date)
}

export function findHabit(data: DailyPageData, name: string): DailyHabit {
  const habit = data.habits.find((candidate) => candidate.name === name)
  if (!habit) {
    throw new Error(`Habit not found: ${name}`)
  }
  return habit
}
