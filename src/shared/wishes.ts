import { formatYuan } from './finance'
import {
  effectivePlannerScopes,
  habitIncludesScope,
  targetCountFor,
  type HabitRestAllowance
} from './habits'
import { parseYearKey } from './date'
import { getPeriodBounds, isFullAttendance } from './period'
import { PLANNER_SCOPES, type PlannerScope } from './presets'

export const WISH_TRIGGER_TYPES = ['habit', 'module', 'finance', 'manual'] as const
export type WishTriggerType = (typeof WISH_TRIGGER_TYPES)[number]

export const WISH_FINANCE_TYPES = ['income', 'expense'] as const
export type WishFinanceType = (typeof WISH_FINANCE_TYPES)[number]

export const WISH_FINANCE_PERIODS = ['month', 'year'] as const
export type WishFinancePeriod = (typeof WISH_FINANCE_PERIODS)[number]

export const WISH_TRIGGER_LABELS: Readonly<Record<WishTriggerType, string>> = {
  habit: '习惯是否全勤',
  module: '记录模块完成数量',
  finance: '财务目标',
  manual: '手动标记达成'
}

const PERIOD_LABELS: Readonly<Record<PlannerScope, string>> = {
  daily: '每日',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
}

const FINANCE_PERIOD_LABELS: Readonly<Record<WishFinancePeriod, string>> = {
  month: '月',
  year: '年'
}

export interface HabitWishCondition {
  type: 'habit'
  habitIds: number[]
  period: PlannerScope
  requireAll: boolean
}

export interface ModuleWishCondition {
  type: 'module'
  moduleKey: string
  year: number
  count: number
}

export interface FinanceWishCondition {
  type: 'finance'
  financeType: WishFinanceType
  period: WishFinancePeriod
  maxAmount: number
}

export interface ManualWishCondition {
  type: 'manual'
}

export type WishCondition =
  | HabitWishCondition
  | ModuleWishCondition
  | FinanceWishCondition
  | ManualWishCondition

export interface WishRecord {
  id: number
  content: string
  triggerType: WishTriggerType
  triggerRef: string
  condition: WishCondition
  achieved: boolean
  achievedAt: string | null
  createdAt: string
}

export interface WishPageData {
  wishes: WishRecord[]
}

export interface WishEvaluationResult extends WishPageData {
  newlyAchieved: WishRecord[]
}

export interface CreateWishInput {
  content: string
  condition: WishCondition
}

export interface UpdateWishInput extends CreateWishInput {
  id: number
}

export interface DeleteWishInput {
  id: number
}

export interface SetManualWishInput {
  id: number
  achieved: boolean
}

export interface WishHabitSnapshot {
  id: number
  name: string
  scope: PlannerScope[]
  restAllowance: HabitRestAllowance
  doneDates: readonly string[]
  /** Current-period direct check-in counts supplied by WishService. */
  periodCounts?: Partial<Record<'weekly' | 'monthly' | 'yearly', number>>
}

export interface WishModuleSnapshot {
  moduleKey: string
  recordDates: readonly string[]
}

export interface WishFinanceTotals {
  income: number
  expense: number
}

export interface WishFinanceContext {
  month: {
    current: WishFinanceTotals
    previous: WishFinanceTotals
  }
  year: {
    current: WishFinanceTotals
    previous: WishFinanceTotals
  }
}

export interface WishEvaluationContext {
  today: string
  habits: readonly WishHabitSnapshot[]
  modules: readonly WishModuleSnapshot[]
  finance: WishFinanceContext
}

export interface WishConditionLabelOptions {
  habitNames?: Readonly<Record<number, string>>
  moduleNames?: Readonly<Record<string, string>>
}

export interface AchievementState {
  achieved: boolean
  achievedAt: string | null
  newlyAchieved: boolean
}

export function isWishTriggerType(value: unknown): value is WishTriggerType {
  return typeof value === 'string' && (WISH_TRIGGER_TYPES as readonly string[]).includes(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeHabitIds(input: unknown): number[] {
  const rawValues = Array.isArray(input) ? input : [input]
  const ids = new Set<number>()

  for (const value of rawValues) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      throw new Error('心愿习惯无效')
    }
    ids.add(value)
  }

  if (ids.size === 0) {
    throw new Error('请至少选择一个习惯')
  }

  return [...ids].sort((left, right) => left - right)
}

function integerValue(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : null
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    return Number.isSafeInteger(parsed) ? parsed : null
  }
  return null
}

function booleanValue(value: unknown): boolean | null {
  if (value === true || value === 1) {
    return true
  }
  if (value === false || value === 0) {
    return false
  }
  return null
}

/**
 * Validates and canonicalizes a condition. It accepts both the renderer's
 * camelCase input shape and the stored JSON field names, but never parses a
 * natural-language sentence.
 */
export function normalizeWishCondition(value: unknown): WishCondition {
  if (!isRecord(value)) {
    throw new Error('心愿条件格式无效')
  }

  const type = value.type

  if (type === 'habit') {
    const rawHabitIds = Array.isArray(value.habitIds)
      ? value.habitIds
      : Array.isArray(value.habit_ids)
        ? value.habit_ids
        : value.habit_id === undefined
          ? undefined
          : [value.habit_id]

    if (rawHabitIds === undefined) {
      throw new Error('请至少选择一个习惯')
    }

    if (typeof value.period !== 'string' || !(PLANNER_SCOPES as readonly string[]).includes(value.period)) {
      throw new Error('心愿周期无效')
    }

    const requireAllRaw = value.requireAll ?? value.require_all ?? true
    const requireAll = booleanValue(requireAllRaw)
    if (requireAll === null) {
      throw new Error('心愿条件格式无效')
    }

    return {
      type: 'habit',
      habitIds: normalizeHabitIds(rawHabitIds),
      period: value.period as PlannerScope,
      requireAll
    }
  }

  if (type === 'module') {
    const moduleKey = value.moduleKey ?? value.module
    if (typeof moduleKey !== 'string' || moduleKey.trim() === '') {
      throw new Error('愿望模块无效')
    }

    const year = parseYearKey(String(value.year ?? ''))
    if (year === null) {
      throw new Error('心愿年份无效')
    }

    const count = integerValue(value.count)
    if (count === null || count < 1) {
      throw new Error('心愿数量无效')
    }

    return {
      type: 'module',
      moduleKey: moduleKey.trim(),
      year,
      count
    }
  }

  if (type === 'finance') {
    const financeType = value.financeType ?? value.finance_type
    if (financeType !== 'income' && financeType !== 'expense') {
      throw new Error('财务目标类型无效')
    }

    const period = value.period
    if (period !== 'month' && period !== 'year') {
      throw new Error('财务目标周期无效')
    }

    const maxAmount = integerValue(value.maxAmount ?? value.max_amount)
    if (maxAmount === null || maxAmount < 0) {
      throw new Error('财务目标金额无效')
    }

    return {
      type: 'finance',
      financeType,
      period,
      maxAmount
    }
  }

  if (type === 'manual') {
    return { type: 'manual' }
  }

  throw new Error('心愿条件类型无效')
}

export function serializeWishCondition(condition: WishCondition): string {
  if (condition.type === 'habit') {
    if (condition.habitIds.length === 1) {
      return JSON.stringify({
        habit_id: condition.habitIds[0],
        period: condition.period,
        require_all: condition.requireAll ? 1 : 0
      })
    }
    return JSON.stringify({
      habit_ids: condition.habitIds,
      period: condition.period,
      require_all: condition.requireAll ? 1 : 0
    })
  }

  if (condition.type === 'module') {
    return JSON.stringify({
      module: condition.moduleKey,
      year: condition.year,
      count: condition.count
    })
  }

  if (condition.type === 'finance') {
    return JSON.stringify({
      finance_type: condition.financeType,
      period: condition.period,
      max_amount: condition.maxAmount
    })
  }

  return '{}'
}

export function parseStoredWishCondition(
  triggerType: WishTriggerType,
  raw: string
): WishCondition {
  if (triggerType === 'manual') {
    return { type: 'manual' }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('心愿条件数据损坏')
  }

  if (!isRecord(parsed)) {
    throw new Error('心愿条件数据损坏')
  }

  return normalizeWishCondition({ ...parsed, type: triggerType })
}

export function buildWishTriggerRef(condition: WishCondition): string {
  if (condition.type === 'habit') {
    return `habit:${condition.habitIds.join(',')};period:${condition.period};require_all:${condition.requireAll ? 1 : 0}`
  }
  if (condition.type === 'module') {
    return `module:${condition.moduleKey};year:${condition.year};count:${condition.count}`
  }
  if (condition.type === 'finance') {
    return `finance:${condition.financeType};period:${condition.period};max_amount:${condition.maxAmount}`
  }
  return 'manual'
}

export function wishConditionChanged(previous: WishCondition, next: WishCondition): boolean {
  return serializeWishCondition(previous) !== serializeWishCondition(next)
}

export function getAvailableWishPeriods(
  habitScopes: readonly (readonly PlannerScope[])[]
): PlannerScope[] {
  if (habitScopes.length === 0) {
    return []
  }

  const effectiveSets = habitScopes.map((scopes) => new Set(effectivePlannerScopes(scopes)))
  return PLANNER_SCOPES.filter((scope) => effectiveSets.every((set) => set.has(scope)))
}

export function describeWishCondition(
  condition: WishCondition,
  options: WishConditionLabelOptions = {}
): string {
  if (condition.type === 'habit') {
    const names = condition.habitIds
      .map((id) => options.habitNames?.[id] ?? `习惯 #${id}`)
      .join('、')

    if (condition.period === 'daily') {
      return `习惯全勤：${names}（每日，按日计划小红花口径）`
    }

    return `习惯全勤：${names}（${PERIOD_LABELS[condition.period]}，${
      condition.requireAll ? '全部' : '任一'
    }达成）`
  }

  if (condition.type === 'module') {
    const name = options.moduleNames?.[condition.moduleKey] ?? condition.moduleKey
    return `记录达成：${name} · ${condition.year} 年完成 ${condition.count} 条`
  }

  if (condition.type === 'finance') {
    const periodLabel = FINANCE_PERIOD_LABELS[condition.period]
    if (condition.financeType === 'income') {
      return `财务目标：当前自然${periodLabel}收入 ≥ ${formatYuan(condition.maxAmount)}`
    }
    return `财务目标：最近一个完整自然${periodLabel}支出 ≤ ${formatYuan(condition.maxAmount)}`
  }

  return '手动标记达成'
}

function isDailyFlowerSatisfied(
  habits: readonly WishHabitSnapshot[],
  today: string
): boolean {
  const dailyHabits = habits.filter((habit) => habitIncludesScope(habit.scope, 'daily'))
  if (dailyHabits.length === 0) {
    return false
  }
  return dailyHabits.every((habit) => habit.doneDates.includes(today))
}

function isHabitConditionSatisfied(
  condition: HabitWishCondition,
  context: WishEvaluationContext
): boolean {
  if (condition.period === 'daily') {
    const linkedHabits = condition.habitIds.map((habitId) =>
      context.habits.find((candidate) => candidate.id === habitId)
    )
    if (linkedHabits.some((habit) => !habit || !habitIncludesScope(habit.scope, 'daily'))) {
      return false
    }
    return isDailyFlowerSatisfied(context.habits, context.today)
  }

  const period = condition.period as 'weekly' | 'monthly' | 'yearly'
  const periodValue =
    period === 'weekly'
      ? context.today
      : period === 'monthly'
        ? context.today.slice(0, 7)
        : context.today.slice(0, 4)
  const bounds = getPeriodBounds(period, periodValue)
  const results = condition.habitIds.map((habitId) => {
    const habit = context.habits.find((candidate) => candidate.id === habitId)
    if (!habit || !habitIncludesScope(habit.scope, period)) {
      return false
    }

    if (habit.periodCounts) {
      return (
        (habit.periodCounts[period] ?? 0) >=
        targetCountFor(habit.restAllowance[period])
      )
    }

    const doneDays = habit.doneDates.filter(
      (date) => date >= bounds.startDate && date <= bounds.endDate
    ).length

    return isFullAttendance(doneDays, bounds.totalDays, habit.restAllowance[period])
  })

  return condition.requireAll ? results.every(Boolean) : results.some(Boolean)
}

function isModuleConditionSatisfied(
  condition: ModuleWishCondition,
  context: WishEvaluationContext
): boolean {
  const snapshot = context.modules.find(
    (candidate) => candidate.moduleKey === condition.moduleKey
  )
  if (!snapshot) {
    return false
  }

  const prefix = `${condition.year}-`
  const count = snapshot.recordDates.filter((date) => date.startsWith(prefix)).length
  return count >= condition.count
}

function isFinanceConditionSatisfied(
  condition: FinanceWishCondition,
  context: WishEvaluationContext
): boolean {
  const totals = context.finance[condition.period]
  if (condition.financeType === 'income') {
    return totals.current.income >= condition.maxAmount
  }
  return totals.previous.expense <= condition.maxAmount
}

export function isWishSatisfied(
  condition: WishCondition,
  context: WishEvaluationContext
): boolean {
  if (condition.type === 'habit') {
    return isHabitConditionSatisfied(condition, context)
  }
  if (condition.type === 'module') {
    return isModuleConditionSatisfied(condition, context)
  }
  if (condition.type === 'finance') {
    return isFinanceConditionSatisfied(condition, context)
  }
  return false
}

export function applyMonotonicAchievement(
  previousAchieved: boolean,
  previousAchievedAt: string | null,
  satisfied: boolean,
  nowIso: string
): AchievementState {
  if (previousAchieved) {
    return { achieved: true, achievedAt: previousAchievedAt, newlyAchieved: false }
  }
  if (satisfied) {
    return { achieved: true, achievedAt: nowIso, newlyAchieved: true }
  }
  return { achieved: false, achievedAt: null, newlyAchieved: false }
}
