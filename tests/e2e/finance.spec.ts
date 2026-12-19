import type { Page } from '@playwright/test'
import { expect, test } from './planner-fixture'
import {
  currentMonthKey,
  parseMonthKey,
  shiftMonth,
  toMonthKey
} from '../../src/shared/date'
import type { FinancePageData } from '../../src/shared/finance'
import type { PlannerApi } from '../../src/shared/ipc'

async function getFinancePage(page: Page, month: string): Promise<FinancePageData> {
  return page.evaluate(async (value) => {
    const planner = (window as unknown as { planner: PlannerApi }).planner
    const result = await planner.finance.getPage(value)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    return result.data
  }, month)
}

test.describe('M4b finance module', () => {
  test('E2E-FINANCE-01 records income and expenses and updates the current-month summary', async ({
    planner
  }) => {
    const { page } = planner
    const month = currentMonthKey()
    const parts = parseMonthKey(month)!
    const previousParts = shiftMonth(parts.year, parts.month, -1)
    const previousMonth = toMonthKey(previousParts.year, previousParts.month)

    await page.getByTestId('nav-item-finance').click()
    await expect(page).toHaveURL(/#\/finance$/)
    await expect(page.getByTestId('page-title')).toHaveText('财务记录')
    await expect(page.getByTestId('finance-summary')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('finance-month')).toHaveValue(month)
    await expect(page.getByTestId('finance-income-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-empty')).toBeVisible()

    await page.getByTestId('finance-add').click()
    await expect(page.getByTestId('finance-editor')).toBeVisible()
    await expect(page.getByTestId('finance-category-select').locator('option')).toHaveText([
      '餐饮',
      '交通',
      '购物',
      '居住',
      '医疗',
      '娱乐',
      '学习',
      '人情',
      '其他'
    ])

    await page.getByTestId('finance-type-select').selectOption('收入')
    await expect(page.getByTestId('finance-category-select').locator('option')).toHaveText([
      '工资',
      '奖金',
      '理财',
      '兼职',
      '红包',
      '其他'
    ])
    await expect(page.getByTestId('finance-category-select')).toHaveValue('工资')
    await page.getByTestId('finance-amount-input').fill('5000')
    await page.getByTestId('finance-date-input').fill(`${month}-01`)
    await page.getByTestId('finance-place-input').fill('公司')
    await page.getByTestId('finance-note-input').fill('本月工资')
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)
    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-count')).toContainText('共 1 笔记录')

    await page.getByTestId('finance-add').click()
    await expect(page.getByTestId('finance-editor')).toBeVisible()
    await page.getByTestId('finance-category-select').selectOption('餐饮')
    await page.getByTestId('finance-amount-input').fill('12.34')
    await page.getByTestId('finance-date-input').fill(`${month}-02`)
    await page.getByTestId('finance-place-input').fill('楼下面馆')
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)

    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-category-select').selectOption('交通')
    await page.getByTestId('finance-amount-input').fill('7.66')
    await page.getByTestId('finance-date-input').fill(`${month}-03`)
    await page.getByTestId('finance-place-input').fill('地铁')
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)
    await expect(page.getByTestId('finance-count')).toContainText('共 3 笔记录')
    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('20.00')

    const current = await getFinancePage(page, month)
    expect(current.summary).toEqual({ income: 500000, expense: 2000 })
    expect(current.records).toHaveLength(3)
    expect(current.records.map((record) => record.amount)).toEqual([766, 1234, 500000])

    await page.getByTestId('finance-month').fill(previousMonth)
    await expect(page.getByTestId('finance-empty')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('finance-income-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('0.00')

    await page.getByTestId('finance-add').click()
    await page.getByTestId('finance-category-select').selectOption('购物')
    await page.getByTestId('finance-amount-input').fill('9.99')
    await page.getByTestId('finance-date-input').fill(`${previousMonth}-01`)
    await page.getByTestId('finance-place-input').fill('书店')
    await page.getByTestId('finance-save').click()
    await expect(page.getByTestId('finance-editor')).toHaveCount(0)
    await expect(page.getByTestId('finance-income-total')).toHaveText('0.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('9.99')
    expect((await getFinancePage(page, previousMonth)).summary).toEqual({
      income: 0,
      expense: 999
    })
    expect((await getFinancePage(page, month)).summary).toEqual({
      income: 500000,
      expense: 2000
    })

    await page.getByTestId('finance-month').fill(month)
    await expect(page.getByTestId('finance-count')).toContainText('共 3 笔记录', {
      timeout: 30_000
    })
    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('20.00')

    await page.reload()
    await expect(page.getByTestId('page-title')).toHaveText('财务记录')
    await expect(page.getByTestId('finance-summary')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('finance-income-total')).toHaveText('5000.00')
    await expect(page.getByTestId('finance-expense-total')).toHaveText('20.00')
    await expect(page.getByTestId('finance-count')).toContainText('共 3 笔记录')
  })
})
