import type Database from 'better-sqlite3'
import {
  basePlannerScope,
  habitIncludesScope,
  isPlannerScope,
  normalizePlannerScopes,
  parseStoredScopes,
  type CreateHabitInput,
  type CreateRewardInput,
  type HabitOverview,
  type HabitRecord,
  type HabitRestAllowance,
  type RewardRecord,
  type UpdateHabitInput,
  type UpdateRewardInput
} from '../../shared/habits'
import type { PlannerScope } from '../../shared/presets'

interface HabitRow {
  id: number
  name: string
  scope: string
  rest_allowance_daily: number
  rest_allowance_weekly: number
  rest_allowance_monthly: number
  rest_allowance_yearly: number
  created_at: string
}

interface RewardRow {
  id: number
  reward_text: string
  period: string
  require_all: number
  created_at: string
}

interface RewardSummaryRow {
  id: number
  period: string
}

interface LinkRow {
  reward_id: number
  habit_id: number
}

const HABIT_SELECT = `
  SELECT id, name, scope, rest_allowance_daily, rest_allowance_weekly,
         rest_allowance_monthly, rest_allowance_yearly, created_at
  FROM habits
`

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as Record<string, unknown>
}

function requirePositiveId(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(message)
  }
  return value
}

function requireNonNegativeInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${label}必须是非负整数`)
  }
  return value
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label}参数无效`)
  }
  return value
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${label}不能为空`)
  }
  return value.trim()
}

function parseInputScopes(value: unknown): PlannerScope[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('习惯周期不能为空')
  }
  for (const item of value) {
    if (!isPlannerScope(item)) {
      throw new Error('习惯周期参数无效')
    }
  }
  return [basePlannerScope(normalizePlannerScopes(value as PlannerScope[]))]
}

function parseRestAllowance(value: unknown): HabitRestAllowance {
  const source = requireObject(value, '休息额度参数无效')
  return {
    daily: requireNonNegativeInteger(source.daily, '日计划休息额度'),
    weekly: requireNonNegativeInteger(source.weekly, '周计划休息额度'),
    monthly: requireNonNegativeInteger(source.monthly, '月计划休息额度'),
    yearly: requireNonNegativeInteger(source.yearly, '年计划休息额度')
  }
}

function parseIdList(value: unknown, label: string): number[] | undefined {
  if (value === undefined) {
    return undefined
  }
  if (!Array.isArray(value)) {
    throw new Error(`${label}参数无效`)
  }
  const unique = new Set<number>()
  for (const item of value) {
    unique.add(requirePositiveId(item, `${label}参数无效`))
  }
  return [...unique].sort((left, right) => left - right)
}

function asPeriod(value: string): PlannerScope {
  if (!isPlannerScope(value)) {
    throw new Error('奖励周期数据无效')
  }
  return value
}

interface ParsedNewReward {
  text: string
  period: PlannerScope
  requireAll: boolean
}

function parseNewReward(value: unknown): ParsedNewReward | undefined {
  if (value === undefined) {
    return undefined
  }
  const source = requireObject(value, '奖励参数无效')
  const text = requireText(source.text, '奖励文案')
  if (!isPlannerScope(source.period)) {
    throw new Error('奖励周期参数无效')
  }
  const requireAll =
    source.requireAll === undefined ? true : requireBoolean(source.requireAll, '奖励条件')
  return { text, period: source.period, requireAll }
}

function toHabitRecord(row: HabitRow, rewardIds: number[]): HabitRecord {
  return {
    id: row.id,
    name: row.name,
    scope: parseStoredScopes(row.scope),
    restAllowance: {
      daily: row.rest_allowance_daily,
      weekly: row.rest_allowance_weekly,
      monthly: row.rest_allowance_monthly,
      yearly: row.rest_allowance_yearly
    },
    rewardIds: rewardIds.slice().sort((left, right) => left - right),
    createdAt: row.created_at
  }
}

function toRewardRecord(row: RewardRow, habitIds: number[]): RewardRecord {
  return {
    id: row.id,
    text: row.reward_text,
    period: asPeriod(row.period),
    requireAll: row.require_all === 1,
    habitIds: habitIds.slice().sort((left, right) => left - right),
    createdAt: row.created_at
  }
}

export class HabitService {
  constructor(private readonly db: Database.Database) {}

  getOverview(): HabitOverview {
    const habitRows = this.db.prepare(`${HABIT_SELECT} ORDER BY id`).all() as HabitRow[]
    const rewardRows = this.db
      .prepare('SELECT id, reward_text, period, require_all, created_at FROM habit_rewards ORDER BY id')
      .all() as RewardRow[]
    const linkRows = this.db
      .prepare('SELECT reward_id, habit_id FROM habit_reward_links ORDER BY reward_id, habit_id')
      .all() as LinkRow[]

    const rewardIdsByHabit = new Map<number, number[]>()
    const habitIdsByReward = new Map<number, number[]>()

    for (const link of linkRows) {
      const habitRewards = rewardIdsByHabit.get(link.habit_id) ?? []
      habitRewards.push(link.reward_id)
      rewardIdsByHabit.set(link.habit_id, habitRewards)

      const rewardHabits = habitIdsByReward.get(link.reward_id) ?? []
      rewardHabits.push(link.habit_id)
      habitIdsByReward.set(link.reward_id, rewardHabits)
    }

    return {
      habits: habitRows.map((row) => toHabitRecord(row, rewardIdsByHabit.get(row.id) ?? [])),
      rewards: rewardRows.map((row) => toRewardRecord(row, habitIdsByReward.get(row.id) ?? []))
    }
  }

  createHabit(input: CreateHabitInput): HabitOverview {
    const source = requireObject(input, '习惯参数无效')
    const name = requireText(source.name, '习惯名称')
    const scope = parseInputScopes(source.scope)
    const restAllowance = parseRestAllowance(source.restAllowance)
    const rewardIds = parseIdList(source.rewardIds, '奖励绑定') ?? []
    const newReward = parseNewReward(source.newReward)
    const createdAt = new Date().toISOString()

    this.assertRewardLinksCompatible(rewardIds, scope)
    if (newReward && !habitIncludesScope(scope, newReward.period)) {
      throw new Error('奖励周期不在习惯的有效周期内')
    }

    const create = this.db.transaction(() => {
      const result = this.db
        .prepare(
          `INSERT INTO habits
             (name, scope, rest_allowance_daily, rest_allowance_weekly,
              rest_allowance_monthly, rest_allowance_yearly, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          name,
          JSON.stringify(scope),
          restAllowance.daily,
          restAllowance.weekly,
          restAllowance.monthly,
          restAllowance.yearly,
          createdAt
        )

      const habitId = Number(result.lastInsertRowid)
      this.replaceHabitRewards(habitId, rewardIds)
      if (newReward) {
        this.insertRewardForHabit(habitId, newReward, createdAt)
      }
    })
    create()

    return this.getOverview()
  }

  updateHabit(input: UpdateHabitInput): HabitOverview {
    const source = requireObject(input, '习惯参数无效')
    const id = requirePositiveId(source.id, '习惯参数无效')
    const existing = this.getHabitRow(id)
    if (!existing) {
      throw new Error('习惯不存在')
    }

    const name = requireText(source.name, '习惯名称')
    const scope = parseInputScopes(source.scope)
    const restAllowance = parseRestAllowance(source.restAllowance)
    const requestedRewardIds = parseIdList(source.rewardIds, '奖励绑定')
    const newReward = parseNewReward(source.newReward)

    const currentRewardIds = this.getHabitRewardIds(id)
    const nextRewardIds =
      requestedRewardIds ??
      currentRewardIds.filter((rewardId) => this.isRewardCompatibleWithScopes(rewardId, scope))

    this.assertRewardLinksCompatible(nextRewardIds, scope)
    if (newReward && !habitIncludesScope(scope, newReward.period)) {
      throw new Error('奖励周期不在习惯的有效周期内')
    }

    const update = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE habits
           SET name = ?, scope = ?, rest_allowance_daily = ?, rest_allowance_weekly = ?,
               rest_allowance_monthly = ?, rest_allowance_yearly = ?
           WHERE id = ?`
        )
        .run(
          name,
          JSON.stringify(scope),
          restAllowance.daily,
          restAllowance.weekly,
          restAllowance.monthly,
          restAllowance.yearly,
          id
        )
      this.replaceHabitRewards(id, nextRewardIds)
      if (newReward) {
        this.insertRewardForHabit(id, newReward, new Date().toISOString())
      }
    })
    update()

    return this.getOverview()
  }

  deleteHabit(rawId: number): HabitOverview {
    const id = requirePositiveId(rawId, '习惯参数无效')
    if (!this.getHabitRow(id)) {
      throw new Error('习惯不存在')
    }
    this.db.prepare('DELETE FROM habits WHERE id = ?').run(id)
    return this.getOverview()
  }

  createReward(input: CreateRewardInput): HabitOverview {
    const source = requireObject(input, '奖励参数无效')
    const text = requireText(source.text, '奖励文案')
    const period = this.parseRewardPeriod(source.period)
    const requireAll = requireBoolean(source.requireAll, '奖励条件')
    const habitIds = parseIdList(source.habitIds, '奖励绑定') ?? []

    this.assertHabitLinksCompatible(habitIds, period)

    const createdAt = new Date().toISOString()
    const create = this.db.transaction(() => {
      const result = this.db
        .prepare(
          `INSERT INTO habit_rewards (reward_text, period, require_all, created_at)
           VALUES (?, ?, ?, ?)`
        )
        .run(text, period, requireAll ? 1 : 0, createdAt)
      const rewardId = Number(result.lastInsertRowid)
      this.replaceRewardHabits(rewardId, habitIds)
    })
    create()

    return this.getOverview()
  }

  updateReward(input: UpdateRewardInput): HabitOverview {
    const source = requireObject(input, '奖励参数无效')
    const id = requirePositiveId(source.id, '奖励参数无效')
    const existing = this.db
      .prepare('SELECT id, reward_text, period, require_all, created_at FROM habit_rewards WHERE id = ?')
      .get(id) as RewardRow | undefined
    if (!existing) {
      throw new Error('奖励不存在')
    }

    const text = requireText(source.text, '奖励文案')
    const period = this.parseRewardPeriod(source.period)
    const requireAll = requireBoolean(source.requireAll, '奖励条件')
    const requestedHabitIds = parseIdList(source.habitIds, '奖励绑定')

    const currentHabitIds = (this.db
      .prepare('SELECT habit_id FROM habit_reward_links WHERE reward_id = ? ORDER BY habit_id')
      .all(id) as { habit_id: number }[]).map((row) => row.habit_id)

    const nextHabitIds = requestedHabitIds ?? currentHabitIds
    this.assertHabitLinksCompatible(nextHabitIds, period)

    const update = this.db.transaction(() => {
      this.db
        .prepare('UPDATE habit_rewards SET reward_text = ?, period = ?, require_all = ? WHERE id = ?')
        .run(text, period, requireAll ? 1 : 0, id)
      this.replaceRewardHabits(id, nextHabitIds)
    })
    update()

    return this.getOverview()
  }

  deleteReward(rawId: number): HabitOverview {
    const id = requirePositiveId(rawId, '奖励参数无效')
    const existing = this.db.prepare('SELECT id FROM habit_rewards WHERE id = ?').get(id)
    if (!existing) {
      throw new Error('奖励不存在')
    }
    this.db.prepare('DELETE FROM habit_rewards WHERE id = ?').run(id)
    return this.getOverview()
  }

  private parseRewardPeriod(value: unknown): PlannerScope {
    if (!isPlannerScope(value)) {
      throw new Error('奖励周期参数无效')
    }
    return value
  }

  private getHabitRow(id: number): HabitRow | undefined {
    return this.db.prepare(`${HABIT_SELECT} WHERE id = ?`).get(id) as HabitRow | undefined
  }

  private getHabitRewardIds(habitId: number): number[] {
    return (this.db
      .prepare('SELECT reward_id FROM habit_reward_links WHERE habit_id = ? ORDER BY reward_id')
      .all(habitId) as { reward_id: number }[]).map((row) => row.reward_id)
  }

  private getRewardSummary(rewardId: number): RewardSummaryRow | undefined {
    return this.db
      .prepare('SELECT id, period FROM habit_rewards WHERE id = ?')
      .get(rewardId) as RewardSummaryRow | undefined
  }

  private isRewardCompatibleWithScopes(rewardId: number, scope: readonly PlannerScope[]): boolean {
    const reward = this.getRewardSummary(rewardId)
    if (!reward) {
      return false
    }
    const period = asPeriod(reward.period)
    return habitIncludesScope(scope, period)
  }

  private assertRewardLinksCompatible(
    rewardIds: readonly number[],
    scope: readonly PlannerScope[]
  ): void {
    for (const rewardId of rewardIds) {
      const reward = this.getRewardSummary(rewardId)
      if (!reward) {
        throw new Error('奖励不存在')
      }
      const period = asPeriod(reward.period)
      if (!habitIncludesScope(scope, period)) {
        throw new Error('奖励周期不在习惯的有效周期内')
      }
    }
  }

  private assertHabitLinksCompatible(habitIds: readonly number[], period: PlannerScope): void {
    const stmt = this.db.prepare('SELECT scope FROM habits WHERE id = ?')
    for (const habitId of habitIds) {
      const habit = stmt.get(habitId) as { scope: string } | undefined
      if (!habit) {
        throw new Error('习惯不存在')
      }
      if (!habitIncludesScope(parseStoredScopes(habit.scope), period)) {
        throw new Error('习惯的有效周期不包含奖励周期')
      }
    }
  }

  private replaceHabitRewards(habitId: number, rewardIds: readonly number[]): void {
    this.db.prepare('DELETE FROM habit_reward_links WHERE habit_id = ?').run(habitId)
    const insert = this.db.prepare(
      'INSERT INTO habit_reward_links (reward_id, habit_id) VALUES (?, ?)'
    )
    for (const rewardId of rewardIds) {
      insert.run(rewardId, habitId)
    }
  }

  private replaceRewardHabits(rewardId: number, habitIds: readonly number[]): void {
    this.db.prepare('DELETE FROM habit_reward_links WHERE reward_id = ?').run(rewardId)
    const insert = this.db.prepare(
      'INSERT INTO habit_reward_links (reward_id, habit_id) VALUES (?, ?)'
    )
    for (const habitId of habitIds) {
      insert.run(rewardId, habitId)
    }
  }

  private insertRewardForHabit(
    habitId: number,
    reward: ParsedNewReward,
    createdAt: string
  ): void {
    const result = this.db
      .prepare(
        `INSERT INTO habit_rewards (reward_text, period, require_all, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(reward.text, reward.period, reward.requireAll ? 1 : 0, createdAt)
    const rewardId = Number(result.lastInsertRowid)
    this.db
      .prepare('INSERT INTO habit_reward_links (reward_id, habit_id) VALUES (?, ?)')
      .run(rewardId, habitId)
  }
}
