export const FINANCE_TYPES = ['收入', '支出'] as const

export type FinanceType = (typeof FINANCE_TYPES)[number]

export const FINANCE_EXPENSE_CATEGORIES = [
  '餐饮',
  '交通',
  '购物',
  '居住',
  '医疗',
  '娱乐',
  '学习',
  '人情',
  '其他'
] as const

export const FINANCE_INCOME_CATEGORIES = [
  '工资',
  '奖金',
  '理财',
  '兼职',
  '红包',
  '其他'
] as const

export interface FinanceRecord {
  id: number
  type: FinanceType
  category: string
  /** Integer cents. Never a floating-point yuan amount. */
  amount: number
  place: string
  recordDate: string
  note: string
  photoPaths: string[]
  createdAt: string
}

export interface FinanceSummary {
  income: number
  expense: number
}

export interface FinancePageData {
  month: string
  records: FinanceRecord[]
  summary: FinanceSummary
}

export interface CreateFinanceInput {
  type: FinanceType
  category: string
  /** Integer cents. */
  amount: number
  place?: string
  recordDate: string
  note?: string
  photoPaths?: string[]
}

export interface UpdateFinanceInput extends CreateFinanceInput {
  id: number
}

export interface DeleteFinanceInput {
  id: number
  deleteFiles: boolean
}

export function isFinanceType(value: unknown): value is FinanceType {
  return typeof value === 'string' && (FINANCE_TYPES as readonly string[]).includes(value)
}

export function getFinanceCategories(type: FinanceType): readonly string[] {
  return type === '收入' ? FINANCE_INCOME_CATEGORIES : FINANCE_EXPENSE_CATEGORIES
}

export function isFinanceCategory(type: FinanceType, category: unknown): category is string {
  return typeof category === 'string' && getFinanceCategories(type).includes(category)
}

/** True only for a non-negative safe integer number of cents. */
export function isValidCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

const YUAN_PATTERN = /^\d+(?:\.\d{1,2})?$/

/**
 * Parses a yuan string into integer cents without ever doing floating-point
 * arithmetic on the amount. Returns null for empty, malformed, negative or
 * out-of-range input so callers can show a clear validation message.
 */
export function parseYuanToCents(raw: string): number | null {
  if (typeof raw !== 'string') {
    return null
  }

  const text = raw.trim()
  if (!YUAN_PATTERN.test(text)) {
    return null
  }

  const [wholeText, fractionText = ''] = text.split('.')
  const whole = Number(wholeText)
  const fraction = Number(fractionText.padEnd(2, '0'))
  if (!Number.isSafeInteger(whole) || !Number.isFinite(fraction)) {
    return null
  }

  const cents = whole * 100 + fraction
  return isValidCents(cents) ? cents : null
}

/** Formats integer cents as yuan with exactly two decimals. */
export function formatYuan(cents: number): string {
  if (!isValidCents(cents)) {
    throw new RangeError('金额（分）必须是非负安全整数')
  }
  const whole = Math.floor(cents / 100)
  const fraction = cents % 100
  return `${whole}.${String(fraction).padStart(2, '0')}`
}
