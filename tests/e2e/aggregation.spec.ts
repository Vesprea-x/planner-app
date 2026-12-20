import { expect, test } from './planner-fixture'
import {
  createHabit,
  findHabitByName,
  getWeek,
  openMonth,
  openWeek,
  openYear,
  setHabitPeriodCount
} from './period-helpers'

test.describe('M9 period check-in progress', () => {
  test('E2E-AGG-01 increments a weekly check-in one step at a time and flowers at the target', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 2, monthly: 3, yearly: 4 }
    })
    const habit = findHabitByName(created, '晨读')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 0 / 2 次'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toHaveCount(0)

    const plus = page.getByTestId(`week-habit-plus-${habit.id}`)
    await plus.click()
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 1 / 2 次'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toHaveCount(0)

    await plus.click()
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 2 / 2 次'
    )
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 2 次')
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()
    await expect(plus).toBeDisabled()

    const week = await getWeek(page, '2026-12-21')
    const progress = week.habits.find((candidate) => candidate.habitId === habit.id)
    expect(progress).toMatchObject({ period: 'weekly', count: 2, target: 2, isFull: true })

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '本月已记录 0 / 3 次'
    )
  })

  test('E2E-AGG-02 keeps week, month and year targets independent and labels them consistently', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 2, monthly: 3, yearly: 4 }
    })
    const habit = findHabitByName(created, '晨读')
    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 1)
    await setHabitPeriodCount(page, habit.id, 'monthly', '2026-12', 2)
    await setHabitPeriodCount(page, habit.id, 'yearly', '2026', 3)

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '本周已记录 1 / 2 次'
    )
    await expect(page.getByTestId(`week-todo-text-${habit.id}`)).toHaveText('本周晨读 1 次')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '本月已记录 2 / 3 次'
    )

    await openYear(page, '2026')
    await expect(page.getByTestId(`year-aggregate-${habit.id}`)).toHaveText(
      '本年已记录 3 / 4 次'
    )
  })
})
