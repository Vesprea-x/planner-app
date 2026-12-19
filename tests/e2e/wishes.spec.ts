import type { Page } from '@playwright/test'
import type { PlannerApi } from '../../src/shared/ipc'
import type { CreateWishInput, WishEvaluationResult, WishRecord } from '../../src/shared/wishes'
import { getWeekDates, todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { openDay } from './daily-helpers'
import {
  createHabit,
  findHabitByName,
  getHabitOverview,
  openMonth,
  openWeek,
  openYear,
  setHabitStates
} from './period-helpers'

async function openWishes(page: Page): Promise<void> {
  await page.getByTestId('nav-item-wishes').click()
  await expect(page.getByTestId('page-title')).toHaveText('心愿')
  await expect(page.getByTestId('wish-add')).toBeVisible({ timeout: 30_000 })
}

async function getWishes(page: Page): Promise<WishRecord[]> {
  return page.evaluate(async () => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.wishes.getPage()
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data.wishes
  })
}

async function createWishByApi(page: Page, input: CreateWishInput): Promise<WishEvaluationResult> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.wishes.create(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, input)
}

async function addManualWish(page: Page, content: string): Promise<WishRecord> {
  await page.getByTestId('wish-add').click()
  await expect(page.getByTestId('wish-add-dialog')).toBeVisible()
  await page.getByTestId('wish-content-input').fill(content)
  await page.getByTestId('wish-trigger-type').selectOption('manual')
  await page.getByTestId('wish-save').click()
  await expect(page.getByTestId('wish-add-dialog')).toHaveCount(0)
  const wish = (await getWishes(page)).find((candidate) => candidate.content === content)
  if (!wish) {
    throw new Error(`Wish not found after save: ${content}`)
  }
  await expect(page.getByTestId(`wish-content-${wish.id}`)).toHaveText(content)
  return wish
}

async function reloadWishes(page: Page): Promise<void> {
  await page.reload()
  await expect(page.getByTestId('page-title')).toHaveText('心愿', { timeout: 30_000 })
  await expect(page.getByTestId('wish-add')).toBeVisible({ timeout: 30_000 })
}

test.describe('M5 wishes', () => {
  test('E2E-WISH-01 creates a wish with the structured trigger-condition UI', async ({ planner }) => {
    const { page } = planner
    const overview = await getHabitOverview(page)
    const reading = findHabitByName(overview, '读书')

    await openWishes(page)
    await expect(page.getByTestId('wishes-page')).toBeVisible()
    await expect(page.getByTestId('wish-empty')).toBeVisible()
    await expect(page.getByTestId('wish-count')).toContainText('还没有心愿')

    await page.getByTestId('wish-add').click()
    await expect(page.getByTestId('wish-add-dialog')).toBeVisible()
    await expect(page.getByTestId('wish-trigger-type').locator('option')).toHaveText([
      '习惯是否全勤',
      '记录模块完成数量',
      '财务目标',
      '手动标记达成'
    ])

    await page.getByTestId('wish-trigger-type').selectOption('module')
    await expect(page.getByTestId('wish-condition-module').locator('option')).toHaveText([
      '阅读（预置）',
      '观影（预置）',
      '运动（预置）',
      '美食（预置）',
      '学习（预置）',
      '旅行（预置）'
    ])
    await expect(page.getByTestId('wish-condition-module-year')).toHaveValue(
      String(new Date().getFullYear())
    )
    await expect(page.getByTestId('wish-condition-module-count')).toHaveValue('1')

    await page.getByTestId('wish-trigger-type').selectOption('finance')
    await expect(page.getByTestId('wish-condition-finance-type').locator('option')).toHaveText([
      '收入目标',
      '支出目标'
    ])
    await expect(page.getByTestId('wish-condition-finance-period').locator('option')).toHaveText([
      '月',
      '年'
    ])
    await expect(page.getByTestId('wish-condition-finance-amount')).toBeVisible()

    await page.getByTestId('wish-trigger-type').selectOption('manual')
    await expect(page.getByTestId('wish-condition-period')).toHaveCount(0)
    await expect(page.getByTestId('wish-condition-module')).toHaveCount(0)
    await expect(page.getByTestId('wish-condition-finance-amount')).toHaveCount(0)

    await page.getByTestId('wish-trigger-type').selectOption('habit')
    await page.getByTestId(`wish-condition-habit-${reading.id}`).check()
    await expect(page.getByTestId('wish-condition-period')).toBeEnabled()
    await page.getByTestId('wish-condition-period').selectOption('daily')
    await expect(page.getByTestId('wish-condition-require-all')).toBeDisabled()
    await expect(page.getByTestId('wish-condition-module')).toHaveCount(0)

    await page.getByTestId('wish-content-input').fill('每天读几页书')
    await page.getByTestId('wish-save').click()
    await expect(page.getByTestId('wish-add-dialog')).toHaveCount(0)

    const wish = (await getWishes(page)).find((candidate) => candidate.content === '每天读几页书')
    expect(wish).toBeDefined()
    expect(wish).toMatchObject({
      content: '每天读几页书',
      triggerType: 'habit',
      condition: {
        type: 'habit',
        habitIds: [reading.id],
        period: 'daily',
        requireAll: true
      },
      achieved: false,
      achievedAt: null
    })
    await expect(page.getByTestId(`wish-status-${wish!.id}`)).toHaveText('待达成')
    await expect(page.getByTestId(`wish-condition-${wish!.id}`)).toHaveText(
      `习惯全勤：${reading.name}（每日，按日计划小红花口径）`
    )
  })

  test('E2E-WISH-02 adds, edits, deletes and reloads a wish persistently', async ({ planner }) => {
    const { page } = planner
    await openWishes(page)
    const wish = await addManualWish(page, '整理一次旅行计划')

    await reloadWishes(page)
    await expect(page.getByTestId(`wish-item-${wish.id}`)).toBeVisible()
    await expect(page.getByTestId(`wish-content-${wish.id}`)).toHaveText('整理一次旅行计划')

    await page.getByTestId(`wish-edit-${wish.id}`).click()
    await expect(page.getByTestId('wish-inline-editor')).toBeVisible()
    await page.getByTestId('wish-content-input').fill('整理一次秋日旅行计划')
    await page.getByTestId('wish-save').click()
    await expect(page.getByTestId('wish-inline-editor')).toHaveCount(0)
    await expect(page.getByTestId(`wish-content-${wish.id}`)).toHaveText('整理一次秋日旅行计划')

    await page.reload()
    await expect(page.getByTestId(`wish-content-${wish.id}`)).toHaveText(
      '整理一次秋日旅行计划',
      { timeout: 30_000 }
    )

    await page.getByTestId(`wish-delete-${wish.id}`).click()
    await expect(page.getByTestId('wish-delete-dialog')).toBeVisible()
    await page.getByTestId('wish-delete-confirm').click()
    await expect(page.getByTestId('wish-delete-dialog')).toHaveCount(0)
    await expect(page.getByTestId(`wish-item-${wish.id}`)).toHaveCount(0)
    await expect(page.getByTestId('wish-empty')).toBeVisible()

    await reloadWishes(page)
    await expect(page.getByTestId('wish-empty')).toBeVisible()
    await expect.poll(async () => (await getWishes(page)).length).toBe(0)
  })

  test('E2E-WISH-03 shows and persists manual achievement state and achieved_at', async ({
    planner
  }) => {
    const { page } = planner
    await openWishes(page)
    const wish = await addManualWish(page, '学会一首新曲子')
    await expect(page.getByTestId(`wish-status-${wish.id}`)).toHaveText('待达成')
    await expect(page.getByTestId(`wish-achieved-at-${wish.id}`)).toHaveCount(0)

    await page.getByTestId(`wish-manual-${wish.id}`).click()
    await expect(page.getByTestId(`wish-status-${wish.id}`)).toHaveText('已达成')
    await expect(page.getByTestId(`wish-achieved-at-${wish.id}`)).toBeVisible()
    const achievedAt = await page
      .getByTestId(`wish-achieved-at-${wish.id}`)
      .getAttribute('datetime')
    expect(achievedAt).toBeTruthy()
    const record = (await getWishes(page)).find((candidate) => candidate.id === wish.id)
    expect(record?.achieved).toBe(true)
    expect(record?.achievedAt).toBe(achievedAt)

    await page.reload()
    await expect(page.getByTestId(`wish-status-${wish.id}`)).toHaveText('已达成', {
      timeout: 30_000
    })
    await expect(page.getByTestId(`wish-achieved-at-${wish.id}`)).toBeVisible()

    await page.getByTestId(`wish-manual-${wish.id}`).click()
    await expect(page.getByTestId(`wish-status-${wish.id}`)).toHaveText('待达成')
    await expect(page.getByTestId(`wish-achieved-at-${wish.id}`)).toHaveCount(0)
    const cleared = (await getWishes(page)).find((candidate) => candidate.id === wish.id)
    expect(cleared?.achieved).toBe(false)
    expect(cleared?.achievedAt).toBeNull()
  })

  test('E2E-WISH-04 shows achieved banners on all four plan pages and toasts once', async ({
    planner
  }) => {
    const { page } = planner
    const today = todayKey()
    const year = today.slice(0, 4)
    const month = today.slice(0, 7)
    const weeklyDates = getWeekDates(today)

    const createdHabit = await createHabit(page, {
      name: 'E2E 晨间快走',
      scope: ['weekly'],
      restAllowance: { daily: 0, weekly: 1, monthly: 0, yearly: 0 }
    })
    const habit = findHabitByName(createdHabit, 'E2E 晨间快走')
    await setHabitStates(page, habit.id, weeklyDates, 'done')

    await openDay(page, today)
    await expect(page.getByTestId('wish-reminder-banner')).toHaveCount(0)

    const content = '这一周坚持晨间快走'
    const result = await createWishByApi(page, {
      content,
      condition: { type: 'habit', habitIds: [habit.id], period: 'weekly', requireAll: true }
    })
    const wish = result.wishes.find((candidate) => candidate.content === content)
    expect(wish).toBeDefined()
    expect(wish?.achieved).toBe(true)
    expect(result.newlyAchieved.map((candidate) => candidate.id)).toContain(wish!.id)

    await expect(page.getByTestId('wish-reminder-banner')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId(`wish-reminder-${wish!.id}`)).toContainText(content)

    const toast = page
      .locator('.ant-message-notice-title')
      .filter({ hasText: `心愿达成：${content}` })
    await expect(toast).toBeVisible({ timeout: 10_000 })
    await expect(toast).toHaveCount(1)
    await expect(toast).toHaveCount(0, { timeout: 8_000 })

    const toasted = await page.evaluate(() =>
      JSON.parse(window.sessionStorage.getItem('e-planner.wish-achieved-toasts') ?? '[]')
    )
    expect(toasted).toEqual([wish!.id])

    await page.evaluate(async () => {
      const planner = (window as unknown as { planner: PlannerApi }).planner
      const evaluation = await planner.wishes.evaluate()
      if (!evaluation.ok) {
        throw new Error(evaluation.error.message)
      }
    })
    await page.waitForTimeout(500)
    await expect(
      page.locator('.ant-message-notice-title').filter({ hasText: `心愿达成：${content}` })
    ).toHaveCount(0)

    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
    await openWeek(page, today)
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
    await openMonth(page, month)
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
    await openYear(page, year)
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
  })

  test('E2E-WISH-05 adds in a modal and edits inline inside the wish list', async ({ planner }) => {
    const { page } = planner
    await openWishes(page)
    await expect(page.getByTestId('wish-empty')).toBeVisible()

    await page.getByTestId('wish-empty-add').click()
    await expect(page.getByTestId('wish-add-dialog')).toBeVisible()

    await page.getByTestId('wish-content-input').fill('去做一件一直想做的事')
    await page.getByTestId('wish-trigger-type').selectOption('manual')
    await page.getByTestId('wish-save').click()
    await expect(page.getByTestId('wish-add-dialog')).toHaveCount(0)

    const wish = (await getWishes(page)).find(
      (candidate) => candidate.content === '去做一件一直想做的事'
    )
    expect(wish).toBeDefined()
    await expect(page.getByTestId(`wish-item-${wish!.id}`)).toBeVisible()

    await page.getByTestId(`wish-edit-${wish!.id}`).click()
    await expect(page.getByTestId('wish-inline-editor')).toBeVisible()
    await expect(page.getByTestId('wish-add-dialog')).toHaveCount(0)
    await page.getByTestId('wish-content-input').fill('去做一件一直想做的事（已完成）')
    await page.getByTestId('wish-save').click()
    await expect(page.getByTestId('wish-inline-editor')).toHaveCount(0)
    await expect(page.getByTestId(`wish-content-${wish!.id}`)).toHaveText(
      '去做一件一直想做的事（已完成）'
    )
  })
})
