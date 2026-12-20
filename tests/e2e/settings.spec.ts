import { expect, test } from './planner-fixture'
import {
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  openHabits
} from './period-helpers'

test.describe('M9/M10 habit and reward management', () => {
  test('E2E-HABIT-01 creates a habit with independently selectable periods, targets and a bound reward', async ({
    planner
  }) => {
    const { page } = planner
    await openHabits(page)
    await expect(page.getByTestId('reward-settings-panel')).toHaveCount(0)

    await page.getByTestId('habit-add').click()
    const editor = page.getByTestId('habit-editor')
    await expect(editor).toBeVisible()
    await page.getByTestId('habit-name-input').fill('晨跑')
    await expect(page.getByTestId('habit-scope-daily')).toBeChecked()
    await expect(page.getByTestId('habit-scope-weekly')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-monthly')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-yearly')).not.toBeChecked()
    for (const scope of ['daily', 'weekly', 'monthly', 'yearly']) {
      await expect(page.getByTestId(`habit-scope-${scope}`)).toBeEnabled()
    }
    await expect(editor.getByText('自动包含')).toHaveCount(0)
    await expect(editor.getByText('例如只检查每日', { exact: false })).toHaveCount(0)
    await expect(editor.getByText('周计划完成 1 次记为达成', { exact: false })).toHaveCount(0)
    await expect(editor.getByText('写一句完成后想对自己说的话', { exact: false })).toHaveCount(0)
    await page.getByTestId('habit-scope-weekly').check()
    await page.getByTestId('habit-scope-monthly').check()
    await page.getByTestId('habit-scope-yearly').check()
    await expect(page.getByTestId('habit-allowance-daily')).toHaveCount(0)

    await page.getByTestId('habit-allowance-weekly').fill('2')
    await page.getByTestId('habit-allowance-monthly').fill('3')
    await page.getByTestId('habit-allowance-yearly').fill('1')
    await page.getByTestId('habit-reward-text').fill('周末看一场电影')
    await page.getByTestId('habit-reward-period').selectOption('weekly')
    await page.getByTestId('habit-save').click()
    await expect(page.getByTestId('habit-editor')).toHaveCount(0)

    await expect.poll(async () => {
      const overview = await getHabitOverview(page)
      return overview.habits.some((habit) => habit.name === '晨跑')
    }).toBe(true)
    let overview = await getHabitOverview(page)
    const morningRun = findHabitByName(overview, '晨跑')
    const reward = findRewardByText(overview, '周末看一场电影')
    expect(morningRun.scope).toEqual(['daily', 'weekly', 'monthly', 'yearly'])
    expect(morningRun.restAllowance).toEqual({ daily: 1, weekly: 2, monthly: 3, yearly: 1 })
    expect(morningRun.rewardIds).toContain(reward.id)
    expect(reward.habitIds).toContain(morningRun.id)

    await expect(page.getByTestId(`habit-row-${morningRun.id}`)).toBeVisible()
    await expect(page.getByTestId(`habit-row-${morningRun.id}`)).toContainText('晨跑')
    await expect(page.getByTestId(`habit-row-${morningRun.id}`)).toContainText('周末看一场电影')

    await page.getByTestId('habit-add').click()
    await page.getByTestId('habit-name-input').fill('夜读')
    await page.getByTestId('habit-scope-daily').uncheck()
    await expect(page.getByTestId('habit-scope-daily')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-weekly')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-monthly')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-yearly')).not.toBeChecked()
    for (const scope of ['daily', 'weekly', 'monthly', 'yearly']) {
      await expect(page.getByTestId(`habit-scope-${scope}`)).toBeEnabled()
    }
    await page.getByTestId('habit-scope-weekly').check()
    await expect(page.getByTestId('habit-scope-weekly')).toBeChecked()
    await expect(page.getByTestId('habit-scope-monthly')).not.toBeChecked()
    await expect(page.getByTestId('habit-scope-yearly')).not.toBeChecked()
    await page.getByTestId('habit-save').click()
    await expect(page.getByTestId('habit-editor')).toHaveCount(0)

    overview = await getHabitOverview(page)
    const nightReading = findHabitByName(overview, '夜读')
    expect(nightReading.scope).toEqual(['weekly'])
    expect(nightReading.restAllowance).toEqual({ daily: 1, weekly: 1, monthly: 1, yearly: 1 })
  })
})
