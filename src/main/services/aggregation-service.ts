import type Database from 'better-sqlite3'
import {
  addDays,
  daysInMonth,
  getWeekStart,
  isValidDateKey,
  isValidMonthKey,
  isValidYearKey,
  parseMonthKey,
  parseYearKey
} from '../../shared/date'
import { isDailyFlowerComplete } from '../../shared/daily'
import {
  habitIncludesScope,
  isPlannerScope,
  parseStoredScopes,
  type RewardRecord
} from '../../shared/habits'
import {
  evaluateRewardDisplays,
  getPeriodBounds,
  isFullAttendance,
  isYearMonthFlower,
  type HabitAggregate,
  type MonthPageData,
  type PeriodViewScope,
  type RewardDisplay,
  type SaveMonthNoteInput,
  type SaveWeekNoteInput,
  type SaveWeekPlanInput,
  type SaveYearGoalsInput,
  type SaveYearSummaryInput,
  type WeekPageData,
  type WeekPlanDay,
  type YearMonthSummary,
  type YearPageData,
  type YearlyGoal
} from '../../shared/period'
import {
  isMatrixCellDone,
  type MatrixPageData,
  type MatrixRow
} from '../../shared/matrix'

interface HabitRow {
  id: number
  name: string
  scope: string
  rest_allowance_daily: number
  rest_allowance_weekly: number
  rest_allowance_monthly: number
  rest_allowance_yearly: number
}

interface RewardRow {
  id: number
  reward_text: string
  period: string
  require_all: number
  created_at: string
}

interface LinkRow {
  reward_id: number
  habit_id: number
}

interface CountRow {
  habit_id: number
  done: number
}

interface MonthCountRow {
  habit_id: number
  month: number
  done: number
}

interface LogDateRow {
  habit_id: number
  date: string
}

interface MatrixLogRow {
  habit_id: number
  date: string
  completed: number
  is_rest_day: number
}

interface WeekPlanRow {
  day_date: string
  plan_text: string
}

interface PeriodNoteRow {
  content: string
}

interface YearlyRow {
  goals_json: string
  summary: string
}

const HABIT_SELECT = `
  SELECT id, name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly
  FROM habits
  ORDER BY id
`

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') {
    throw new Error(message)
  }
  return value
}

function requireWeekStart(value: unknown): string {
  if (typeof value !== 'string' || !isValidDateKey(value)) {
    throw new Error('周起始日期无效')
  }
  return getWeekStart(value)
}

function requireMonthKey(value: unknown): string {
  if (typeof value !== 'string' || !isValidMonthKey(value)) {
    throw new Error('月份参数无效')
  }
  return value
}

function requireYearKey(value: unknown): string {
  if (typeof value !== 'string' || !isValidYearKey(value)) {
    throw new Error('年份参数无效')
  }
  return value
}

function allowanceForPeriod(row: HabitRow, period: PeriodViewScope): number {
  if (period === 'weekly') {
    return row.rest_allowance_weekly
  }
  if (period === 'monthly') {
    return row.rest_allowance_monthly
  }
  return row.rest_allowance_yearly
}

function parseGoals(raw: string): YearlyGoal[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    const goals: YearlyGoal[] = []
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) {
        continue
      }
      const source = item as Record<string, unknown>
      if (typeof source.id !== 'string' || typeof source.text !== 'string') {
        continue
      }
      goals.push({ id: source.id, text: source.text })
    }
    return goals
  } catch {
    return []
  }
}

export class AggregationService {
  constructor(private readonly db: Database.Database) {}

  getWeek(rawDate: string): WeekPageData {
    if (typeof rawDate !== 'string' || !isValidDateKey(rawDate)) {
      throw new Error('日期参数无效')
    }

    const bounds = getPeriodBounds('weekly', rawDate)
    const habits = this.loadAggregates('weekly', bounds.startDate, bounds.endDate, bounds.totalDays)
    const rewards = evaluateRewardDisplays(this.loadRewardRecords(), habits, 'weekly')

    return {
      period: 'weekly',
      key: bounds.key,
      weekStart: bounds.key,
      weekEnd: bounds.endDate,
      totalDays: bounds.totalDays,
      days: this.loadWeekDays(bounds.key),
      habits,
      rewards,
      note: this.readPeriodNote('week', bounds.key)
    }
  }

  saveWeekPlan(input: SaveWeekPlanInput): WeekPageData {
    const source = requireObject(input, '周计划参数无效')
    if (typeof source.date !== 'string' || !isValidDateKey(source.date)) {
      throw new Error('日期参数无效')
    }
    const text = requireString(source.text, '计划内容参数无效')
    const weekStart = getWeekStart(source.date)

    this.db
      .prepare(
        `INSERT INTO weekly_plan_items (day_date, week_start, plan_text, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(day_date) DO UPDATE SET
           week_start = excluded.week_start,
           plan_text = excluded.plan_text,
           updated_at = excluded.updated_at`
      )
      .run(source.date, weekStart, text, new Date().toISOString())

    return this.getWeek(source.date)
  }

  saveWeekNote(input: SaveWeekNoteInput): WeekPageData {
    const source = requireObject(input, '周备注参数无效')
    const weekStart = requireWeekStart(source.weekStart)
    const text = requireString(source.text, '周备注参数无效')
    this.savePeriodNote('week', weekStart, text)
    return this.getWeek(weekStart)
  }

  getMonth(rawMonth: string): MonthPageData {
    if (typeof rawMonth !== 'string' || !isValidMonthKey(rawMonth)) {
      throw new Error('月份参数无效')
    }

    const bounds = getPeriodBounds('monthly', rawMonth)
    const parts = parseMonthKey(rawMonth)
    if (!parts) {
      throw new Error('月份参数无效')
    }

    const habits = this.loadAggregates('monthly', bounds.startDate, bounds.endDate, bounds.totalDays)
    const rewards = evaluateRewardDisplays(this.loadRewardRecords(), habits, 'monthly')

    return {
      period: 'monthly',
      key: bounds.key,
      monthKey: bounds.key,
      year: parts.year,
      month: parts.month,
      totalDays: bounds.totalDays,
      flowers: this.loadMonthFlowers(bounds.startDate, bounds.endDate),
      habits,
      rewards,
      note: this.readPeriodNote('month', bounds.key)
    }
  }

  saveMonthNote(input: SaveMonthNoteInput): MonthPageData {
    const source = requireObject(input, '月备注参数无效')
    const monthKey = requireMonthKey(source.month)
    const text = requireString(source.text, '月备注参数无效')
    this.savePeriodNote('month', monthKey, text)
    return this.getMonth(monthKey)
  }

  getMatrix(rawMonth: string): MatrixPageData {
    if (typeof rawMonth !== 'string' || !isValidMonthKey(rawMonth)) {
      throw new Error('月份参数无效')
    }

    const bounds = getPeriodBounds('monthly', rawMonth)
    const habitRows = this.db.prepare(HABIT_SELECT).all() as HabitRow[]
    const habits = habitRows
      .filter((row) => habitIncludesScope(parseStoredScopes(row.scope), 'daily'))
      .map((row) => ({ id: row.id, name: row.name }))

    const logRows = this.db
      .prepare(
        `SELECT habit_id, date, completed, is_rest_day
         FROM habit_logs
         WHERE date >= ? AND date <= ?`
      )
      .all(bounds.startDate, bounds.endDate) as MatrixLogRow[]

    const doneByDate = new Map<string, Set<number>>()
    for (const row of logRows) {
      if (!isMatrixCellDone(row.completed === 1, row.is_rest_day === 1)) {
        continue
      }
      const doneSet = doneByDate.get(row.date) ?? new Set<number>()
      doneSet.add(row.habit_id)
      doneByDate.set(row.date, doneSet)
    }

    const days: MatrixRow[] = Array.from({ length: bounds.totalDays }, (_, index) => {
      const date = addDays(bounds.startDate, index)
      const doneSet = doneByDate.get(date)
      return {
        date,
        cells: habits.map((habit) => ({
          habitId: habit.id,
          done: doneSet?.has(habit.id) ?? false
        }))
      }
    })

    return {
      month: bounds.key,
      totalDays: bounds.totalDays,
      days,
      habits
    }
  }

  getYear(rawYear: string): YearPageData {
    if (typeof rawYear !== 'string' || !isValidYearKey(rawYear)) {
      throw new Error('年份参数无效')
    }

    const bounds = getPeriodBounds('yearly', rawYear)
    const year = parseYearKey(rawYear)
    if (!year) {
      throw new Error('年份参数无效')
    }

    const habits = this.loadAggregates('yearly', bounds.startDate, bounds.endDate, bounds.totalDays)
    const rewards = evaluateRewardDisplays(this.loadRewardRecords(), habits, 'yearly')
    const yearlyRow = this.readYearlyRow(rawYear)

    return {
      period: 'yearly',
      key: bounds.key,
      year,
      totalDays: bounds.totalDays,
      months: this.loadYearMonthFlowers(year),
      habits,
      rewards,
      goals: parseGoals(yearlyRow?.goals_json ?? '[]'),
      summary: yearlyRow?.summary ?? ''
    }
  }

  saveYearGoals(input: SaveYearGoalsInput): YearPageData {
    const source = requireObject(input, '年度目标参数无效')
    const year = requireYearKey(source.year)
    if (!Array.isArray(source.goals)) {
      throw new Error('年度目标参数无效')
    }

    const ids = new Set<string>()
    const goals: YearlyGoal[] = source.goals.map((item) => {
      const goalSource = requireObject(item, '年度目标参数无效')
      if (typeof goalSource.id !== 'string' || goalSource.id.length === 0) {
        throw new Error('年度目标参数无效')
      }
      if (typeof goalSource.text !== 'string') {
        throw new Error('年度目标参数无效')
      }
      if (ids.has(goalSource.id)) {
        throw new Error('年度目标编号重复')
      }
      ids.add(goalSource.id)
      return { id: goalSource.id, text: goalSource.text }
    })

    this.db
      .prepare(
        `INSERT INTO yearly_goals (year, goals_json)
         VALUES (?, ?)
         ON CONFLICT(year) DO UPDATE SET goals_json = excluded.goals_json`
      )
      .run(year, JSON.stringify(goals))

    return this.getYear(year)
  }

  saveYearSummary(input: SaveYearSummaryInput): YearPageData {
    const source = requireObject(input, '年度总结参数无效')
    const year = requireYearKey(source.year)
    const summary = requireString(source.summary, '年度总结参数无效')

    this.db
      .prepare(
        `INSERT INTO yearly_goals (year, summary)
         VALUES (?, ?)
         ON CONFLICT(year) DO UPDATE SET summary = excluded.summary`
      )
      .run(year, summary)

    return this.getYear(year)
  }

  private loadAggregates(
    period: PeriodViewScope,
    startDate: string,
    endDate: string,
    totalDays: number
  ): HabitAggregate[] {
    const habitRows = this.db.prepare(HABIT_SELECT).all() as HabitRow[]
    const countRows = this.db
      .prepare(
        `SELECT habit_id, COUNT(*) AS done
         FROM habit_logs
         WHERE date >= ? AND date <= ? AND (completed = 1 OR is_rest_day = 1)
         GROUP BY habit_id`
      )
      .all(startDate, endDate) as CountRow[]
    const doneByHabit = new Map(countRows.map((row) => [row.habit_id, row.done]))

    const aggregates: HabitAggregate[] = []
    for (const row of habitRows) {
      const scope = parseStoredScopes(row.scope)
      if (!habitIncludesScope(scope, period)) {
        continue
      }
      const doneDays = doneByHabit.get(row.id) ?? 0
      const allowance = allowanceForPeriod(row, period)
      aggregates.push({
        habitId: row.id,
        name: row.name,
        scope,
        doneDays,
        totalDays,
        allowance,
        fullAttendance: isFullAttendance(doneDays, totalDays, allowance)
      })
    }

    return aggregates
  }

  private loadWeekDays(weekStart: string): WeekPlanDay[] {
    const weekEnd = addDays(weekStart, 6)
    const planRows = this.db
      .prepare(
        `SELECT day_date, plan_text
         FROM weekly_plan_items
         WHERE day_date >= ? AND day_date <= ?`
      )
      .all(weekStart, weekEnd) as WeekPlanRow[]
    const planByDate = new Map(planRows.map((row) => [row.day_date, row.plan_text]))

    return Array.from({ length: 7 }, (_, offset) => {
      const date = addDays(weekStart, offset)
      return { date, planText: planByDate.get(date) ?? '' }
    })
  }

  private loadMonthFlowers(startDate: string, endDate: string): Record<string, boolean> {
    const habitRows = this.db.prepare(HABIT_SELECT).all() as HabitRow[]
    const dailyHabitIds = habitRows
      .filter((row) => habitIncludesScope(parseStoredScopes(row.scope), 'daily'))
      .map((row) => row.id)

    const logRows = this.db
      .prepare(
        `SELECT habit_id, date
         FROM habit_logs
         WHERE date >= ? AND date <= ? AND (completed = 1 OR is_rest_day = 1)`
      )
      .all(startDate, endDate) as LogDateRow[]

    const doneByDate = new Map<string, Set<number>>()
    for (const row of logRows) {
      const doneSet = doneByDate.get(row.date) ?? new Set<number>()
      doneSet.add(row.habit_id)
      doneByDate.set(row.date, doneSet)
    }

    const flowers: Record<string, boolean> = {}
    let current = startDate
    while (current <= endDate) {
      const doneSet = doneByDate.get(current) ?? new Set<number>()
      flowers[current] = isDailyFlowerComplete(
        dailyHabitIds.map((habitId) => ({
          state: doneSet.has(habitId) ? 'done' : 'todo'
        }))
      )
      current = addDays(current, 1)
    }
    return flowers
  }

  private loadYearMonthFlowers(year: number): YearMonthSummary[] {
    const startDate = `${String(year).padStart(4, '0')}-01-01`
    const endDate = `${String(year).padStart(4, '0')}-12-31`
    const habitRows = this.db.prepare(HABIT_SELECT).all() as HabitRow[]
    const monthlyHabits = habitRows.filter((row) =>
      habitIncludesScope(parseStoredScopes(row.scope), 'monthly')
    )

    const countRows = this.db
      .prepare(
        `SELECT habit_id, CAST(strftime('%m', date) AS INTEGER) AS month, COUNT(*) AS done
         FROM habit_logs
         WHERE date >= ? AND date <= ? AND (completed = 1 OR is_rest_day = 1)
         GROUP BY habit_id, strftime('%m', date)`
      )
      .all(startDate, endDate) as MonthCountRow[]
    const doneByHabitMonth = new Map(
      countRows.map((row) => [`${row.habit_id}:${row.month}`, row.done])
    )

    return Array.from({ length: 12 }, (_, monthIndex) => {
      const month = monthIndex + 1
      const monthDays = daysInMonth(year, month)
      const monthlyResults = monthlyHabits.map((habit) =>
        isFullAttendance(
          doneByHabitMonth.get(`${habit.id}:${month}`) ?? 0,
          monthDays,
          habit.rest_allowance_monthly
        )
      )

      return { month, flower: isYearMonthFlower(monthlyResults) }
    })
  }

  private loadRewardRecords(): RewardRecord[] {
    const rewardRows = this.db
      .prepare('SELECT id, reward_text, period, require_all, created_at FROM habit_rewards ORDER BY id')
      .all() as RewardRow[]
    const linkRows = this.db
      .prepare('SELECT reward_id, habit_id FROM habit_reward_links ORDER BY reward_id, habit_id')
      .all() as LinkRow[]

    const habitIdsByReward = new Map<number, number[]>()
    for (const link of linkRows) {
      const habitIds = habitIdsByReward.get(link.reward_id) ?? []
      habitIds.push(link.habit_id)
      habitIdsByReward.set(link.reward_id, habitIds)
    }

    return rewardRows.map((row) => {
      if (!isPlannerScope(row.period)) {
        throw new Error('奖励周期数据无效')
      }
      return {
        id: row.id,
        text: row.reward_text,
        period: row.period,
        requireAll: row.require_all === 1,
        habitIds: habitIdsByReward.get(row.id) ?? [],
        createdAt: row.created_at
      }
    })
  }

  private readPeriodNote(period: 'week' | 'month', key: string): string {
    const row = this.db
      .prepare('SELECT content FROM period_notes WHERE period = ? AND period_key = ?')
      .get(period, key) as PeriodNoteRow | undefined
    return row?.content ?? ''
  }

  private savePeriodNote(period: 'week' | 'month', key: string, content: string): void {
    this.db
      .prepare(
        `INSERT INTO period_notes (period, period_key, content, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(period, period_key) DO UPDATE SET
           content = excluded.content,
           updated_at = excluded.updated_at`
      )
      .run(period, key, content, new Date().toISOString())
  }

  private readYearlyRow(year: string): YearlyRow | undefined {
    return this.db
      .prepare('SELECT goals_json, summary FROM yearly_goals WHERE year = ?')
      .get(year) as YearlyRow | undefined
  }
}
