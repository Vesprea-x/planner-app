import { expect, test } from './planner-fixture'
import {
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  openSettings
} from './period-helpers'

test.describe('M3 habit and reward settings', () => {
  test('E2E-HABIT-01 creates a multi-scope habit with allowances and a bound reward', async ({
    planner
  }) => {
    const { page } = planner
    await openSettings(page)

    await page.getByTestId('reward-add').click()
    await expect(page.getByTestId('reward-editor')).toBeVisible()
    await page.getByTestId('reward-text-input').fill('周末看一场电影')
    await page.getByTestId('reward-period-select').selectOption('weekly')
    await expect(page.getByTestId('reward-require-all')).toBeChecked()
    await page.getByTestId('reward-save').click()
    await expect(page.getByTestId('reward-editor')).toHaveCount(0)
    await expect.poll(async () => {
      const overview = await getHabitOverview(page)
      return overview.rewards.some((reward) => reward.text === '周末看一场电影')
    }).toBe(true)
    const reward = findRewardByText(await getHabitOverview(page), '周末看一场电影')

    await page.getByTestId('habit-add').click()
    await expect(page.getByTestId('habit-editor')).toBeVisible()
    await page.getByTestId('habit-name-input').fill('晨跑')
    await page.getByTestId('habit-scope-monthly').check()
    await expect(page.getByTestId('habit-scope-daily')).toBeChecked()
    await expect(page.getByTestId('habit-scope-daily')).toBeDisabled()
    await expect(page.getByTestId('habit-scope-weekly')).toBeChecked()
    await expect(page.getByTestId('habit-scope-weekly')).toBeDisabled()
    await expect(page.getByTestId('habit-scope-monthly')).toBeChecked()
    await expect(page.getByTestId('habit-scope-yearly')).not.toBeChecked()

    await page.getByTestId('habit-allowance-daily').fill('1')
    await page.getByTestId('habit-allowance-weekly').fill('2')
    await page.getByTestId('habit-allowance-monthly').fill('3')
    await page.getByTestId('habit-allowance-yearly').fill('0')
    await page.getByTestId(`habit-reward-${reward.id}`).check()
    await page.getByTestId('habit-save').click()
    await expect(page.getByTestId('habit-editor')).toHaveCount(0)

    await expect.poll(async () => {
      const overview = await getHabitOverview(page)
      return overview.habits.some((habit) => habit.name === '晨跑')
    }).toBe(true)
    const overview = await getHabitOverview(page)
    const habit = findHabitByName(overview, '晨跑')
    expect(habit.scope).toEqual(['daily', 'weekly', 'monthly'])
    expect(habit.restAllowance).toEqual({ daily: 1, weekly: 2, monthly: 3, yearly: 0 })
    expect(habit.rewardIds).toContain(reward.id)
    expect(findRewardByText(overview, '周末看一场电影').habitIds).toContain(habit.id)

    await expect(page.getByTestId(`habit-row-${habit.id}`)).toBeVisible()
    await expect(page.getByTestId(`habit-row-${habit.id}`)).toContainText('晨跑')
    await expect(page.getByTestId(`habit-row-${habit.id}`)).toContainText('周末看一场电影')
  })
})
