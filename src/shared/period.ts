import {
  addDays,
  daysInMonth,
  getWeekStart,
  isLeapYear,
  isValidDateKey,
  parseMonthKey,
  parseYearKey
} from './date'
import type { PlannerScope } from './presets'
import type { RewardRecord } from './habits'
import type { PlanItem } from './plans'

export type PeriodViewScope = 'weekly' | 'monthly' | 'yearly'

export interface PeriodBounds {
  period: PlannerScope
  key: string
  startDate: string
  endDate: string
  totalDays: number
}

export interface HabitAggregate {
  habitId: number
  name: string
  scope: PlannerScope[]
  doneDays: number
  totalDays: number
  allowance: number
  fullAttendance: boolean
}

/** Progress of a habit's direct check-ins for one week/month/year. */
export interface HabitPeriodProgress {
  habitId: number
  name: string
  scope: PlannerScope[]
  period: PlannerScope
  count: number
  target: number
  isFull: boolean
}

export interface RewardDisplay {
  rewardId: number
  period: PlannerScope
  text: string
  habitIds: number[]
  message: string
}

export interface WeekPlanDay {
  date: string
  planText: string
}

export interface WeekPageData {
  period: 'weekly'
  key: string
  weekStart: string
  weekEnd: string
  totalDays: number
  days: WeekPlanDay[]
  habits: HabitPeriodProgress[]
  tasks: PlanItem[]
  periodFlower: boolean
  rewards: RewardDisplay[]
  note: string
}

export interface MonthPageData {
  period: 'monthly'
  key: string
  monthKey: string
  year: number
  month: number
  totalDays: number
  flowers: Record<string, boolean>
  habits: HabitPeriodProgress[]
  tasks: PlanItem[]
  periodFlower: boolean
  rewards: RewardDisplay[]
  note: string
}

export interface YearMonthSummary {
  month: number
  flower: boolean
}

export interface YearlyGoal {
  id: string
  text: string
}

export interface YearPageData {
  period: 'yearly'
  key: string
  year: number
  totalDays: number
  months: YearMonthSummary[]
  habits: HabitPeriodProgress[]
  tasks: PlanItem[]
  periodFlower: boolean
  rewards: RewardDisplay[]
  goals: YearlyGoal[]
  summary: string
}

export interface SaveWeekPlanInput {
  date: string
  text: string
}

export interface SaveWeekNoteInput {
  weekStart: string
  text: string
}

export interface SaveMonthNoteInput {
  month: string
  text: string
}

export interface SaveYearGoalsInput {
  year: string
  goals: YearlyGoal[]
}

export interface SaveYearSummaryInput {
  year: string
  summary: string
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function requireDateKey(value: string): string {
  if (!isValidDateKey(value)) {
    throw new RangeError(`无效的日期：${value}`)
  }
  return value
}

export function getPeriodBounds(period: PlannerScope, value: string): PeriodBounds {
  if (period === 'daily') {
    const date = requireDateKey(value)
    return {
      period,
      key: date,
      startDate: date,
      endDate: date,
      totalDays: 1
    }
  }

  if (period === 'weekly') {
    const date = requireDateKey(value)
    const weekStart = getWeekStart(date)
    return {
      period,
      key: weekStart,
      startDate: weekStart,
      endDate: addDays(weekStart, 6),
      totalDays: 7
    }
  }

  if (period === 'monthly') {
    const parts = parseMonthKey(value)
    if (!parts) {
      throw new RangeError(`无效的月份：${value}`)
    }
    const monthDays = daysInMonth(parts.year, parts.month)
    return {
      period,
      key: value,
      startDate: `${value}-01`,
      endDate: `${value}-${pad(monthDays)}`,
      totalDays: monthDays
    }
  }

  const year = parseYearKey(value)
  if (!year) {
    throw new RangeError(`无效的年份：${value}`)
  }
  return {
    period: 'yearly',
    key: value,
    startDate: `${value}-01-01`,
    endDate: `${value}-12-31`,
    totalDays: isLeapYear(year) ? 366 : 365
  }
}

export function isFullAttendance(
  doneDays: number,
  totalDays: number,
  allowance: number
): boolean {
  if (!Number.isInteger(doneDays) || !Number.isInteger(totalDays) || !Number.isInteger(allowance)) {
    return false
  }
  if (totalDays <= 0 || allowance < 0) {
    return false
  }
  return doneDays >= totalDays - allowance
}

export function isYearMonthFlower(monthlyResults: readonly boolean[]): boolean {
  return monthlyResults.length > 0 && monthlyResults.every(Boolean)
}

/** A period flower needs at least one item and every habit/task complete. */
export function isPeriodFlowerComplete(
  habits: readonly { isFull: boolean }[],
  tasks: readonly { completed: boolean }[]
): boolean {
  if (habits.length === 0 && tasks.length === 0) {
    return false
  }
  return habits.every((habit) => habit.isFull) && tasks.every((task) => task.completed)
}

export function aggregatePeriodLabel(period: PlannerScope): string {
  if (period === 'weekly') {
    return '这一周'
  }
  if (period === 'monthly') {
    return '这一月'
  }
  if (period === 'yearly') {
    return '这一年'
  }
  return '这一天'
}

export function aggregateText(period: PlannerScope, habitName: string, doneDays: number): string {
  return `${aggregatePeriodLabel(period)} 共${habitName} ${doneDays} 天`
}

export function weeklyTodoText(habitName: string, doneDays: number): string {
  return `本周${habitName} ${doneDays} 天`
}

export function rewardPeriodWord(period: PlannerScope): string {
  if (period === 'weekly') {
    return '本周'
  }
  if (period === 'monthly') {
    return '本月'
  }
  if (period === 'yearly') {
    return '今年'
  }
  return '今天'
}

export function rewardMessage(
  period: PlannerScope,
  habitNames: readonly string[],
  rewardText: string
): string {
  return `${rewardPeriodWord(period)}完成${habitNames.join('、')}，${rewardText}吧！`
}

interface LinkedAggregate {
  habitId: number
  name: string
  fullAttendance: boolean
}

export type RewardCompletionSource = HabitAggregate | HabitPeriodProgress

function isCompletionFull(aggregate: RewardCompletionSource): boolean {
  return 'isFull' in aggregate ? aggregate.isFull : aggregate.fullAttendance
}

function collectLinkedAggregates(
  reward: RewardRecord,
  aggregateById: ReadonlyMap<number, RewardCompletionSource>
): LinkedAggregate[] {
  return reward.habitIds
    .map((habitId) => aggregateById.get(habitId))
    .filter((aggregate): aggregate is RewardCompletionSource => aggregate !== undefined)
    .map((aggregate) => ({
      habitId: aggregate.habitId,
      name: aggregate.name,
      fullAttendance: isCompletionFull(aggregate)
    }))
    .sort((left, right) => left.habitId - right.habitId)
}

export function evaluateRewardDisplays(
  rewards: readonly RewardRecord[],
  aggregates: readonly RewardCompletionSource[],
  period: PlannerScope
): RewardDisplay[] {
  const aggregateById = new Map(aggregates.map((aggregate) => [aggregate.habitId, aggregate]))
  const selectedRewards = rewards
    .filter((reward) => reward.period === period)
    .slice()
    .sort((left, right) => left.id - right.id)

  const seen = new Set<number>()
  const displays: RewardDisplay[] = []

  for (const reward of selectedRewards) {
    if (seen.has(reward.id) || reward.habitIds.length === 0) {
      continue
    }
    seen.add(reward.id)

    const linked = collectLinkedAggregates(reward, aggregateById)
    const qualifying = reward.requireAll
      ? linked.length === reward.habitIds.length && linked.every((entry) => entry.fullAttendance)
        ? linked
        : []
      : linked.filter((entry) => entry.fullAttendance)

    if (qualifying.length === 0) {
      continue
    }

    displays.push({
      rewardId: reward.id,
      period,
      text: reward.text,
      habitIds: qualifying.map((entry) => entry.habitId),
      message: rewardMessage(
        period,
        qualifying.map((entry) => entry.name),
        reward.text
      )
    })
  }

  return displays
}
