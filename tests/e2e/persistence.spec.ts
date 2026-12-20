import type { Page } from '@playwright/test'
import type { PlannerApi } from '../../src/shared/ipc'
import type { WishRecord } from '../../src/shared/wishes'
import { todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { launchPlannerApp } from './launch-planner-app'
import { getModulePage, openModule } from './module-helpers'
import { openYear } from './period-helpers'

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

test.describe('M8 restart persistence', () => {
  test('E2E-PERSIST-01 keeps UI-written business records after the app restarts', async ({
    planner
  }) => {
    const { page, electronApp, userDataDir } = planner
    const today = todayKey()

    await openModule(page, 'books', '阅读记录')
    await expect(page.getByTestId('module-list')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('module-add').click()
    await page.getByTestId('module-title-input').fill('追风筝的人')
    await page.getByTestId('module-field-book_type').fill('文学')
    await page.getByTestId('module-field-finish_date').fill(today)
    await page.getByTestId('module-save').click()
    await expect(page.getByTestId('module-editor')).toHaveCount(0)
    await expect
      .poll(async () => (await getModulePage(page, 'books')).items.map((item) => item.title))
      .toEqual(['追风筝的人'])

    await page.getByTestId('nav-item-finance').click()
    await expect(page.getByTestId('finance-empty')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-amount-input').fill('18.80')
    await page.getByTestId('finance-date-input').fill(today)
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)
    await expect(page.getByTestId('finance-expense-total')).toContainText('18.80')

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wish-empty')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('wish-add').click()
    await expect(page.getByTestId('wish-add-dialog')).toBeVisible()
    await page.getByTestId('wish-content-input').fill('看完三本书')
    await page.getByTestId('wish-trigger-type').selectOption('manual')
    await page.getByTestId('wish-save').click()
    await expect(page.getByTestId('wish-add-dialog')).toHaveCount(0)
    const wish = (await getWishes(page)).find((item) => item.content === '看完三本书')
    expect(wish).toBeDefined()
    await expect(page.getByTestId(`wish-item-${wish!.id}`)).toBeVisible()

    await openYear(page, today.slice(0, 4))
    await expect(page.getByTestId('year-goal-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('year-goal-empty-input').fill('今年读完十二本书')
    await page.getByTestId('year-goal-empty-input').press('Enter')
    await expect(page.locator('[data-testid^="year-goal-input-"]')).toHaveValue('今年读完十二本书')

    await electronApp.close()

    const relaunched = await launchPlannerApp(userDataDir)
    try {
      const secondPage = await relaunched.firstWindow()
      await secondPage.waitForLoadState('domcontentloaded')
      await expect(secondPage.getByTestId('home-page')).toBeVisible({ timeout: 30_000 })

      await openModule(secondPage, 'books', '阅读记录')
      await expect
        .poll(async () => (await getModulePage(secondPage, 'books')).items.map((item) => item.title))
        .toEqual(['追风筝的人'])

      await secondPage.getByTestId('nav-item-finance').click()
      await expect(secondPage.getByTestId('finance-expense-total')).toContainText('18.80')

      await secondPage.getByTestId('nav-item-wishes').click()
      await expect(secondPage.getByTestId(`wish-item-${wish!.id}`)).toBeVisible()

      await openYear(secondPage, today.slice(0, 4))
      await expect(secondPage.locator('[data-testid^="year-goal-input-"]')).toHaveValue(
        '今年读完十二本书'
      )
    } finally {
      await relaunched.close().catch(() => undefined)
    }
  })
})
