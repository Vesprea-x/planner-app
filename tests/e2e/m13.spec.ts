import { expect, test } from './planner-fixture'
import { openDay } from './daily-helpers'
import { openMonth, openWeek, openYear } from './period-helpers'

test.describe('M13 date navigation', () => {
  test('E2E-M13-DAY-02 moves by day and steps the mini calendar by month', async ({ planner }) => {
    const { page } = planner
    await openDay(page, '2026-12-31')

    await expect(page.getByTestId('day-prev')).toHaveText('▲')
    await expect(page.getByTestId('day-prev')).toHaveAttribute('aria-label', '前一天')
    await expect(page.getByTestId('day-next')).toHaveText('▼')
    await expect(page.getByTestId('day-next')).toHaveAttribute('aria-label', '后一天')

    await page.getByTestId('day-calendar-prev').click()
    await expect(page.getByTestId('day-calendar-month')).toHaveAttribute('data-month', '11')
    await expect(page).toHaveURL(/#\/day\/2026-12-31$/)

    await page.getByTestId('day-calendar-next').click()
    await expect(page.getByTestId('day-calendar-month')).toHaveAttribute('data-month', '12')
    await page.getByTestId('day-next').click()
    await expect(page).toHaveURL(/#\/day\/2027-01-01$/)
    await expect(page.getByTestId('day-date')).toHaveText('2027-01-01')
    await expect(page.getByTestId('day-calendar-year')).toHaveAttribute('data-year', '2027')
    await expect(page.getByTestId('day-calendar-month')).toHaveAttribute('data-month', '1')

    await page.getByTestId('day-prev').click()
    await expect(page).toHaveURL(/#\/day\/2026-12-31$/)
    await expect(page.getByTestId('day-date')).toHaveText('2026-12-31')
  })

  test('E2E-M13-MONTH-02 steps the calendar by month with the arrows', async ({ planner }) => {
    const { page } = planner
    await openMonth(page, '2026-12')

    await expect(page.getByTestId('month-calendar-prev')).toHaveText('▲')
    await expect(page.getByTestId('month-calendar-next')).toHaveText('▼')
    await page.getByTestId('month-calendar-prev').click()
    await expect(page).toHaveURL(/#\/month\/2026-11$/)
    await expect(page.getByTestId('month-fact-year')).toHaveAttribute('data-year', '2026')
    await expect(page.getByTestId('month-fact-month')).toHaveAttribute('data-month', '11')
    await page.getByTestId('month-calendar-next').click()
    await expect(page).toHaveURL(/#\/month\/2026-12$/)
  })

  test('E2E-M13-WEEK-02 steps by week and selects a week from either date box', async ({ planner }) => {
    const { page } = planner
    await openWeek(page, '2026-12-21')

    await expect(page.getByTestId('week-prev')).toHaveText('▲')
    await expect(page.getByTestId('week-next')).toHaveText('▼')
    await page.getByTestId('week-next').click()
    await expect(page).toHaveURL(/#\/week\/2026-12-28$/)
    await expect(page.getByTestId('week-start')).toHaveText('2026-12-28')
    await page.getByTestId('week-prev').click()
    await expect(page).toHaveURL(/#\/week\/2026-12-21$/)

    await page.getByTestId('week-end').click()
    await expect(page.getByTestId('week-picker')).toBeVisible()
    await expect(page.getByTestId('week-picker')).toContainText('2026 年 12 月')
    await page.getByTestId('week-picker-next').click()
    await expect(page.getByTestId('week-picker')).toContainText('2027 年 1 月')
    await page.getByTestId('week-picker-day-2027-01-06').click()
    await expect(page).toHaveURL(/#\/week\/2027-01-04$/)
    await expect(page.getByTestId('week-start')).toHaveText('2027-01-04')
    await expect(page.getByTestId('week-end')).toHaveText('2027-01-10')
  })

  test('E2E-M13-YEAR-02 steps by year and opens a year option list', async ({ planner }) => {
    const { page } = planner
    await openYear(page, '2026')

    await expect(page.getByTestId('year-prev')).toHaveText('▲')
    await expect(page.getByTestId('year-next')).toHaveText('▼')
    await page.getByTestId('year-next').click()
    await expect(page).toHaveURL(/#\/year\/2027$/)
    await expect(page.getByTestId('year-key')).toHaveText('2027')
    await page.getByTestId('year-prev').click()
    await expect(page).toHaveURL(/#\/year\/2026$/)

    await page.getByTestId('year-key').click()
    await expect(page.getByTestId('year-key-picker')).toBeVisible()
    await page.getByTestId('year-key-option-2028').click()
    await expect(page).toHaveURL(/#\/year\/2028$/)
    await expect(page.getByTestId('year-key')).toHaveText('2028')
  })

  test('E2E-M13-HOME-02 home uses compact arrows, direct pickers and double-click navigation', async ({
    planner
  }) => {
    const { page } = planner

    await expect(page.locator('.calendar-nav-button')).toHaveCount(0)
    await expect(page.getByTestId('calendar-prev')).toBeVisible()
    await expect(page.getByTestId('calendar-next')).toBeVisible()

    await page.getByTestId('calendar-year').click()
    await expect(page.getByTestId('calendar-year-picker')).toBeVisible()
    await page.getByTestId('calendar-year-option-2025').click()
    await expect(page.getByTestId('home-page')).toBeVisible()
    await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', '2025')

    await page.getByTestId('calendar-month').click()
    await expect(page.getByTestId('calendar-month-picker')).toBeVisible()
    await page.getByTestId('calendar-month-option-3').click()
    await expect(page.getByTestId('home-page')).toBeVisible()
    await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', '3')
    await page.getByTestId('calendar-month').dblclick()
    await expect(page).toHaveURL(/#\/month\/2025-03$/)

    await page.evaluate(() => {
      window.location.hash = '#/'
    })
    await expect(page.getByTestId('home-page')).toBeVisible()
    await page.getByTestId('calendar-year').click()
    await page.getByTestId('calendar-year-option-2025').click()
    await page.getByTestId('calendar-year').dblclick()
    await expect(page).toHaveURL(/#\/year\/2025$/)
  })
})
