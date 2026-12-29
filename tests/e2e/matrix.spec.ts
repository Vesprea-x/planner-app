import type { Page } from '@playwright/test'
import { MATRIX_DONE_SYMBOL, MATRIX_MISSED_SYMBOL } from '../../src/shared/matrix'
import {
  addDays,
  currentMonthKey,
  daysInMonth,
  parseMonthKey,
  todayKey
} from '../../src/shared/date'
import { findHabit, getDaily, openDay } from './daily-helpers'
import {
  createHabit,
  findHabitByName,
  getHabitOverview,
  setHabitStates
} from './period-helpers'
import { expect, test } from './planner-fixture'

async function openMatrix(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.location.hash = '#/matrix'
  })
  await expect(page.getByTestId('monthly-matrix-page')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('page-title')).toHaveText('月度打卡表')
  await expect(page.getByTestId('matrix-table')).toBeVisible({ timeout: 30_000 })
}

test.describe('M6 monthly habit matrix', () => {
  test('E2E-MATRIX-01 renders the selected month as an ascending date-by-habit table', async ({
    planner
  }) => {
    const { page } = planner
    const month = currentMonthKey()
    const parts = parseMonthKey(month)
    if (!parts) {
      throw new Error(`Invalid current month: ${month}`)
    }
    const totalDays = daysInMonth(parts.year, parts.month)
    const firstDate = `${month}-01`
    const lastDate = addDays(firstDate, totalDays - 1)
    const overview = await getHabitOverview(page)

    await openMatrix(page)
    await expect(page.getByTestId('matrix-month-input')).toHaveValue(month)
    await expect(page.getByTestId('matrix-heading-date')).toHaveText('日期')
    await expect(page.locator('th[data-testid^="matrix-habit-"]')).toHaveText(
      overview.habits.map((habit) => habit.name)
    )
    await expect(page.locator('[data-testid^="matrix-row-"]')).toHaveCount(totalDays)
    await expect(page.getByTestId(`matrix-row-${firstDate}`)).toBeVisible()
    await expect(page.getByTestId(`matrix-row-${lastDate}`)).toBeVisible()
    await expect(page.getByTestId(`matrix-date-${firstDate}`)).toHaveText(firstDate)
    await expect(page.getByTestId(`matrix-date-${lastDate}`)).toHaveText(lastDate)
    await expect(page.locator('[data-testid^="matrix-row-"]').first()).toBeVisible()

    const firstHabit = overview.habits[0]
    if (!firstHabit) {
      throw new Error('No seeded habit available')
    }
    await expect(page.getByTestId(`matrix-cell-${firstDate}-${firstHabit.id}`)).toHaveText(
      MATRIX_MISSED_SYMBOL
    )
  })

  test('E2E-MATRIX-02 shows a check for completed and resting cells and a cross for missed cells', async ({
    planner
  }) => {
    const { page } = planner
    const date = todayKey()
    const overview = await getHabitOverview(page)
    const reading = findHabitByName(overview, '读书')
    const sport = findHabitByName(overview, '运动')
    const extraOverview = await createHabit(page, {
      name: '散步',
      scope: ['daily'],
      restAllowance: { daily: 1, weekly: 1, monthly: 1, yearly: 1 }
    })
    const walk = findHabitByName(extraOverview, '散步')

    await setHabitStates(page, reading.id, [date], 'done')
    await setHabitStates(page, sport.id, [date], 'rest')

    await openMatrix(page)
    const readingCell = page.getByTestId(`matrix-cell-${date}-${reading.id}`)
    const sportCell = page.getByTestId(`matrix-cell-${date}-${sport.id}`)
    const walkCell = page.getByTestId(`matrix-cell-${date}-${walk.id}`)

    await expect(readingCell).toHaveText(MATRIX_DONE_SYMBOL)
    await expect(readingCell).toHaveAttribute('data-done', 'true')
    await expect(readingCell).toHaveClass(/\bis-done\b/)

    await expect(sportCell).toHaveText(MATRIX_DONE_SYMBOL)
    await expect(sportCell).toHaveAttribute('data-done', 'true')
    await expect(sportCell).toHaveClass(/\bis-done\b/)

    await expect(walkCell).toHaveText(MATRIX_MISSED_SYMBOL)
    await expect(walkCell).toHaveAttribute('data-done', 'false')
    await expect(walkCell).toHaveClass(/\bis-missed\b/)
  })

  test('E2E-MATRIX-03 reflects day-page checkbox and rest toggles in the matrix', async ({
    planner
  }) => {
    const { page } = planner
    const date = todayKey()
    await openDay(page, date)

    const daily = await getDaily(page, date)
    const reading = findHabit(daily, '读书')
    const sport = findHabit(daily, '运动')

    await page.getByTestId(`habit-checkbox-${reading.id}`).click()
    await expect(page.getByTestId(`habit-row-${reading.id}`)).toHaveAttribute('data-state', 'done')
    await page.getByTestId(`habit-rest-${sport.id}`).click()
    await expect(page.getByTestId(`habit-row-${sport.id}`)).toHaveAttribute('data-state', 'rest')
    await expect
      .poll(async () => {
        const latest = await getDaily(page, date)
        return {
          reading: latest.habits.find((habit) => habit.id === reading.id)?.state,
          sport: latest.habits.find((habit) => habit.id === sport.id)?.state
        }
      })
      .toEqual({ reading: 'done', sport: 'rest' })

    await openMatrix(page)
    await expect(page.getByTestId(`matrix-cell-${date}-${reading.id}`)).toHaveText(
      MATRIX_DONE_SYMBOL
    )
    await expect(page.getByTestId(`matrix-cell-${date}-${sport.id}`)).toHaveText(
      MATRIX_DONE_SYMBOL
    )

    await openDay(page, date)
    await page.getByTestId(`habit-checkbox-${reading.id}`).click()
    await page.getByTestId(`habit-rest-${sport.id}`).click()
    await expect
      .poll(async () => {
        const latest = await getDaily(page, date)
        return {
          reading: latest.habits.find((habit) => habit.id === reading.id)?.state,
          sport: latest.habits.find((habit) => habit.id === sport.id)?.state
        }
      })
      .toEqual({ reading: 'todo', sport: 'todo' })

    await openMatrix(page)
    await expect(page.getByTestId(`matrix-cell-${date}-${reading.id}`)).toHaveText(
      MATRIX_MISSED_SYMBOL
    )
    await expect(page.getByTestId(`matrix-cell-${date}-${sport.id}`)).toHaveText(
      MATRIX_MISSED_SYMBOL
    )
  })

  test('E2E-ACPT-08 a day-plan check synchronizes to the matrix as a check and unchecking returns a cross', async ({
    planner
  }) => {
    const { page } = planner
    const date = todayKey()
    await openDay(page, date)

    const daily = await getDaily(page, date)
    const reading = findHabit(daily, '读书')
    const checkbox = page.getByTestId(`habit-checkbox-${reading.id}`)

    await expect(checkbox).not.toBeChecked()
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect
      .poll(async () => (await getDaily(page, date)).habits.find((h) => h.id === reading.id)?.state)
      .toBe('done')

    await openMatrix(page)
    const cell = page.getByTestId(`matrix-cell-${date}-${reading.id}`)
    await expect(cell).toHaveText(MATRIX_DONE_SYMBOL)

    await openDay(page, date)
    await page.getByTestId(`habit-checkbox-${reading.id}`).click()
    await expect(page.getByTestId(`habit-row-${reading.id}`)).toHaveAttribute('data-state', 'todo')

    await openMatrix(page)
    await expect(page.getByTestId(`matrix-cell-${date}-${reading.id}`)).toHaveText(
      MATRIX_MISSED_SYMBOL
    )
    await expect(page.getByTestId(`matrix-cell-${date}-${reading.id}`)).toHaveAttribute(
      'data-done',
      'false'
    )
  })
})
