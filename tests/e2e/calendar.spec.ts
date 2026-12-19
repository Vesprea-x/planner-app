import { addDays, daysInMonth, getWeekdayIndex, toMonthKey, todayKey } from '../../src/shared/date'
import { expect, test } from './planner-fixture'
import { selectCalendarMonth } from './calendar-helpers'

test.describe('M1 home calendar', () => {
  test('E2E-CAL-01 shows a Monday-first 7-column month grid with complete dates and padding', async ({
    planner
  }) => {
    const { page } = planner

    await expect(page.getByTestId('page-title')).toHaveText('首页日历')
    expect(await page.locator('.calendar-weekday-cells span').allTextContents()).toEqual([
      '周一',
      '周二',
      '周三',
      '周四',
      '周五',
      '周六',
      '周日'
    ])

    const rows = page.getByTestId('calendar-week-row')
    const rowCount = await rows.count()
    expect(rowCount).toBeGreaterThanOrEqual(4)
    expect(rowCount).toBeLessThanOrEqual(6)

    const dates: string[] = []
    for (let index = 0; index < rowCount; index += 1) {
      const cells = rows.nth(index).locator('.calendar-day')
      await expect(cells).toHaveCount(7)
      const rowDates = await cells.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('data-date') ?? '')
      )
      expect(getWeekdayIndex(rowDates[0])).toBe(0)
      expect(getWeekdayIndex(rowDates[6])).toBe(6)
      dates.push(...rowDates)
    }

    for (let index = 1; index < dates.length; index += 1) {
      expect(dates[index]).toBe(addDays(dates[index - 1], 1))
    }

    const year = Number(await page.getByTestId('calendar-year').getAttribute('data-year'))
    const month = Number(await page.getByTestId('calendar-month').getAttribute('data-month'))
    const monthKey = toMonthKey(year, month)
    const currentMonthDates = dates.filter((date) => date.startsWith(`${monthKey}-`))

    expect(currentMonthDates).toHaveLength(daysInMonth(year, month))
    expect(currentMonthDates[0]).toBe(`${monthKey}-01`)
    expect(currentMonthDates[currentMonthDates.length - 1]).toBe(
      `${monthKey}-${String(daysInMonth(year, month)).padStart(2, '0')}`
    )
    await expect(page.locator('.calendar-day.is-outside')).toHaveCount(
      dates.length - daysInMonth(year, month)
    )
  })

  test('E2E-CAL-02 highlights today exactly once', async ({ planner }) => {
    const { page } = planner
    const today = todayKey()
    const todayCell = page.getByTestId(`calendar-day-${today}`)

    await expect(todayCell).toBeVisible()
    await expect(todayCell).toHaveAttribute('aria-current', 'date')
    await expect(todayCell).toHaveClass(/\bis-today\b/)
    await expect(page.locator('.calendar-day.is-today')).toHaveCount(1)

    const todayColor = await todayCell
      .locator('.calendar-day-number')
      .evaluate((element) => getComputedStyle(element).backgroundColor)
    const otherDayColor = await page
      .locator('.calendar-day:not(.is-today) .calendar-day-number')
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor)

    expect(todayColor).not.toBe(otherDayColor)
  })

  test('E2E-CAL-03 changes months with previous/next across a year boundary', async ({
    planner
  }) => {
    const { page } = planner
    const currentYear = Number(await page.getByTestId('calendar-year').getAttribute('data-year'))

    await selectCalendarMonth(page, currentYear - 1, 12)
    await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(currentYear - 1))
    await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', '12')

    await page.getByTestId('calendar-next').click()
    await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(currentYear))
    await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', '1')

    await page.getByTestId('calendar-prev').click()
    await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(currentYear - 1))
    await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', '12')
  })

  test('E2E-CAL-04 opens the quick year/month picker and moves the calendar', async ({
    planner
  }) => {
    const { page } = planner
    const currentYear = Number(await page.getByTestId('calendar-year').getAttribute('data-year'))
    const targetYear = currentYear - 2

    await selectCalendarMonth(page, targetYear, 7)

    await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(targetYear))
    await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', '7')
    await expect(page.getByTestId('home-page')).toBeVisible()
    await expect(page.getByTestId(`calendar-day-${targetYear}-07-01`)).toBeVisible()
    await expect(page.getByTestId(`calendar-day-${targetYear}-07-31`)).toBeVisible()
  })

  test('E2E-CAL-05 keeps number links and the picker button on separate, non-overlapping hit areas', async ({
    planner
  }) => {
    const { page } = planner
    const controlIds: string[] = ['calendar-year', 'calendar-month', 'calendar-picker-trigger']

    const controls = await page.evaluate((ids) => {
      return ids.map((id) => {
        const element = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
        if (!element) {
          throw new Error(`Missing control: ${id}`)
        }
        const rect = element.getBoundingClientRect()
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        const owner = hit instanceof Element ? hit.closest('[data-testid]') : null
        return {
          id,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          hitTestId: owner?.getAttribute('data-testid') ?? null,
          hitInsideSelf: hit instanceof Node ? element.contains(hit) : false
        }
      })
    }, controlIds)

    for (let left = 0; left < controls.length; left += 1) {
      const first = controls[left]
      expect(first.hitTestId).toBe(first.id)
      expect(first.hitInsideSelf).toBe(true)

      for (let right = left + 1; right < controls.length; right += 1) {
        const second = controls[right]
        const overlaps =
          first.x < second.x + second.width &&
          first.x + first.width > second.x &&
          first.y < second.y + second.height &&
          first.y + first.height > second.y
        expect(overlaps).toBe(false)
      }
    }

    await page.getByTestId('calendar-picker-trigger').click()
    await expect(page.getByTestId('calendar-picker')).toBeVisible()
    await expect(page.getByTestId('home-page')).toBeVisible()

    await page.getByTestId('calendar-picker-trigger').click()
    await expect(page.getByTestId('calendar-picker')).toBeHidden()
  })

  test('E2E-CAL-06 every week row jumps to its Monday as the week start', async ({
    planner
  }) => {
    const { page } = planner

    const rows = page.getByTestId('calendar-week-row')
    const rowCount = await rows.count()
    let firstWeekStart = ''

    for (let index = 0; index < rowCount; index += 1) {
      const row = rows.nth(index)
      const weekStart = await row.getAttribute('data-week-start')
      const firstDate = await row.locator('.calendar-day').first().getAttribute('data-date')
      expect(weekStart).toBe(firstDate)
      if (index === 0) {
        firstWeekStart = weekStart ?? ''
      }
      await expect(row.getByTestId('week-link')).toHaveAttribute(
        'href',
        new RegExp(`#/week/${weekStart}$`)
      )
    }

    await rows.first().getByTestId('week-link').click()
    await expect(page.getByTestId('week-page')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`#/week/${firstWeekStart}$`))
    await expect(page.getByTestId('week-start')).toHaveText(firstWeekStart)
    await expect(page.getByTestId('week-end')).toHaveText(addDays(firstWeekStart, 6))
  })
})
