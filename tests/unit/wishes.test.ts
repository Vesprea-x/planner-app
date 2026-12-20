import { describe, expect, it } from 'vitest'
import type { PlannerScope } from '../../src/shared/presets'
import {
  applyMonotonicAchievement,
  buildWishTriggerRef,
  getAvailableWishPeriods,
  isWishSatisfied,
  normalizeWishCondition,
  parseStoredWishCondition,
  serializeWishCondition,
  wishConditionChanged,
  type WishEvaluationContext,
  type WishHabitSnapshot,
  type WishRecord
} from '../../src/shared/wishes'

const REST_ZERO = { daily: 0, weekly: 0, monthly: 0, yearly: 0 }

function habit(
  id: number,
  scope: PlannerScope[],
  doneDates: string[],
  restAllowance = REST_ZERO
): WishHabitSnapshot {
  return { id, name: `习惯${id}`, scope, restAllowance, doneDates }
}

function context(
  habits: WishHabitSnapshot[],
  options: {
    today?: string
    modules?: { moduleKey: string; recordDates: string[] }[]
    finance?: Partial<WishEvaluationContext['finance']>
  } = {}
): WishEvaluationContext {
  const empty = { income: 0, expense: 0 }
  return {
    today: options.today ?? '2026-12-19',
    habits,
    modules: options.modules ?? [],
    finance: {
      month: {
        current: { ...empty },
        previous: { ...empty },
        ...options.finance?.month
      },
      year: {
        current: { ...empty },
        previous: { ...empty },
        ...options.finance?.year
      }
    }
  }
}

describe('M5 wishes', () => {
  it('UT-WISH-01 normalizes structured conditions, serializes stored JSON and rejects natural language', () => {
    expect(
      normalizeWishCondition({
        type: 'habit',
        habit_ids: [3, 1, 3],
        period: 'monthly',
        require_all: 1
      })
    ).toEqual({ type: 'habit', habitIds: [1, 3], period: 'monthly', requireAll: true })

    expect(
      normalizeWishCondition({
        type: 'habit',
        habit_id: 3,
        period: 'yearly',
        requireAll: false
      })
    ).toEqual({ type: 'habit', habitIds: [3], period: 'yearly', requireAll: false })

    expect(
      normalizeWishCondition({
        type: 'module',
        module: 'books',
        year: '2026',
        count: '12'
      })
    ).toEqual({ type: 'module', moduleKey: 'books', year: 2026, count: 12 })

    expect(
      normalizeWishCondition({
        type: 'finance',
        finance_type: 'expense',
        period: 'month',
        max_amount: '300000'
      })
    ).toEqual({ type: 'finance', financeType: 'expense', period: 'month', maxAmount: 300000 })

    expect(normalizeWishCondition({ type: 'manual' })).toEqual({ type: 'manual' })

    const single = normalizeWishCondition({
      type: 'habit',
      habit_id: 3,
      period: 'monthly',
      require_all: 1
    })
    const multi = normalizeWishCondition({
      type: 'habit',
      habit_ids: [3, 1],
      period: 'weekly',
      require_all: 0
    })
    expect(serializeWishCondition(single)).toBe(
      '{"habit_id":3,"period":"monthly","require_all":1}'
    )
    expect(serializeWishCondition(multi)).toBe(
      '{"habit_ids":[1,3],"period":"weekly","require_all":0}'
    )
    expect(
      serializeWishCondition({ type: 'module', moduleKey: 'books', year: 2026, count: 12 })
    ).toBe('{"module":"books","year":2026,"count":12}')
    expect(
      serializeWishCondition({
        type: 'finance',
        financeType: 'expense',
        period: 'month',
        maxAmount: 300000
      })
    ).toBe('{"finance_type":"expense","period":"month","max_amount":300000}')

    expect(
      parseStoredWishCondition('habit', '{"habit_id":3,"period":"monthly","require_all":1}')
    ).toEqual({ type: 'habit', habitIds: [3], period: 'monthly', requireAll: true })
    expect(() => parseStoredWishCondition('habit', '{broken')).toThrow('心愿条件数据损坏')
    expect(() => normalizeWishCondition('读完 12 本书')).toThrow('心愿条件格式无效')
    expect(() => normalizeWishCondition({ type: 'habit', period: 'monthly' })).toThrow(
      '请至少选择一个习惯'
    )
    expect(() =>
      normalizeWishCondition({ type: 'habit', habit_id: 1, period: 'sometimes' })
    ).toThrow('心愿周期无效')
    expect(() =>
      normalizeWishCondition({ type: 'module', module: 'books', year: 2026, count: 0 })
    ).toThrow('心愿数量无效')
  })

  it('UT-WISH-02 intersects effective scopes for the selected habits', () => {
    expect(getAvailableWishPeriods([])).toEqual([])
    expect(getAvailableWishPeriods([['daily'], ['weekly', 'monthly']])).toEqual([
      'weekly',
      'monthly',
      'yearly'
    ])
    expect(getAvailableWishPeriods([['monthly'], ['yearly']])).toEqual(['yearly'])
    expect(getAvailableWishPeriods([['weekly'], ['monthly', 'yearly']])).toEqual([
      'monthly',
      'yearly'
    ])
  })

  it('UT-WISH-02 evaluates habit full attendance using the selected period and allowance', () => {
    const weeklyDone = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']
    const habitA = habit(1, ['weekly'], weeklyDone, { daily: 0, weekly: 1, monthly: 0, yearly: 0 })
    const habitB = habit(2, ['weekly'], weeklyDone.slice(0, 5), { daily: 0, weekly: 1, monthly: 0, yearly: 0 })
    const habitMonthly = habit(
      3,
      ['monthly'],
      Array.from({ length: 28 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`),
      { daily: 0, weekly: 0, monthly: 3, yearly: 0 }
    )

    expect(
      isWishSatisfied(
        { type: 'habit', habitIds: [1], period: 'weekly', requireAll: true },
        context([habitA])
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'habit', habitIds: [1], period: 'weekly', requireAll: true },
        context([habitA, habitB])
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'habit', habitIds: [1, 2], period: 'weekly', requireAll: true },
        context([habitA, habitB])
      )
    ).toBe(false)
    expect(
      isWishSatisfied(
        { type: 'habit', habitIds: [1, 2], period: 'weekly', requireAll: false },
        context([habitA, habitB])
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'habit', habitIds: [3], period: 'monthly', requireAll: true },
        context([habitA, habitB, habitMonthly])
      )
    ).toBe(true)
  })

  it('UT-WISH-02 applies the D16 daily flower rule to daily wishes', () => {
    const today = '2026-12-19'
    const daily = { daily: 1, weekly: 0, monthly: 0, yearly: 0 }
    const linked = habit(1, ['daily'], [today], daily)
    const otherDaily = habit(2, ['daily'], [], daily)
    const condition = { type: 'habit' as const, habitIds: [1], period: 'daily' as const, requireAll: true }

    expect(isWishSatisfied(condition, context([linked, otherDaily]))).toBe(false)
    expect(
      isWishSatisfied(condition, context([linked, habit(2, ['daily'], [today], daily)]))
    ).toBe(true)
    expect(
      isWishSatisfied(condition, context([habit(1, ['weekly'], [today])]))
    ).toBe(false)
  })

  it('UT-WISH-03 counts module records by completion year, never by other dates', () => {
    const ctx = context([], {
      modules: [
        {
          moduleKey: 'books',
          recordDates: ['2025-12-31', '2026-01-01', '2026-12-31', '2027-01-01']
        }
      ]
    })

    expect(
      isWishSatisfied({ type: 'module', moduleKey: 'books', year: 2026, count: 2 }, ctx)
    ).toBe(true)
    expect(
      isWishSatisfied({ type: 'module', moduleKey: 'books', year: 2026, count: 3 }, ctx)
    ).toBe(false)
    expect(
      isWishSatisfied({ type: 'module', moduleKey: 'movies', year: 2026, count: 1 }, ctx)
    ).toBe(false)
  })

  it('UT-WISH-04 applies finance goals to integer cents, current income and previous-period expense', () => {
    const ctx = context([], {
      finance: {
        month: {
          current: { income: 500000, expense: 1000 },
          previous: { income: 0, expense: 300000 }
        },
        year: {
          current: { income: 6000000, expense: 5000 },
          previous: { income: 100, expense: 1200000 }
        }
      }
    })

    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'income', period: 'month', maxAmount: 500000 },
        ctx
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'income', period: 'month', maxAmount: 500001 },
        ctx
      )
    ).toBe(false)
    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'income', period: 'year', maxAmount: 6000000 },
        ctx
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'expense', period: 'month', maxAmount: 300000 },
        ctx
      )
    ).toBe(true)
    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'expense', period: 'month', maxAmount: 299999 },
        ctx
      )
    ).toBe(false)
    expect(
      isWishSatisfied(
        { type: 'finance', financeType: 'expense', period: 'year', maxAmount: 1200000 },
        ctx
      )
    ).toBe(true)
  })

  it('UT-WISH-05 ignores trigger_ref when evaluating and builds it only for audit', () => {
    const condition = normalizeWishCondition({
      type: 'habit',
      habit_ids: [1],
      period: 'weekly',
      require_all: 1,
      trigger_ref: 'habit:1;period:daily'
    })
    const habitA = habit(
      1,
      ['weekly'],
      ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'],
      { daily: 0, weekly: 1, monthly: 0, yearly: 0 }
    )
    const noAudit = { ...context([habitA]) } as WishEvaluationContext & {
      triggerRef: string
    }
    noAudit.triggerRef = 'habit:1;period:daily'

    expect(isWishSatisfied(condition, noAudit)).toBe(true)
    expect(buildWishTriggerRef(condition)).toBe(
      'habit:1;period:weekly;require_all:1'
    )
    expect(
      buildWishTriggerRef({ type: 'finance', financeType: 'expense', period: 'month', maxAmount: 1 })
    ).toBe('finance:expense;period:month;max_amount:1')
    expect(
      buildWishTriggerRef({ type: 'module', moduleKey: 'books', year: 2026, count: 12 })
    ).toBe('module:books;year:2026;count:12')
  })

  it('UT-WISH-06 records achievement monotonically and emits newlyAchieved only on the first rise', () => {
    expect(applyMonotonicAchievement(false, null, false, '2026-12-19T10:00:00.000Z')).toEqual({
      achieved: false,
      achievedAt: null,
      newlyAchieved: false
    })
    expect(applyMonotonicAchievement(false, null, true, '2026-12-19T10:00:00.000Z')).toEqual({
      achieved: true,
      achievedAt: '2026-12-19T10:00:00.000Z',
      newlyAchieved: true
    })
    expect(
      applyMonotonicAchievement(true, '2026-12-19T10:00:00.000Z', true, '2026-12-20T10:00:00.000Z')
    ).toEqual({
      achieved: true,
      achievedAt: '2026-12-19T10:00:00.000Z',
      newlyAchieved: false
    })
    expect(
      applyMonotonicAchievement(true, '2026-12-19T10:00:00.000Z', false, '2026-12-20T10:00:00.000Z')
    ).toEqual({
      achieved: true,
      achievedAt: '2026-12-19T10:00:00.000Z',
      newlyAchieved: false
    })
  })

  it('UT-WISH-07 detects condition edits so achievement resets before re-evaluation', () => {
    const weeklyOne = normalizeWishCondition({
      type: 'habit',
      habit_id: 1,
      period: 'weekly',
      require_all: 1
    })
    const weeklyOneChanged = normalizeWishCondition({
      type: 'habit',
      habit_id: 1,
      period: 'monthly',
      require_all: 1
    })
    const weeklyOneSame = normalizeWishCondition({
      type: 'habit',
      habit_ids: [1],
      period: 'weekly',
      require_all: true
    })
    const manual = normalizeWishCondition({ type: 'manual' })

    expect(wishConditionChanged(weeklyOne, weeklyOneSame)).toBe(false)
    expect(wishConditionChanged(weeklyOne, weeklyOneChanged)).toBe(true)
    expect(wishConditionChanged(weeklyOne, manual)).toBe(true)
    expect(
      applyMonotonicAchievement(false, null, true, '2026-12-19T10:00:00.000Z')
    ).toEqual({
      achieved: true,
      achievedAt: '2026-12-19T10:00:00.000Z',
      newlyAchieved: true
    })
    const record: Pick<WishRecord, 'triggerRef'> = { triggerRef: 'manual' }
    expect(record.triggerRef).toBe('manual')
  })
})
