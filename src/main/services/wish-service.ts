import type Database from 'better-sqlite3'
import { currentMonthKey, parseMonthKey, shiftMonth, toMonthKey, todayKey } from '../../shared/date'
import { habitIncludesScope, parseStoredScopes } from '../../shared/habits'
import { getPeriodBounds } from '../../shared/period'
import type { PlannerScope } from '../../shared/presets'
import {
  applyMonotonicAchievement,
  buildWishTriggerRef,
  isWishSatisfied,
  isWishTriggerType,
  normalizeWishCondition,
  parseStoredWishCondition,
  serializeWishCondition,
  wishConditionChanged,
  type CreateWishInput,
  type DeleteWishInput,
  type SetManualWishInput,
  type UpdateWishInput,
  type WishCondition,
  type WishEvaluationContext,
  type WishEvaluationResult,
  type WishFinanceTotals,
  type WishHabitSnapshot,
  type WishModuleSnapshot,
  type WishPageData,
  type WishRecord
} from '../../shared/wishes'

interface WishRow {
  id: number
  content: string
  trigger_type: string
  trigger_ref: string
  trigger_condition: string
  achieved: number
  achieved_at: string | null
  created_at: string
}

interface HabitRow {
  id: number
  name: string
  scope: string
  rest_allowance_daily: number
  rest_allowance_weekly: number
  rest_allowance_monthly: number
  rest_allowance_yearly: number
}

interface HabitLogRow {
  habit_id: number
  date: string
}

interface PeriodCheckRow {
  habit_id: number
  period: string
  count: number
}

interface ModuleDateRow {
  module_key: string
  record_date: string | null
}

interface FinanceTotalRow {
  type: string
  total: number
}

interface ScopeRow {
  scope: string
}

const WISH_SELECT = `
  SELECT id, content, trigger_type, trigger_ref, trigger_condition,
         achieved, achieved_at, created_at
  FROM wishes
  ORDER BY id
`

const HABIT_SELECT = `
  SELECT id, name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly
  FROM habits
  ORDER BY id
`

function requireId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error('心愿编号无效')
  }
  return value
}

function requireContent(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('心愿内容不能为空')
  }
  const content = value.trim()
  if (content.length > 200) {
    throw new Error('心愿内容不能超过 200 个字')
  }
  return content
}

function emptyFinanceTotals(): WishFinanceTotals {
  return { income: 0, expense: 0 }
}

export class WishService {
  private readonly db: Database.Database
  private readonly now: () => Date

  constructor(db: Database.Database, now: () => Date = () => new Date()) {
    this.db = db
    this.now = now
  }

  getPage(): WishPageData {
    return { wishes: this.readWishes() }
  }

  evaluate(): WishEvaluationResult {
    const now = this.now()
    const context = this.loadEvaluationContext(now)
    const nowIso = now.toISOString()
    const wishes = this.readWishes()
    const newlyAchieved: WishRecord[] = []
    const update = this.db.prepare(
      'UPDATE wishes SET achieved = ?, achieved_at = ? WHERE id = ?'
    )

    const run = this.db.transaction(() => {
      for (const wish of wishes) {
        if (wish.triggerType === 'manual') {
          continue
        }
        const satisfied = isWishSatisfied(wish.condition, context)
        const state = applyMonotonicAchievement(
          wish.achieved,
          wish.achievedAt,
          satisfied,
          nowIso
        )
        if (state.achieved !== wish.achieved || state.achievedAt !== wish.achievedAt) {
          update.run(state.achieved ? 1 : 0, state.achievedAt, wish.id)
        }
        if (state.newlyAchieved) {
          newlyAchieved.push({
            ...wish,
            achieved: true,
            achievedAt: state.achievedAt
          })
        }
      }
    })
    run()

    return { ...this.getPage(), newlyAchieved }
  }

  create(input: CreateWishInput): WishEvaluationResult {
    const content = requireContent(input.content)
    const condition = normalizeWishCondition(input.condition)
    this.validateCondition(condition)

    this.db
      .prepare(
        `INSERT INTO wishes (
           content, trigger_type, trigger_ref, trigger_condition,
           achieved, achieved_at, created_at
         ) VALUES (?, ?, ?, ?, 0, NULL, ?)`
      )
      .run(
        content,
        condition.type,
        buildWishTriggerRef(condition),
        serializeWishCondition(condition),
        this.now().toISOString()
      )

    return this.evaluate()
  }

  update(input: UpdateWishInput): WishEvaluationResult {
    const id = requireId(input.id)
    const oldWish = this.readWishById(id)
    if (!oldWish) {
      throw new Error('心愿不存在')
    }

    const content = requireContent(input.content)
    const condition = normalizeWishCondition(input.condition)
    this.validateCondition(condition)
    const conditionChanged = wishConditionChanged(oldWish.condition, condition)

    this.db
      .prepare(
        `UPDATE wishes
         SET content = ?, trigger_type = ?, trigger_ref = ?, trigger_condition = ?,
             achieved = ?, achieved_at = ?
         WHERE id = ?`
      )
      .run(
        content,
        condition.type,
        buildWishTriggerRef(condition),
        serializeWishCondition(condition),
        conditionChanged ? 0 : oldWish.achieved ? 1 : 0,
        conditionChanged ? null : oldWish.achievedAt,
        id
      )

    return this.evaluate()
  }

  deleteWish(input: DeleteWishInput): WishEvaluationResult {
    const id = requireId(input.id)
    const result = this.db.prepare('DELETE FROM wishes WHERE id = ?').run(id)
    if (result.changes === 0) {
      throw new Error('心愿不存在')
    }
    return this.evaluate()
  }

  setManualAchieved(input: SetManualWishInput): WishEvaluationResult {
    const id = requireId(input.id)
    if (typeof input.achieved !== 'boolean') {
      throw new Error('心愿达成状态无效')
    }
    const wish = this.readWishById(id)
    if (!wish) {
      throw new Error('心愿不存在')
    }
    if (wish.triggerType !== 'manual') {
      throw new Error('只有手动心愿可以切换达成状态')
    }

    const achievedAt = input.achieved ? wish.achievedAt ?? this.now().toISOString() : null
    this.db
      .prepare('UPDATE wishes SET achieved = ?, achieved_at = ? WHERE id = ?')
      .run(input.achieved ? 1 : 0, achievedAt, id)

    return this.evaluate()
  }

  private readWishes(): WishRecord[] {
    const rows = this.db.prepare(WISH_SELECT).all() as WishRow[]
    return rows.map((row) => this.readWish(row))
  }

  private readWishById(id: number): WishRecord | null {
    const row = this.db.prepare(`${WISH_SELECT.replace('ORDER BY id', 'WHERE id = ?')}`).get(id) as
      | WishRow
      | undefined
    return row ? this.readWish(row) : null
  }

  private readWish(row: WishRow): WishRecord {
    if (!isWishTriggerType(row.trigger_type)) {
      throw new Error('心愿触发类型无效')
    }
    return {
      id: row.id,
      content: row.content,
      triggerType: row.trigger_type,
      triggerRef: row.trigger_ref,
      condition: parseStoredWishCondition(row.trigger_type, row.trigger_condition),
      achieved: row.achieved === 1,
      achievedAt: row.achieved_at,
      createdAt: row.created_at
    }
  }

  private validateCondition(condition: WishCondition): void {
    if (condition.type === 'habit') {
      const statement = this.db.prepare('SELECT scope FROM habits WHERE id = ?')
      for (const habitId of condition.habitIds) {
        const row = statement.get(habitId) as ScopeRow | undefined
        if (!row) {
          throw new Error('心愿引用的习惯不存在')
        }
        if (!habitIncludesScope(parseStoredScopes(row.scope), condition.period)) {
          throw new Error('心愿周期必须在该习惯的有效范围内')
        }
      }
      return
    }

    if (condition.type === 'module') {
      const row = this.db
        .prepare('SELECT id FROM module_defs WHERE module_key = ?')
        .get(condition.moduleKey)
      if (!row) {
        throw new Error('心愿引用的记录模块不存在')
      }
    }
  }

  private loadEvaluationContext(now: Date): WishEvaluationContext {
    const today = todayKey(now)
    const habits = this.loadHabitSnapshots(now)
    const modules = this.loadModuleSnapshots()
    const finance = this.loadFinanceContext(now)
    return { today, habits, modules, finance }
  }

  private loadHabitSnapshots(now: Date): WishHabitSnapshot[] {
    const rows = this.db.prepare(HABIT_SELECT).all() as HabitRow[]
    const logRows = this.db
      .prepare(
        `SELECT habit_id, date
         FROM habit_logs
         WHERE completed = 1 OR is_rest_day = 1
         ORDER BY habit_id, date`
      )
      .all() as HabitLogRow[]

    const datesByHabit = new Map<number, string[]>()
    for (const row of logRows) {
      const dates = datesByHabit.get(row.habit_id)
      if (dates) {
        dates.push(row.date)
      } else {
        datesByHabit.set(row.habit_id, [row.date])
      }
    }

    const today = todayKey(now)
    const weekKey = getPeriodBounds('weekly', today).key
    const monthKey = today.slice(0, 7)
    const yearKey = today.slice(0, 4)
    const periodRows = this.db
      .prepare(
        `SELECT habit_id, period, count
         FROM habit_period_checks
         WHERE (period = 'weekly' AND period_key = ?)
            OR (period = 'monthly' AND period_key = ?)
            OR (period = 'yearly' AND period_key = ?)`
      )
      .all(weekKey, monthKey, yearKey) as PeriodCheckRow[]

    const countsByHabit = new Map<
      number,
      Partial<Record<'weekly' | 'monthly' | 'yearly', number>>
    >()
    for (const row of periodRows) {
      if (row.period !== 'weekly' && row.period !== 'monthly' && row.period !== 'yearly') {
        continue
      }
      const current = countsByHabit.get(row.habit_id) ?? {}
      current[row.period] = row.count
      countsByHabit.set(row.habit_id, current)
    }

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      scope: parseStoredScopes(row.scope),
      restAllowance: {
        daily: row.rest_allowance_daily,
        weekly: row.rest_allowance_weekly,
        monthly: row.rest_allowance_monthly,
        yearly: row.rest_allowance_yearly
      },
      doneDates: datesByHabit.get(row.id) ?? [],
      periodCounts: countsByHabit.get(row.id) ?? {}
    }))
  }

  private loadModuleSnapshots(): WishModuleSnapshot[] {
    const rows = this.db
      .prepare(
        `SELECT d.module_key AS module_key, i.record_date AS record_date
         FROM module_defs d
         LEFT JOIN module_items i ON i.module_id = d.id
         ORDER BY d.module_key, i.record_date`
      )
      .all() as ModuleDateRow[]

    const datesByModule = new Map<string, string[]>()
    for (const row of rows) {
      const dates = datesByModule.get(row.module_key)
      if (!dates) {
        datesByModule.set(row.module_key, [])
      }
      if (row.record_date) {
        datesByModule.get(row.module_key)?.push(row.record_date)
      }
    }

    return [...datesByModule.entries()].map(([moduleKey, recordDates]) => ({
      moduleKey,
      recordDates
    }))
  }

  private loadFinanceContext(now: Date): WishEvaluationContext['finance'] {
    const today = todayKey(now)
    const currentMonth = currentMonthKey(now)
    const monthParts = parseMonthKey(currentMonth)
    if (!monthParts) {
      throw new Error('当前月份无效')
    }

    const currentMonthStart = `${currentMonth}-01`
    const nextMonth = shiftMonth(monthParts.year, monthParts.month, 1)
    const nextMonthStart = `${toMonthKey(nextMonth.year, nextMonth.month)}-01`
    const previousMonth = shiftMonth(monthParts.year, monthParts.month, -1)
    const previousMonthStart = `${toMonthKey(previousMonth.year, previousMonth.month)}-01`

    const year = Number(today.slice(0, 4))
    const currentYearStart = `${today.slice(0, 4)}-01-01`
    const nextYearStart = `${String(year + 1).padStart(4, '0')}-01-01`
    const previousYearStart = `${String(year - 1).padStart(4, '0')}-01-01`

    return {
      month: {
        current: this.financeTotals(currentMonthStart, nextMonthStart),
        previous: this.financeTotals(previousMonthStart, currentMonthStart)
      },
      year: {
        current: this.financeTotals(currentYearStart, nextYearStart),
        previous: this.financeTotals(previousYearStart, currentYearStart)
      }
    }
  }

  private financeTotals(startDate: string, endDateExclusive: string): WishFinanceTotals {
    const rows = this.db
      .prepare(
        `SELECT type, COALESCE(SUM(amount), 0) AS total
         FROM finance
         WHERE record_date >= ? AND record_date < ?
         GROUP BY type`
      )
      .all(startDate, endDateExclusive) as FinanceTotalRow[]

    const totals = emptyFinanceTotals()
    for (const row of rows) {
      if (row.type === '收入') {
        totals.income = row.total
      } else if (row.type === '支出') {
        totals.expense = row.total
      }
    }
    return totals
  }
}
