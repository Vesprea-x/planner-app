import { todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { launchPlannerApp } from './launch-planner-app'
import { getModulePage, openModule } from './module-helpers'
import { openYear } from './period-helpers'

test.describe('M8 restart persistence', () => {
  test('E2E-PERSIST-01 keeps UI-written business records after the app restarts', async ({
    planner
  }) => {
    const { page, electronApp, userDataDir } = planner
    const today = todayKey()
    const year = today.slice(0, 4)

    await openModule(page, 'books', '阅读记录')
    await expect(page.getByTestId('module-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('module-empty-input').fill('追风筝的人')
    await page.getByTestId('module-empty-input').press('Enter')
    await expect
      .poll(async () => (await getModulePage(page, 'books')).items.map((item) => item.title))
      .toEqual(['追风筝的人'])

    await page.getByTestId('nav-item-finance').click()
    await expect(page.getByTestId('finance-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('finance-empty-input').fill('18.80')
    await page.getByTestId('finance-empty-input').press('Tab')
    await expect(page.getByTestId('finance-expense-total')).toContainText('18.80')

    await page.getByTestId('nav-item-wishes').click()
    await expect(page.getByTestId('wish-empty-input')).toBeVisible({ timeout: 30_000 })
    await page.getByTestId('wish-empty-input').fill('看完三本书')
    await page.getByTestId('wish-empty-input').press('Enter')
    await expect(page.getByTestId('wish-item-1')).toContainText('看完三本书')

    await openYear(page, year)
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
      await expect(secondPage.getByTestId('wish-item-1')).toContainText('看完三本书')

      await openYear(secondPage, year)
      await expect(secondPage.locator('[data-testid^="year-goal-input-"]')).toHaveValue(
        '今年读完十二本书'
      )
    } finally {
      await relaunched.close().catch(() => undefined)
    }
  })
})
