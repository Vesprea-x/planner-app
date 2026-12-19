import { expect, test } from './planner-fixture'
import {
  createHabit,
  createReward,
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  getMonth,
  openMonth,
  setHabitStates
} from './period-helpers'

test.describe('M3 monthly view', () => {
  test('E2E-MONTH-01 shows a month calendar with daily flowers only for done/rest days', async ({
    planner
  }) => {
    const { page } = planner
    const overview = await getHabitOverview(page)
    const reading = findHabitByName(overview, '读书')
    const sports = findHabitByName(overview, '运动')
    const water = findHabitByName(overview, '喝水')

    await setHabitStates(page, reading.id, ['2026-12-15', '2026-12-16', '2026-12-17'], 'done')
    await setHabitStates(page, sports.id, ['2026-12-15', '2026-12-16'], 'done')
    await setHabitStates(page, water.id, ['2026-12-15'], 'done')
    await setHabitStates(page, water.id, ['2026-12-16'], 'rest')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId('month-day-2026-12-15')).toContainText('15')
    await expect(page.getByTestId('month-flower-2026-12-15')).toBeVisible()
    await expect(page.getByTestId('month-flower-2026-12-16')).toBeVisible()
    await expect(page.getByTestId('month-flower-2026-12-17')).toHaveCount(0)
    await expect(page.locator('[data-testid^="month-flower-2026-12-"]')).toHaveCount(2)

    const calendarBox = await page.locator('.month-calendar-panel').boundingBox()
    const sideBox = await page.locator('.month-side').boundingBox()
    expect(calendarBox).not.toBeNull()
    expect(sideBox).not.toBeNull()
    if (!calendarBox || !sideBox) {
      return
    }
    expect(Math.abs(sideBox.width / calendarBox.width - 3)).toBeLessThan(0.2)
    expect(sideBox.x).toBeGreaterThan(calendarBox.x + calendarBox.width - 1)
  })

  test('E2E-MONTH-02 sums a monthly habit, shows its flower and reward, and stays read-only', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨跑',
      scope: ['monthly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 1, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨跑')
    const withReward = await createReward(page, {
      text: '吃顿好的',
      period: 'monthly',
      requireAll: true,
      habitIds: [habit.id]
    })
    const reward = findRewardByText(withReward, '吃顿好的')
    const dates = Array.from(
      { length: 30 },
      (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`
    )
    await setHabitStates(page, habit.id, dates, 'done')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-habit-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText('这一月 共晨跑 30 天')
    await expect(page.getByTestId(`month-habit-flower-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toContainText(
      '本月完成晨跑，吃顿好的吧！'
    )
    await expect(page.locator('.month-todo-panel .period-habit')).toHaveCount(1)
    await expect(page.getByTestId(`month-habit-${habit.id}`).locator('input')).toHaveCount(0)
  })

  test('E2E-MONTH-03 saves the month note and restores it after reload', async ({ planner }) => {
    const { page } = planner
    await openMonth(page, '2026-12')

    const note = '这个月把节奏稳住了，下个月想把早睡也加回来。'
    await page.getByTestId('month-note-input').fill(note)
    await expect.poll(async () => {
      const data = await getMonth(page, '2026-12')
      return data.note
    }).toBe(note)
    await expect(page.getByTestId('month-note-save-status')).toHaveAttribute('data-status', 'saved')

    await page.reload()
    await expect(page.getByTestId('month-note-input')).toHaveValue(note)
  })
})
