import { expect, type Page } from '@playwright/test'

export async function selectCalendarMonth(
  page: Page,
  year: number,
  month: number
): Promise<void> {
  await page.getByTestId('calendar-year').click()
  await expect(page.getByTestId('calendar-year-picker')).toBeVisible()
  await page.getByTestId(`calendar-year-option-${year}`).click()

  await page.getByTestId('calendar-month').click()
  await expect(page.getByTestId('calendar-month-picker')).toBeVisible()
  await page.getByTestId(`calendar-month-option-${month}`).click()

  await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(year))
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', String(month))
}
