import { expect, type Page } from '@playwright/test'
import { test } from './planner-fixture'
import type { PlannerApi } from '../../src/shared/ipc'
import { getDaily, openDay, reloadDay } from './daily-helpers'
import {
  createHabit,
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  getMonth,
  getWeek,
  getYear,
  openHabits,
  openMonth,
  openWeek,
  openYear,
  setHabitPeriodCount,
  setHabitStates
} from './period-helpers'

interface SimpleWish {
  id: number
  content: string
  achieved: boolean
}

async function getWishes(page: Page): Promise<SimpleWish[]> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.wishes.getPage()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data.wishes.map((wish) => ({
      id: wish.id,
      content: wish.content,
      achieved: wish.achieved
    }))
  })
}

async function deleteAllHabits(page: Page): Promise<void> {
  const overview = await getHabitOverview(page)
  await page.evaluate(async (ids) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    for (const id of ids) {
      const result = await planner.habits.delete(id)
      if (!result.ok) {
        throw new Error(result.error.message)
      }
    }
  }, overview.habits.map((habit) => habit.id))
}

async function getDiaryEntries(page: Page): Promise<{ id: number; title: string; content: string }[]> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.diary.getPage()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data.entries.map((entry) => ({
      id: entry.id,
      title: entry.title,
      content: entry.content
    }))
  })
}

test.describe('M9 revamped planning and diary flows', () => {
  test('E2E-M9-TASK-01 personal daily tasks complete a day and can be recorded to a wish', async ({
    planner
  }) => {
    const { page } = planner
    const date = '2026-12-20'

    await openDay(page, date)
    const initial = await getDaily(page, date)
    // Turn the seeded habits into completed items so the day flower starts on.
    for (const habit of initial.habits) {
      await setHabitStates(page, habit.id, [date], 'done')
    }
    await reloadDay(page, date)
    await expect(page.getByTestId('day-flower')).toBeVisible()

    await page.getByTestId('daily-task-input').fill('给妈妈打电话')
    await page.getByTestId('daily-task-input').press('Enter')
    await expect.poll(async () => (await getDaily(page, date)).tasks.length).toBe(1)
    const added = (await getDaily(page, date)).tasks[0]!
    await expect(page.getByTestId(`daily-task-row-${added.id}`)).toBeVisible()
    await expect(page.getByTestId(`daily-task-row-${added.id}`)).toContainText('给妈妈打电话')
    // An unfinished personal task keeps the day flower from lighting up.
    await expect(page.getByTestId('day-flower')).toHaveCount(0)

    await page.getByTestId(`daily-task-checkbox-${added.id}`).click()
    await expect.poll(async () => (await getDaily(page, date)).tasks[0]!.completed).toBe(true)
    await expect(page.getByTestId('day-flower')).toBeVisible()

    const dailyWishButton = page.getByTestId(`daily-task-wish-${added.id}`)
    await expect(dailyWishButton).toHaveText('+')
    await expect(dailyWishButton).toHaveAttribute('aria-label', '记到心愿')
    const dailyWishBox = await dailyWishButton.boundingBox()
    expect(dailyWishBox).not.toBeNull()
    expect(dailyWishBox!.width).toBeLessThanOrEqual(24)
    await dailyWishButton.click()
    await expect(dailyWishButton).toBeDisabled()
    await expect(dailyWishButton).toHaveText('+')
    await expect(dailyWishButton).toHaveAttribute('aria-label', '已记入心愿')
    await expect.poll(async () => (await getWishes(page)).some((wish) => wish.content === '给妈妈打电话')).toBe(true)

    await page.getByTestId(`daily-task-delete-${added.id}`).click()
    await expect.poll(async () => (await getDaily(page, date)).tasks.length).toBe(0)
    await expect(page.getByTestId(`daily-task-row-${added.id}`)).toHaveCount(0)
    await expect(page.getByTestId('day-flower')).toBeVisible()
  })

  test('E2E-M9-TASK-02 a weekly task can affect the weekly flower and be recorded to a wish', async ({
    planner
  }) => {
    const { page } = planner
    await deleteAllHabits(page)
    await createHabit(page, {
      name: '每周复盘',
      scope: ['weekly'],
      restAllowance: { daily: 1, weekly: 1, monthly: 1, yearly: 1 }
    })
    const overview = await getHabitOverview(page)
    const habit = findHabitByName(overview, '每周复盘')
    await setHabitPeriodCount(page, habit.id, 'weekly', '2026-12-21', 1)

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId('week-flower')).toBeVisible()

    await page.getByTestId('week-task-input').fill('写周复盘')
    await page.getByTestId('week-task-input').press('Enter')
    await expect.poll(async () => (await getWeek(page, '2026-12-21')).tasks.length).toBe(1)
    const task = (await getWeek(page, '2026-12-21')).tasks[0]!
    await expect(page.getByTestId(`week-task-row-${task.id}`)).toBeVisible()
    await expect(page.getByTestId('week-flower')).toHaveCount(0)

    await page.getByTestId(`week-task-checkbox-${task.id}`).click()
    await expect.poll(async () => (await getWeek(page, '2026-12-21')).tasks[0]!.completed).toBe(true)
    await expect(page.getByTestId('week-flower')).toBeVisible()

    await page.getByTestId(`week-task-wish-${task.id}`).click()
    await expect(page.getByTestId(`week-task-wish-${task.id}`)).toBeDisabled()
    await expect(page.getByTestId(`week-task-wish-${task.id}`)).toHaveText('+')
    await expect.poll(async () => (await getWishes(page)).some((wish) => wish.content === '写周复盘')).toBe(true)
  })

  test('E2E-M9-TASK-03 monthly and yearly custom tasks stay in their own plan and link to wishes', async ({
    planner
  }) => {
    const { page } = planner

    await openMonth(page, '2026-12')
    await page.getByTestId('month-task-input').fill('预约牙医')
    await page.getByTestId('month-task-input').press('Enter')
    await expect.poll(async () => (await getMonth(page, '2026-12')).tasks.length).toBe(1)
    const monthTask = (await getMonth(page, '2026-12')).tasks[0]!
    await expect(page.getByTestId(`month-task-row-${monthTask.id}`)).toBeVisible()

    await openYear(page, '2026')
    await expect(page.getByTestId(`year-task-row-${monthTask.id}`)).toHaveCount(0)
    await page.getByTestId('year-task-input').fill('读完十二本书')
    await page.getByTestId('year-task-input').press('Enter')
    await expect.poll(async () => (await getYear(page, '2026')).tasks.length).toBe(1)
    const yearTask = (await getYear(page, '2026')).tasks[0]!
    await expect(page.getByTestId(`year-task-row-${yearTask.id}`)).toBeVisible()

    await page.getByTestId(`year-task-checkbox-${yearTask.id}`).click()
    await expect.poll(async () => (await getYear(page, '2026')).tasks[0]!.completed).toBe(true)
    await page.getByTestId(`year-task-wish-${yearTask.id}`).click()
    await expect(page.getByTestId(`year-task-wish-${yearTask.id}`)).toBeDisabled()
    await expect(page.getByTestId(`year-task-wish-${yearTask.id}`)).toHaveText('+')
    await expect.poll(async () => (await getWishes(page)).some((wish) => wish.content === '读完十二本书')).toBe(true)
  })

  test('E2E-M9-DIARY-01 diary entries use the record-card list and open an inner notebook for CRUD', async ({
    planner
  }) => {
    const { page } = planner

    await page.getByTestId('nav-item-diary').click()
    await expect(page.getByTestId('diary-page')).toBeVisible()
    await expect(page.getByTestId('page-title')).toHaveText('日记')
    await expect(page.getByTestId('diary-add')).toBeVisible()
    await page.getByTestId('diary-add').click()
    await expect(page.getByTestId('diary-editor')).toBeVisible()

    await page.getByTestId('diary-date-input').fill('2026-12-19')
    await page.getByTestId('diary-title-input').fill('第一篇日记')
    await page.getByTestId('diary-content-input').fill('今天把想说的话写在横线上。')
    await page.getByTestId('diary-save').click()
    await expect(page.getByTestId('diary-editor')).toHaveCount(0)
    await expect.poll(async () => (await getDiaryEntries(page)).length).toBe(1)
    const created = (await getDiaryEntries(page))[0]!
    const card = page.getByTestId(`diary-card-${created.id}`)
    await expect(card).toBeVisible()
    await expect(card).toContainText('2026-12-19')
    await expect(card).toContainText('第一篇日记')
    await expect(card).not.toContainText('今天把想说的话写在横线上。')

    await card.click()
    await expect(page.getByTestId('diary-view')).toBeVisible()
    await expect(page.getByTestId('diary-view-content')).toHaveText('今天把想说的话写在横线上。')
    await page.getByTestId('diary-view-edit').click()
    await expect(page.getByTestId('diary-content-input')).toHaveValue('今天把想说的话写在横线上。')
    await page.getByTestId('diary-content-input').fill('重新读了一遍，还是觉得今天很好。')
    await page.getByTestId('diary-save').click()
    await expect(page.getByTestId('diary-view-content')).toHaveText('重新读了一遍，还是觉得今天很好。')
    await expect.poll(async () => (await getDiaryEntries(page))[0]!.content).toBe('重新读了一遍，还是觉得今天很好。')

    await page.reload()
    await expect(page.getByTestId(`diary-card-${created.id}`)).toBeVisible()
    await page.getByTestId(`diary-card-${created.id}`).click()
    await expect(page.getByTestId('diary-view')).toBeVisible()
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain('删除日记')
      await dialog.accept()
    })
    await page.getByTestId('diary-view-delete').click()
    await expect(page.getByTestId(`diary-card-${created.id}`)).toHaveCount(0)
    await expect.poll(async () => (await getDiaryEntries(page)).length).toBe(0)
    await expect(page.getByTestId('diary-add')).toBeVisible()
  })

  test('E2E-M9-REWARD-01 rewards are written inside a habit and shared with the wish table', async ({
    planner
  }) => {
    const { page } = planner
    const overview = await createHabit(page, {
      name: '晨读',
      scope: ['daily'],
      restAllowance: { daily: 1, weekly: 1, monthly: 1, yearly: 1 }
    })
    const habit = findHabitByName(overview, '晨读')

    await openHabits(page)
    await expect(page.getByTestId('reward-settings-panel')).toHaveCount(0)
    await page.getByTestId(`habit-edit-${habit.id}`).click()
    await expect(page.getByTestId('habit-editor')).toBeVisible()
    await page.getByTestId('habit-reward-text').fill('周末看场电影')
    await page.getByTestId('habit-reward-period').selectOption('weekly')
    await page.getByTestId('habit-save').click()
    await expect(page.getByTestId('habit-editor')).toHaveCount(0)

    await expect.poll(async () => {
      const current = await getHabitOverview(page)
      return current.rewards.some((reward) => reward.text === '周末看场电影')
    }).toBe(true)
    const withReward = await getHabitOverview(page)
    const reward = findRewardByText(withReward, '周末看场电影')
    expect(reward.habitIds).toContain(habit.id)
    await expect(page.getByTestId(`habit-row-${habit.id}`)).toContainText('周末看场电影')

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wishes-page')).toBeVisible()
    const headers = await page.locator('.wish-table thead th').allTextContents()
    expect(headers).toEqual(['心愿内容', '达成条件', '关联习惯', '心愿周期'])
    await expect(page.getByTestId(`wish-reward-${reward.id}`)).toContainText('周末看场电影')

    await page.getByTestId(`wish-reward-edit-${reward.id}`).click()
    await expect(page.getByTestId('reward-editor')).toBeVisible()
    await page.getByTestId('reward-text-input').fill('周末去看一场演出')
    await page.getByTestId('reward-save').click()
    await expect(page.getByTestId('reward-editor')).toHaveCount(0)
    await expect(page.getByTestId(`wish-reward-${reward.id}`)).toContainText('周末去看一场演出')

    await openHabits(page)
    await expect(page.getByTestId(`habit-row-${habit.id}`)).toContainText('周末去看一场演出')

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wishes-page')).toBeVisible()
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain('删除奖励')
      await dialog.accept()
    })
    await page.getByTestId(`wish-reward-delete-${reward.id}`).click()
    await expect(page.getByTestId(`wish-reward-${reward.id}`)).toHaveCount(0)
    await expect.poll(async () => {
      const current = await getHabitOverview(page)
      return current.rewards.some((item) => item.id === reward.id)
    }).toBe(false)

    await openHabits(page)
    await expect(page.getByTestId(`habit-row-${habit.id}`)).not.toContainText('周末去看一场演出')
  })
})
