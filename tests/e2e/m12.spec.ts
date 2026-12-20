import { expect, test } from './planner-fixture'
import { openDay } from './daily-helpers'
import { openMonth, openWeek, openYear } from './period-helpers'

test.describe('M12 page headers and date navigation', () => {
  test('E2E-M12-HEADERS-01 removes every page-top kicker', async ({ planner }) => {
    const { page } = planner
    const pages: Array<{ hash: string; title: string }> = [
      { hash: '#/', title: '首页日历' },
      { hash: '#/habits', title: '习惯管理' },
      { hash: '#/day/2026-12-19', title: '日计划' },
      { hash: '#/week/2026-12-21', title: '周计划' },
      { hash: '#/month/2026-12', title: '月计划' },
      { hash: '#/year/2026', title: '年计划' },
      { hash: '#/matrix', title: '月度打卡表' },
      { hash: '#/modules/books', title: '阅读记录' },
      { hash: '#/finance', title: '财务记录' },
      { hash: '#/wishes', title: '心愿' },
      { hash: '#/diary', title: '日记' },
      { hash: '#/preferences', title: '偏好设置' }
    ]

    for (const entry of pages) {
      await page.evaluate((hash) => {
        window.location.hash = hash
      }, entry.hash)
      await expect(page.getByTestId('page-title'), entry.hash).toHaveText(entry.title)
      await expect(page.locator('.page-kicker'), entry.hash).toHaveCount(0)
    }
  })

  test('E2E-M12-NAV-01 uses triangle-only previous/next month buttons', async ({ planner }) => {
    const { page } = planner

    await expect(page.getByTestId('calendar-prev')).toHaveText('▲')
    await expect(page.getByTestId('calendar-next')).toHaveText('▼')
    await expect(page.getByTestId('calendar-prev')).toHaveAttribute('aria-label', '上一月')
    await expect(page.getByTestId('calendar-next')).toHaveAttribute('aria-label', '下一月')

    await page.evaluate(() => {
      window.location.hash = '#/matrix'
    })
    await expect(page.getByTestId('page-title')).toHaveText('月度打卡表')
    await expect(page.getByTestId('matrix-prev-month')).toHaveText('▲')
    await expect(page.getByTestId('matrix-next-month')).toHaveText('▼')
    await expect(page.getByTestId('matrix-prev-month')).toHaveAttribute('aria-label', '上个月')
    await expect(page.getByTestId('matrix-next-month')).toHaveAttribute('aria-label', '下个月')
  })

  test('E2E-M12-DAY-01 day calendar changes year/month and jumps to another day', async ({
    planner
  }) => {
    const { page } = planner
    await openDay(page, '2026-12-19')

    await expect(page.getByTestId('mini-calendar-month')).toHaveText('2026 年 12 月')
    const monthHeadingHeight = await page
      .getByTestId('mini-calendar-month')
      .evaluate((element) => element.getBoundingClientRect().height)
    expect(monthHeadingHeight).toBeLessThan(28)
    await page.getByTestId('day-calendar-picker-trigger').click()
    await expect(page.getByTestId('day-calendar-picker')).toBeVisible()
    await page.getByTestId('day-calendar-year-select').selectOption('2027')
    await page.getByTestId('day-calendar-month-select').selectOption('3')
    await page.getByTestId('day-calendar-picker-trigger').click()
    await expect(page.getByTestId('day-calendar-picker')).toBeHidden()

    await expect(page).toHaveURL(/#\/day\/2026-12-19$/)
    await expect(page.getByTestId('mini-calendar-month')).toHaveText('2027 年 3 月')
    await page.getByTestId('mini-calendar-day-2027-03-05').click()
    await expect(page.getByTestId('day-date')).toHaveText('2027-03-05')
    await expect(page.getByTestId('mini-calendar-month')).toHaveText('2027 年 3 月')
  })

  test('E2E-M12-MONTH-01 month calendar header changes year and month', async ({ planner }) => {
    const { page } = planner
    await openMonth(page, '2026-12')

    await page.getByTestId('month-calendar-picker-trigger').click()
    await expect(page.getByTestId('month-calendar-picker')).toBeVisible()
    await page.getByTestId('month-calendar-year-select').selectOption('2025')
    await expect(page).toHaveURL(/#\/month\/2025-12$/)
    await expect(page.getByTestId('month-day-2025-12-01')).toBeVisible()

    await page.getByTestId('month-calendar-picker-trigger').click()
    await expect(page.getByTestId('month-calendar-picker')).toBeVisible()
    await page.getByTestId('month-calendar-month-select').selectOption('2')
    await expect(page).toHaveURL(/#\/month\/2025-02$/)
    await expect(page.getByTestId('month-day-2025-02-28')).toBeVisible()

    await expect(page.getByTestId('month-key')).toHaveText('2025-02')
    await page.getByTestId('month-fact-picker-trigger').click()
    await expect(page.getByTestId('month-fact-picker')).toBeVisible()
    await page.getByTestId('month-fact-year-select').selectOption('2026')
    await expect(page).toHaveURL(/#\/month\/2026-02$/)
    await expect(page.getByTestId('month-key')).toHaveText('2026-02')

    await page.getByTestId('month-fact-picker-trigger').click()
    await expect(page.getByTestId('month-fact-picker')).toBeVisible()
    await page.getByTestId('month-fact-month-select').selectOption('3')
    await expect(page).toHaveURL(/#\/month\/2026-03$/)
    await expect(page.getByTestId('month-key')).toHaveText('2026-03')
    await expect(page.getByTestId('month-day-2026-03-01')).toBeVisible()
  })

  test('E2E-M12-WEEK-YEAR-01 week and year headers offer date pickers', async ({ planner }) => {
    const { page } = planner
    await openWeek(page, '2026-12-21')

    await page.getByTestId('week-picker-trigger').click()
    await expect(page.getByTestId('week-picker')).toBeVisible()
    await page.getByTestId('week-picker-input').fill('2027-01-06')
    await expect(page).toHaveURL(/#\/week\/2027-01-04$/)
    await expect(page.getByTestId('week-start')).toHaveText('2027-01-04')
    await expect(page.getByTestId('week-end')).toHaveText('2027-01-10')

    await openYear(page, '2026')
    await expect(page.getByTestId('year-picker-trigger')).toBeVisible()
    await page.getByTestId('year-picker-trigger').click()
    await expect(page.getByTestId('year-picker')).toBeVisible()
    await page.getByTestId('year-picker-select').selectOption('2028')
    await expect(page).toHaveURL(/#\/year\/2028$/)
    await expect(page.getByTestId('year-key')).toHaveText('2028')
  })
})
