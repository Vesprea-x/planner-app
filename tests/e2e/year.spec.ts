import { expect, test } from './planner-fixture'
import {
  createHabit,
  findHabitByName,
  getHabitOverview,
  getMonth,
  getYear,
  openYear,
  setHabitPeriodCount
} from './period-helpers'

test.describe('M3 yearly view', () => {
  test('E2E-YEAR-01 draws twelve month cells with monthly flowers and the yearly habit target', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨练',
      scope: ['monthly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 1, yearly: 2 }
    })
    const habit = findHabitByName(created, '晨练')
    const overview = await getHabitOverview(page)
    const january = await getMonth(page, '2026-01')
    for (const item of overview.habits) {
      const progress = january.habits.find((entry) => entry.habitId === item.id)
      await setHabitPeriodCount(
        page,
        item.id,
        'monthly',
        '2026-01',
        progress?.target ?? Math.max(1, item.restAllowance.monthly)
      )
    }
    await setHabitPeriodCount(page, habit.id, 'monthly', '2026-01', 1)

    await openYear(page, '2026')
    await expect(page.getByTestId('year-key')).toHaveText('2026')
    await expect(page.locator('.year-month-card')).toHaveCount(12)
    for (let month = 1; month <= 12; month += 1) {
      await expect(page.getByTestId(`year-month-${month}`)).toBeVisible()
    }
    await expect(page.getByTestId('year-month-flower-1')).toBeVisible()
    await expect(page.getByTestId('year-month-flower-2')).toHaveCount(0)
    await expect(page.locator('[data-testid^="year-month-flower-"]')).toHaveCount(1)

    await expect(page.getByTestId(`year-habit-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`year-aggregate-${habit.id}`)).toHaveText(
      '本年已记录 0 / 2 次'
    )

    const monthBox = await page.locator('.year-months-panel').boundingBox()
    const middleBox = await page.locator('.year-middle').boundingBox()
    const summaryBox = await page.locator('.year-summary-panel').boundingBox()
    expect(monthBox).not.toBeNull()
    expect(middleBox).not.toBeNull()
    expect(summaryBox).not.toBeNull()
    if (!monthBox || !middleBox || !summaryBox) {
      return
    }
    expect(Math.abs(middleBox.width / monthBox.width - 2)).toBeLessThan(0.2)
    expect(Math.abs(summaryBox.width / monthBox.width - 3)).toBeLessThan(0.3)
    expect(middleBox.x).toBeGreaterThan(monthBox.x + monthBox.width - 1)
    expect(summaryBox.x).toBeGreaterThan(middleBox.x + middleBox.width - 1)
  })

  test('E2E-YEAR-02 adds, edits, deletes and persists annual goals', async ({ planner }) => {
    const { page } = planner
    await openYear(page, '2026')

    await page.getByTestId('year-goal-add').click()
    const inputs = page.locator('[data-testid^="year-goal-input-"]')
    await expect(inputs).toHaveCount(1)
    await inputs.first().fill('读完 24 本书')
    await expect.poll(async () => {
      const data = await getYear(page, '2026')
      return data.goals.map((goal) => goal.text)
    }).toEqual(['读完 24 本书'])

    await page.getByTestId('year-goal-add').click()
    await expect(inputs).toHaveCount(2)
    await inputs.nth(1).fill('完成一次半程马拉松')
    await expect.poll(async () => {
      const data = await getYear(page, '2026')
      return data.goals.map((goal) => goal.text)
    }).toEqual(['读完 24 本书', '完成一次半程马拉松'])

    await inputs.first().fill('读完 36 本书')
    await expect.poll(async () => {
      const data = await getYear(page, '2026')
      return data.goals.map((goal) => goal.text)
    }).toEqual(['读完 36 本书', '完成一次半程马拉松'])

    await page.locator('[data-testid^="year-goal-delete-"]').nth(1).click()
    await expect.poll(async () => {
      const data = await getYear(page, '2026')
      return data.goals.map((goal) => goal.text)
    }).toEqual(['读完 36 本书'])
    await expect(page.getByTestId('year-goals-save-status')).toHaveAttribute('data-status', 'saved')

    await page.reload()
    await expect(page.locator('[data-testid^="year-goal-input-"]')).toHaveCount(1)
    await expect(page.locator('[data-testid^="year-goal-input-"]').first()).toHaveValue(
      '读完 36 本书'
    )
  })

  test('E2E-YEAR-03 saves the annual summary and restores it after reload', async ({ planner }) => {
    const { page } = planner
    await openYear(page, '2026')

    const summary = '这一年把节奏写慢了一点，也把重要的事做得更扎实了一点。'
    await page.getByTestId('year-summary-input').fill(summary)
    await expect.poll(async () => {
      const data = await getYear(page, '2026')
      return data.summary
    }).toBe(summary)
    await expect(page.getByTestId('year-summary-save-status')).toHaveAttribute(
      'data-status',
      'saved'
    )

    await page.reload()
    await expect(page.getByTestId('year-summary-input')).toHaveValue(summary)
  })
})
