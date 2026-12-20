import { expect, test } from './planner-fixture'
import {
  createHabit,
  createReward,
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  getMonth,
  openMonth,
  setHabitPeriodCount,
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

    const gridBox = await page.locator('.month-layout').boundingBox()
    const calendarBox = await page.locator('.month-calendar-panel').boundingBox()
    const todoBox = await page.locator('.month-todo-panel').boundingBox()
    const noteBox = await page.locator('.month-note-panel').boundingBox()
    expect(gridBox).not.toBeNull()
    expect(calendarBox).not.toBeNull()
    expect(todoBox).not.toBeNull()
    expect(noteBox).not.toBeNull()
    if (!gridBox || !calendarBox || !todoBox || !noteBox) {
      return
    }
    expect(Math.abs(calendarBox.y - todoBox.y)).toBeLessThan(2)
    expect(todoBox.x).toBeGreaterThan(calendarBox.x + calendarBox.width - 1)
    expect(noteBox.x).toBeGreaterThanOrEqual(gridBox.x - 1)
    expect(Math.abs(noteBox.width - gridBox.width)).toBeLessThan(2)
    expect(noteBox.y).toBeGreaterThanOrEqual(
      Math.max(calendarBox.y + calendarBox.height, todoBox.y + todoBox.height) - 1
    )
  })

  test('E2E-MONTH-02 counts a monthly target, shows its flower and reward, and updates when a check-in changes', async ({
    planner
  }) => {
    const { page } = planner
    const created = await createHabit(page, {
      name: '晨跑',
      scope: ['monthly'],
      restAllowance: { daily: 0, weekly: 0, monthly: 3, yearly: 0 }
    })
    const habit = findHabitByName(created, '晨跑')
    const withReward = await createReward(page, {
      text: '吃顿好的',
      period: 'monthly',
      requireAll: true,
      habitIds: [habit.id]
    })
    const reward = findRewardByText(withReward, '吃顿好的')
    await setHabitPeriodCount(page, habit.id, 'monthly', '2026-12', 3)

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-habit-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '本月已记录 3 / 3 次'
    )
    await expect(page.getByTestId(`month-habit-flower-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toContainText(
      '本月完成晨跑，吃顿好的吧！'
    )
    await expect(page.locator('.month-todo-panel .period-habit')).toHaveCount(4)

    await page.getByTestId(`month-habit-minus-${habit.id}`).click()
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '本月已记录 2 / 3 次'
    )
    await expect(page.getByTestId(`month-habit-flower-${habit.id}`)).toHaveCount(0)
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toHaveCount(0)
    await page.getByTestId(`month-habit-plus-${habit.id}`).click()
    await expect(page.getByTestId(`month-aggregate-${habit.id}`)).toHaveText(
      '本月已记录 3 / 3 次'
    )
    await expect(page.getByTestId(`month-habit-flower-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toBeVisible()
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
