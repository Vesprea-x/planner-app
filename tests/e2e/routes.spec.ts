import type { Page } from '@playwright/test'
import {
  addDays,
  currentMonthKey,
  getWeekStart,
  toMonthKey,
  todayKey
} from '../../src/shared/date'
import { expect, test } from './planner-fixture'

async function expectHash(page: Page, path: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#${path}`)
}

async function openHash(page: Page, path: string): Promise<void> {
  await page.evaluate((nextPath) => {
    window.location.hash = `#${nextPath}`
  }, path)
}

test.describe('M1 route contract', () => {
  test('E2E-ROUTE-01 year, month and date numbers navigate with the displayed parameters', async ({
    planner
  }) => {
    const { page } = planner
    const year = Number(await page.getByTestId('calendar-year').getAttribute('data-year'))
    const month = Number(await page.getByTestId('calendar-month').getAttribute('data-month'))

    await page.getByTestId('calendar-year').dblclick()
    await expectHash(page, `/year/${String(year).padStart(4, '0')}`)
    await expect(page.getByTestId('year-page')).toBeVisible()
    await expect(page.getByTestId('year-key')).toHaveText(String(year))

    await page.getByTestId('back-home').click()
    await expect(page.getByTestId('home-page')).toBeVisible()
    await page.getByTestId('calendar-month').dblclick()
    await expectHash(page, `/month/${toMonthKey(year, month)}`)
    await expect(page.getByTestId('month-page')).toBeVisible()
    await expect(page.getByTestId('month-fact-year')).toHaveAttribute('data-year', String(year))
    await expect(page.getByTestId('month-fact-month')).toHaveAttribute('data-month', String(month))

    await page.getByTestId('back-home').click()
    await expect(page.getByTestId('home-page')).toBeVisible()
    const date = todayKey()
    const dayCell = page.getByTestId(`calendar-day-${date}`)
    await expect(dayCell).toBeVisible()
    await dayCell.click()
    await expectHash(page, `/day/${date}`)
    await expect(page.getByTestId('day-page')).toBeVisible()
    await expect(page.getByTestId('day-date')).toHaveText(date)
  })

  test('E2E-ROUTE-02 valid direct routes stay canonical, week uses Monday, invalid params fall back', async ({
    planner
  }) => {
    const { page } = planner
    const today = todayKey()
    const month = currentMonthKey()
    const year = String(new Date().getFullYear())
    const currentWeekStart = getWeekStart(today)
    const currentWeekEnd = addDays(currentWeekStart, 6)

    await openHash(page, '/day/2024-02-29')
    await expect(page.getByTestId('day-page')).toBeVisible()
    await expectHash(page, '/day/2024-02-29')
    await expect(page.getByTestId('day-date')).toHaveText('2024-02-29')

    await page.reload()
    await expect(page.getByTestId('day-page')).toBeVisible()
    await expectHash(page, '/day/2024-02-29')
    await expect(page.getByTestId('day-date')).toHaveText('2024-02-29')

    await openHash(page, '/day/2025-02-30')
    await expect(page.getByTestId('day-page')).toBeVisible()
    await expectHash(page, `/day/${today}`)
    await expect(page.getByTestId('day-date')).toHaveText(today)

    await openHash(page, '/day')
    await expect(page.getByTestId('day-page')).toBeVisible()
    await expectHash(page, `/day/${today}`)
    await expect(page.getByTestId('day-date')).toHaveText(today)

    await openHash(page, '/week/2025-12-31')
    await expect(page.getByTestId('week-page')).toBeVisible()
    await expectHash(page, '/week/2025-12-31')
    await expect(page.getByTestId('week-start')).toHaveText('2025-12-29')
    await expect(page.getByTestId('week-end')).toHaveText('2026-01-04')

    await openHash(page, '/week/2024-02-30')
    await expect(page.getByTestId('week-page')).toBeVisible()
    await expectHash(page, `/week/${today}`)
    await expect(page.getByTestId('week-start')).toHaveText(currentWeekStart)
    await expect(page.getByTestId('week-end')).toHaveText(currentWeekEnd)

    await openHash(page, '/week')
    await expect(page.getByTestId('week-page')).toBeVisible()
    await expectHash(page, `/week/${today}`)
    await expect(page.getByTestId('week-start')).toHaveText(currentWeekStart)
    await expect(page.getByTestId('week-end')).toHaveText(currentWeekEnd)

    await openHash(page, '/month/2024-02')
    await expect(page.getByTestId('month-page')).toBeVisible()
    await expectHash(page, '/month/2024-02')
    await expect(page.getByTestId('month-fact-year')).toHaveAttribute('data-year', '2024')
    await expect(page.getByTestId('month-fact-month')).toHaveAttribute('data-month', '2')

    await openHash(page, '/month/2025-13')
    await expect(page.getByTestId('month-page')).toBeVisible()
    await expectHash(page, `/month/${month}`)
    await expect(page.getByTestId('month-fact-month')).toHaveAttribute(
      'data-month',
      String(Number(month.slice(5, 7)))
    )

    await openHash(page, '/month')
    await expect(page.getByTestId('month-page')).toBeVisible()
    await expectHash(page, `/month/${month}`)
    await expect(page.getByTestId('month-fact-month')).toHaveAttribute(
      'data-month',
      String(Number(month.slice(5, 7)))
    )

    await openHash(page, '/year/2024')
    await expect(page.getByTestId('year-page')).toBeVisible()
    await expectHash(page, '/year/2024')
    await expect(page.getByTestId('year-key')).toHaveText('2024')

    await openHash(page, '/year/0000')
    await expect(page.getByTestId('year-page')).toBeVisible()
    await expectHash(page, `/year/${year}`)
    await expect(page.getByTestId('year-key')).toHaveText(year)

    await openHash(page, '/year')
    await expect(page.getByTestId('year-page')).toBeVisible()
    await expectHash(page, `/year/${year}`)
    await expect(page.getByTestId('year-key')).toHaveText(year)
  })
})
