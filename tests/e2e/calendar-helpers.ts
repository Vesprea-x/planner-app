import { expect, type Page } from '@playwright/test'

export async function selectCalendarMonth(
  page: Page,
  year: number,
  month: number
): Promise<void> {
  await page.getByTestId('calendar-picker-trigger').click()
  await expect(page.getByTestId('calendar-picker')).toBeVisible()

  await page.getByTestId('calendar-year-select').selectOption(String(year))
  await page.getByTestId('calendar-month-select').selectOption(String(month))

  await page.getByTestId('calendar-picker-trigger').click()
  await expect(page.getByTestId('calendar-picker')).toBeHidden()
  await expect(page.getByTestId('calendar-year')).toHaveAttribute('data-year', String(year))
  await expect(page.getByTestId('calendar-month')).toHaveAttribute('data-month', String(month))
}
