import { expect, test } from './planner-fixture'
import { getDaily, openDay } from './daily-helpers'
import {
  createHabit,
  findHabitByName,
  openMonth,
  openWeek,
  openYear,
  setHabitStates
} from './period-helpers'

test.describe('M3 real-time aggregation across periods', () => {
  test('E2E-AGG-01 updates week, month and year aggregates from a daily check-in', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['daily', 'weekly', 'monthly', 'yearly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨读')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText('这一周 共晨读 0 天')

    await openDay(page, '2026-12-21')
    const checkbox = page.getByTestId(`habit-checkbox-${habit.id}`)
    await expect(checkbox).toBeVisible()
    await expect(checkbox).not.toBeChecked()
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await expect.poll(async () => {
      const day = await getDaily(page, '2026-12-21')
      return day.habits.find((candidate) => candidate.id === habit.id)?.state
    }).toBe('done')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 1 天')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText('这一周 共晨读 1 天')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '这一月 共晨读 1 天'
    )

    await openYear(page, '2026')
    await expect(page.getByTestId(`year-aggregate-${habit.id}`)).toHaveText(
      '这一年 共晨读 1 天'
    )
  })

  test('E2E-AGG-02 keeps the weekly, monthly and yearly aggregate wording consistent', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['daily', 'weekly', 'monthly', 'yearly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨读')
    await setHabitStates(page, habit.id, ['2026-12-21', '2026-12-22'], 'done')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 2 天')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText('这一周 共晨读 2 天')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '这一月 共晨读 2 天'
    )

    await openYear(page, '2026')
    await expect(page.getByTestId(`year-aggregate-${habit.id}`)).toHaveText(
      '这一年 共晨读 2 天'
    )
  })
})
