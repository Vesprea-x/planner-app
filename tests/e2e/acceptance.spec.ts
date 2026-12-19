import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { getAttachmentFileName } from '../../src/shared/attachments'
import { currentMonthKey, getWeekDates } from '../../src/shared/date'
import type { UpdateHabitInput } from '../../src/shared/habits'
import type { PlannerApi } from '../../src/shared/ipc'
import type { CreateWishInput, WishEvaluationResult, WishRecord } from '../../src/shared/wishes'
import { expect, test } from './planner-fixture'
import { openDay } from './daily-helpers'
import {
  createModuleItem,
  findModuleItemByTitle,
  getModulePage,
  importAttachment,
  openModule
} from './module-helpers'
import {
  createHabit,
  createReward,
  findHabitByName,
  findRewardByText,
  getHabitOverview,
  openMonth,
  openSettings,
  openWeek,
  openYear,
  setHabitStates
} from './period-helpers'

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
)

async function updateHabitByApi(page: Page, input: UpdateHabitInput): Promise<void> {
  await page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.update(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  }, input)
}

async function deleteHabitByApi(page: Page, id: number): Promise<void> {
  await page.evaluate(async (habitId) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.habits.delete(habitId)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  }, id)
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

async function createHabitViaUi(
  page: Page,
  name: string,
  allowances: { daily: number; weekly: number; monthly: number; yearly: number }
): Promise<void> {
  await page.getByTestId('habit-add').click()
  await expect(page.getByTestId('habit-editor')).toBeVisible()
  await page.getByTestId('habit-name-input').fill(name)
  await page.getByTestId('habit-scope-weekly').check()
  await page.getByTestId('habit-scope-monthly').check()
  await page.getByTestId('habit-scope-yearly').check()
  for (const scope of ['daily', 'weekly', 'monthly', 'yearly'] as const) {
    await page.getByTestId(`habit-allowance-${scope}`).fill(String(allowances[scope]))
  }
  await page.getByTestId('habit-save').click()
  await expect(page.getByTestId('habit-editor')).toHaveCount(0)
}

const allScopes = ['daily', 'weekly', 'monthly', 'yearly'] as const

test.describe('M8 acceptance scenarios', () => {
  test('E2E-ACPT-01 creates multi-scope habits with per-period rest allowances', async ({
    planner
  }) => {
    const { page } = planner
    const seed = await getHabitOverview(page)
    for (const name of ['读书', '运动']) {
      await deleteHabitByApi(page, findHabitByName(seed, name).id)
    }

    await openSettings(page)
    await createHabitViaUi(page, '读书', { daily: 1, weekly: 2, monthly: 3, yearly: 4 })
    await createHabitViaUi(page, '运动', { daily: 1, weekly: 1, monthly: 2, yearly: 3 })
    await createHabitViaUi(page, '学英语', { daily: 1, weekly: 1, monthly: 2, yearly: 3 })

    const saved = await getHabitOverview(page)
    for (const name of ['读书', '运动', '学英语']) {
      expect(findHabitByName(saved, name).scope).toEqual([...allScopes])
    }
    expect(findHabitByName(saved, '学英语').restAllowance).toEqual({
      daily: 1,
      weekly: 1,
      monthly: 2,
      yearly: 3
    })
  })

  test('E2E-ACPT-02 checking 读书 in the daily plan increases week, month and year aggregates', async ({
    planner
  }) => {
    const { page } = planner
    const reading = findHabitByName(await getHabitOverview(page), '读书')
    await updateHabitByApi(page, {
      id: reading.id,
      name: reading.name,
      scope: [...allScopes],
      restAllowance: { daily: 1, weekly: 0, monthly: 0, yearly: 0 }
    })

    const date = '2026-12-21'
    await openDay(page, date)
    const checkbox = page.getByTestId(`habit-checkbox-${reading.id}`)
    await expect(checkbox).not.toBeChecked()
    await checkbox.check()
    await expect(checkbox).toBeChecked()

    await openWeek(page, date)
    await expect(page.getByTestId(`week-aggregate-${reading.id}`)).toHaveText(
      '这一周 共读书 1 天'
    )
    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-aggregate-${reading.id}`)).toHaveText(
      '这一月 共读书 1 天'
    )
    await openYear(page, '2026')
    await expect(page.getByTestId(`year-aggregate-${reading.id}`)).toHaveText(
      '这一年 共读书 1 天'
    )
  })

  test('E2E-ACPT-03 marking a completed day as rest keeps the weekly count and flower', async ({
    planner
  }) => {
    const { page } = planner
    const habit = findHabitByName(
      await createHabit(page, {
        name: '晨练',
        scope: ['daily', 'weekly'],
        restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
      }),
      '晨练'
    )
    await setHabitStates(page, habit.id, getWeekDates('2026-12-21'), 'done')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '这一周 共晨练 7 天'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()

    await openDay(page, '2026-12-22')
    const rest = page.getByTestId(`habit-rest-${habit.id}`)
    await expect(rest).toHaveAttribute('aria-pressed', 'false')
    await rest.click()
    await expect(rest).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId(`habit-checkbox-${habit.id}`)).not.toBeChecked()
    await expect(page.getByTestId(`habit-row-${habit.id}`)).toHaveAttribute('data-state', 'rest')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '这一周 共晨练 7 天'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()
  })

  test('E2E-ACPT-04 six completed days plus one rest day shows the weekly flower', async ({
    planner
  }) => {
    const { page } = planner
    const habit = findHabitByName(
      await createHabit(page, {
        name: '背单词',
        scope: ['weekly'],
        restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
      }),
      '背单词'
    )
    await setHabitStates(
      page,
      habit.id,
      ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'],
      'done'
    )
    await setHabitStates(page, habit.id, ['2026-12-27'], 'rest')

    await openWeek(page, '2026-12-21')
    await expect(page.getByTestId(`week-aggregate-${habit.id}`)).toHaveText(
      '这一周 共背单词 7 天'
    )
    await expect(page.getByTestId(`week-habit-flower-${habit.id}`)).toBeVisible()
  })

  test('E2E-ACPT-05 shows the exact monthly message for a require_all reward', async ({
    planner
  }) => {
    const { page } = planner
    const reading = findHabitByName(await getHabitOverview(page), '读书')
    await updateHabitByApi(page, {
      id: reading.id,
      name: reading.name,
      scope: ['monthly'],
      restAllowance: { daily: 1, weekly: 0, monthly: 0, yearly: 0 }
    })
    const english = findHabitByName(
      await createHabit(page, {
        name: '学英语',
        scope: ['monthly'],
        restAllowance: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
      }),
      '学英语'
    )
    const reward = findRewardByText(
      await createReward(page, {
        text: '奖励自己一顿火锅',
        period: 'monthly',
        requireAll: true,
        habitIds: [english.id, reading.id]
      }),
      '奖励自己一顿火锅'
    )
    const dates = Array.from(
      { length: 31 },
      (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`
    )
    await setHabitStates(page, reading.id, dates, 'done')
    await setHabitStates(page, english.id, dates, 'done')

    await openMonth(page, '2026-12')
    await expect(page.getByTestId(`month-reward-${reward.id}`)).toContainText(
      '本月完成读书、学英语，奖励自己一顿火锅吧！'
    )
    await expect(page.getByTestId(`month-habit-flower-${reading.id}`)).toBeVisible()
    await expect(page.getByTestId(`month-habit-flower-${english.id}`)).toBeVisible()
  })

  test('E2E-ACPT-06 twelve books complete a yearly wish and show reminders on all four pages', async ({
    planner
  }) => {
    const { page } = planner
    const content = '今年读完十二本书'
    const result = await createWishByApi(page, {
      content,
      condition: { type: 'module', moduleKey: 'books', year: 2026, count: 12 }
    })
    const target = result.wishes.find((wish) => wish.content === content)
    expect(target).toBeDefined()
    expect(target?.achieved).toBe(false)

    await openDay(page, '2026-12-19')
    for (let month = 1; month <= 12; month += 1) {
      await createModuleItem(page, {
        moduleKey: 'books',
        title: `验收书 ${String(month).padStart(2, '0')}`,
        extra: { book_type: '文学', finish_date: `2026-${String(month).padStart(2, '0')}-15` }
      })
    }

    await expect
      .poll(async () => (await getWishes(page)).find((wish) => wish.id === target!.id)?.achieved)
      .toBe(true)

    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content, {
      timeout: 10_000
    })
    await openWeek(page, '2026-12-19')
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
    await openMonth(page, '2026-12')
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
    await openYear(page, '2026')
    await expect(page.getByTestId('wish-reminder-banner')).toContainText(content)
  })

  test('E2E-ACPT-07 records income 5000 and expenses in the default current month', async ({
    planner
  }) => {
    const { page } = planner
    const month = currentMonthKey()

    await page.getByTestId('nav-item-finance').click()
    await expect(page.getByTestId('finance-summary')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('finance-month')).toHaveValue(month)
    await expect(page.getByTestId('finance-income-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('0.00')

    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-type-select').selectOption('收入')
    await page.getByTestId('finance-amount-input').fill('5000')
    await page.getByTestId('finance-date-input').fill(`${month}-01`)
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)
    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')

    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-category-select').selectOption('餐饮')
    await page.getByTestId('finance-amount-input').fill('12.34')
    await page.getByTestId('finance-date-input').fill(`${month}-02`)
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)

    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-category-select').selectOption('交通')
    await page.getByTestId('finance-amount-input').fill('7.66')
    await page.getByTestId('finance-date-input').fill(`${month}-03`)
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)

    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('20.00')
    await expect(page.getByTestId('finance-count')).toContainText('共 3 笔记录')
  })

  test('E2E-ACPT-09 deleting a record removes or keeps its attachment per the checkbox', async ({
    planner
  }) => {
    const { page, userDataDir } = planner
    const firstPath = await importAttachment(page, 'first.png', PNG_BYTES)
    const secondPath = await importAttachment(page, 'note.txt', Buffer.from('a note'))
    await createModuleItem(page, {
      moduleKey: 'books',
      title: '保留文件的书',
      extra: { book_type: '小说', finish_date: '2026-12-19' },
      photoPaths: [firstPath]
    })
    await createModuleItem(page, {
      moduleKey: 'books',
      title: '删除文件的书',
      extra: { book_type: '散文', finish_date: '2026-12-20' },
      photoPaths: [secondPath]
    })
    await openModule(page, 'books', '阅读记录')
    const data = await getModulePage(page, 'books')
    const keep = findModuleItemByTitle(data, '保留文件的书')
    const remove = findModuleItemByTitle(data, '删除文件的书')
    const keepFilePath = join(
      userDataDir,
      'planner-data',
      'attachments',
      getAttachmentFileName(keep.photoPaths[0]!)
    )
    const removeFilePath = join(
      userDataDir,
      'planner-data',
      'attachments',
      getAttachmentFileName(remove.photoPaths[0]!)
    )
    expect(existsSync(keepFilePath)).toBe(true)
    expect(existsSync(removeFilePath)).toBe(true)

    await page.getByTestId(`module-item-delete-${keep.id}`).click()
    await expect(page.getByTestId('module-delete-dialog')).toBeVisible()
    await expect(page.getByTestId('module-delete-files')).not.toBeChecked()
    await page.getByTestId('module-delete-confirm').click()
    await expect(page.getByTestId('module-delete-dialog')).toHaveCount(0)
    expect(existsSync(keepFilePath)).toBe(true)

    await page.getByTestId(`module-item-delete-${remove.id}`).click()
    await expect(page.getByTestId('module-delete-dialog')).toBeVisible()
    await page.getByTestId('module-delete-files').check()
    await page.getByTestId('module-delete-confirm').click()
    await expect(page.getByTestId('module-delete-dialog')).toHaveCount(0)
    expect(existsSync(removeFilePath)).toBe(false)
    expect(existsSync(keepFilePath)).toBe(true)
  })
})
