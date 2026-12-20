import type Database from 'better-sqlite3'
import { addDays, getWeekStart, isValidDateKey, isValidMonthKey, isValidYearKey } from '../../shared/date'
import type { PlannerScope } from '../../shared/presets'
import type {
  AddPlanItemInput,
  DeletePlanItemInput,
  PlanItem,
  RecordPlanItemWishInput,
  TogglePlanItemInput,
  UpdatePlanItemInput
} from '../../shared/plans'

interface PlanItemRow {
  id: number
  period: PlannerScope
  period_key: string
  title: string
  completed: number
  wish_id: number | null
  created_at: string
  updated_at: string
}

interface WishRow {
  id: number
}

export interface NormalizedPlanPeriod {
  period: PlannerScope
  periodKey: string
}

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function requireTitle(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error('待办内容不能为空')
  }
  return value.trim().slice(0, 120)
}

function requireId(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(message)
  }
  return value
}

export function normalizePlanPeriod(rawPeriod: unknown, rawKey: unknown): NormalizedPlanPeriod {
  if (
    rawPeriod !== 'daily' &&
    rawPeriod !== 'weekly' &&
    rawPeriod !== 'monthly' &&
    rawPeriod !== 'yearly'
  ) {
    throw new Error('待办周期无效')
  }

  if (typeof rawKey !== 'string') {
    throw new Error('待办周期参数无效')
  }

  if (rawPeriod === 'daily') {
    if (!isValidDateKey(rawKey)) {
      throw new Error('日期参数无效')
    }
    return { period: rawPeriod, periodKey: rawKey }
  }

  if (rawPeriod === 'weekly') {
    if (!isValidDateKey(rawKey)) {
      throw new Error('日期参数无效')
    }
    return { period: rawPeriod, periodKey: getWeekStart(rawKey) }
  }

  if (rawPeriod === 'monthly') {
    if (!isValidMonthKey(rawKey)) {
      throw new Error('月份参数无效')
    }
    return { period: rawPeriod, periodKey: rawKey }
  }

  if (!isValidYearKey(rawKey)) {
    throw new Error('年份参数无效')
  }
  return { period: rawPeriod, periodKey: rawKey }
}

function mapRow(row: PlanItemRow): PlanItem {
  return {
    id: row.id,
    period: row.period,
    periodKey: row.period_key,
    title: row.title,
    completed: row.completed === 1,
    wishId: row.wish_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class PlanService {
  constructor(private readonly db: Database.Database) {}

  list(rawPeriod: PlannerScope, rawKey: string): PlanItem[] {
    const { period, periodKey } = normalizePlanPeriod(rawPeriod, rawKey)
    const rows = this.db
      .prepare(
        `SELECT id, period, period_key, title, completed, wish_id, created_at, updated_at
         FROM plan_items
         WHERE period = ? AND period_key = ?
         ORDER BY completed ASC, id ASC`
      )
      .all(period, periodKey) as PlanItemRow[]
    return rows.map(mapRow)
  }

  listForRange(rawPeriod: PlannerScope, firstKey: string, lastKey: string): PlanItem[] {
    if (rawPeriod === 'weekly') {
      const weekStart = getWeekStart(firstKey)
      const weekEnd = addDays(weekStart, 6)
      if (!isValidDateKey(firstKey) || !isValidDateKey(lastKey)) {
        throw new Error('日期参数无效')
      }
      return this.listBetween('weekly', weekStart, weekEnd)
    }
    if (rawPeriod === 'monthly') {
      if (!isValidMonthKey(firstKey) || !isValidMonthKey(lastKey)) {
        throw new Error('月份参数无效')
      }
      return this.listBetween('monthly', firstKey, lastKey)
    }
    if (rawPeriod === 'yearly') {
      if (!isValidYearKey(firstKey) || !isValidYearKey(lastKey)) {
        throw new Error('年份参数无效')
      }
      return this.listBetween('yearly', firstKey, lastKey)
    }
    return this.list('daily', firstKey).filter(
      (item) => item.periodKey >= firstKey && item.periodKey <= lastKey
    )
  }

  private listBetween(period: PlannerScope, firstKey: string, lastKey: string): PlanItem[] {
    const rows = this.db
      .prepare(
        `SELECT id, period, period_key, title, completed, wish_id, created_at, updated_at
         FROM plan_items
         WHERE period = ? AND period_key >= ? AND period_key <= ?
         ORDER BY period_key ASC, completed ASC, id ASC`
      )
      .all(period, firstKey, lastKey) as PlanItemRow[]
    return rows.map(mapRow)
  }

  add(input: AddPlanItemInput): PlanItem {
    const source = requireObject(input, '待办参数无效')
    const { period, periodKey } = normalizePlanPeriod(source.period, source.periodKey)
    const title = requireTitle(source.title)
    const now = new Date().toISOString()
    const result = this.db
      .prepare(
        `INSERT INTO plan_items (period, period_key, title, completed, wish_id, created_at, updated_at)
         VALUES (?, ?, ?, 0, NULL, ?, ?)`
      )
      .run(period, periodKey, title, now, now)
    return this.getById(Number(result.lastInsertRowid))
  }

  toggle(input: TogglePlanItemInput): PlanItem {
    const source = requireObject(input, '待办参数无效')
    const id = requireId(source.id, '待办编号无效')
    const current = this.getById(id)
    const now = new Date().toISOString()
    this.db
      .prepare('UPDATE plan_items SET completed = ?, updated_at = ? WHERE id = ?')
      .run(current.completed ? 0 : 1, now, id)
    return this.getById(id)
  }

  update(input: UpdatePlanItemInput): PlanItem {
    const source = requireObject(input, '待办参数无效')
    const id = requireId(source.id, '待办编号无效')
    const title = requireTitle(source.title)
    this.getById(id)
    this.db
      .prepare('UPDATE plan_items SET title = ?, updated_at = ? WHERE id = ?')
      .run(title, new Date().toISOString(), id)
    return this.getById(id)
  }

  delete(input: DeletePlanItemInput): void {
    const source = requireObject(input, '待办参数无效')
    const id = requireId(source.id, '待办编号无效')
    this.getById(id)
    this.db.prepare('DELETE FROM plan_items WHERE id = ?').run(id)
  }

  recordWish(input: RecordPlanItemWishInput): PlanItem {
    const source = requireObject(input, '待办参数无效')
    const id = requireId(source.id, '待办编号无效')
    const item = this.getById(id)

    if (item.wishId !== null) {
      const existing = this.db
        .prepare('SELECT id FROM wishes WHERE id = ?')
        .get(item.wishId) as WishRow | undefined
      if (existing) {
        throw new Error('这条待办已经记入心愿')
      }
    }

    const now = new Date().toISOString()
    const transaction = this.db.transaction(() => {
      const result = this.db
        .prepare(
          `INSERT INTO wishes (content, trigger_type, trigger_ref, trigger_condition, achieved, achieved_at, created_at)
           VALUES (?, 'manual', '', ?, 0, NULL, ?)`
        )
        .run(item.title, JSON.stringify({ type: 'manual' }), now)
      const wishId = Number(result.lastInsertRowid)
      this.db
        .prepare('UPDATE plan_items SET wish_id = ?, updated_at = ? WHERE id = ?')
        .run(wishId, now, id)
    })
    transaction()
    return this.getById(id)
  }

  private getById(id: number): PlanItem {
    const row = this.db
      .prepare(
        `SELECT id, period, period_key, title, completed, wish_id, created_at, updated_at
         FROM plan_items WHERE id = ?`
      )
      .get(id) as PlanItemRow | undefined
    if (!row) {
      throw new Error('待办不存在')
    }
    return mapRow(row)
  }
}
