import { describe, expect, it } from 'vitest'
import {
  FINANCE_EXPENSE_CATEGORIES,
  FINANCE_INCOME_CATEGORIES,
  formatYuan,
  getFinanceCategories,
  isFinanceCategory,
  parseYuanToCents
} from '../../src/shared/finance'

describe('M4b finance money helpers', () => {
  it('UT-FINANCE-01 converts yuan strings to integer cents and formats exactly two decimals', () => {
    expect(parseYuanToCents('0')).toBe(0)
    expect(parseYuanToCents('0.1')).toBe(10)
    expect(parseYuanToCents('0.2')).toBe(20)
    expect(parseYuanToCents(' 1234.5 ')).toBe(123450)
    expect(parseYuanToCents('1234.56')).toBe(123456)
    expect(parseYuanToCents('00012.30')).toBe(1230)
    expect(parseYuanToCents('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER)

    for (const invalid of ['', ' ', '-1', '1.234', '12.', '.5', 'abc', '1e2', 'NaN', '90071992547409.92']) {
      expect(parseYuanToCents(invalid), invalid).toBeNull()
    }

    expect(formatYuan(0)).toBe('0.00')
    expect(formatYuan(1)).toBe('0.01')
    expect(formatYuan(10)).toBe('0.10')
    expect(formatYuan(20)).toBe('0.20')
    expect(formatYuan(30)).toBe('0.30')
    expect(formatYuan(500000)).toBe('5000.00')
    expect(formatYuan(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91')
    expect(() => formatYuan(-1)).toThrow(RangeError)
    expect(() => formatYuan(1.5)).toThrow(RangeError)
    expect(() => formatYuan(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError)

    expect(getFinanceCategories('支出')).toEqual(FINANCE_EXPENSE_CATEGORIES)
    expect(getFinanceCategories('收入')).toEqual(FINANCE_INCOME_CATEGORIES)
    expect(FINANCE_EXPENSE_CATEGORIES).toEqual([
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
    expect(FINANCE_INCOME_CATEGORIES).toEqual(['工资', '奖金', '理财', '兼职', '红包', '其他'])
    expect(isFinanceCategory('支出', '餐饮')).toBe(true)
    expect(isFinanceCategory('收入', '餐饮')).toBe(false)
    expect(isFinanceCategory('支出', '旅行')).toBe(false)
  })
})
