import { expect, test } from './planner-fixture'
import {
  createHabit,
  createReward,
  findHabitByName,
  findRewardByText,
  openMonth,
  openWeek,
  setHabitPeriodCount
} from './period-helpers'

test.describe('M9 period rewards', () => {
  test('E2E-REWARD-01 shows a weekly flower and reward message after the weekly target is met', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨读',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 1, monthly: 2, yearly: 3 }
    })
    const habit = findHabitByName(created, '晨读')
    const withReward = await createReward(page, {
      text: '周末看一场电影',
      period: 'weekly',
      requireAll: true,
      habitIds: [habit.id]
    })
    const reward = findRewardByText(withReward, '周末看一场电影')
    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 1)

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`week-reward-${reward.id}`)).toContainText(
      '本周完成晨读，周末看一场电影吧！'
    )
  })

  test('E2E-REWARD-02 lists completed habits in id order for a require_all monthly reward', async ({
    planner
  }) => {
    const { page } = planner
    const first = findHabitByName(
      await createHabit(page, {
        name: '晨读',
        scope: ['monthly'],
        restAllowance: { daily: 0, weekly: 0, monthly: 2, yearly: 0 }
      }),
      '晨读'
    )
    const second = findHabitByName(
      await createHabit(page, {
        name: '背单词',
        scope: ['monthly'],
        restAllowance: { daily: 0, weekly: 0, monthly: 2, yearly: 0 }
      }),
      '背单词'
    )
    const withReward = await createReward(page, {
      text: '周末吃顿好的',
      period: 'monthly',
      requireAll: true,
      habitIds: [second.id, first.id]
    })
    const reward = findRewardByText(withReward, '周末吃顿好的')
    await setHabitPeriodCount(page, first.id, 'monthly', '2027-02', 2)
    await setHabitPeriodCount(page, second.id, 'monthly', '2027-02', 2)

    await openMonth(page, '2027-02')
    await expect(page.getByTestId(`month-habit-flower-${first.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-habit-flower-${second.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toContainText(
      '本月完成晨读、背单词，周末吃顿好的吧！'
    )
  })

  test('E2E-REWARD-03 shows rewards only in their own period and reflects the current counts', async ({
    planner
  }) => {
    const { page } = planner
    const habit = findHabitByName(
      await createHabit(page, {
        name: '练字',
        scope: ['weekly', 'monthly'],
        restAllowance: { daily: 0, weekly: 1, monthly: 2, yearly: 0 }
      }),
      '练字'
    )
    const weekly = findRewardByText(
      await createReward(page, {
        text: '周末看场展',
        period: 'weekly',
        requireAll: true,
        habitIds: [habit.id]
      }),
      '周末看场展'
    )
    const monthly = findRewardByText(
      await createReward(page, {
        text: '月底吃顿好的',
        period: 'monthly',
        requireAll: true,
        habitIds: [habit.id]
      }),
      '月底吃顿好的'
    )
    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 1)
    await setHabitPeriodCount(page, habit.id, 'monthly', '2026-12', 2)

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-reward-${weekly.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-reward-${monthly.id}`)).toHaveCount(0)

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-reward-${monthly.id}`)).toContainText(
      '本月完成练字，月底吃顿好的吧！'
    )
    await expect(page.getByTestId(`week-reward-${weekly.id}`)).toHaveCount(0)

    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 0)
    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-reward-${weekly.id}`)).toHaveCount(0)
  })
})
