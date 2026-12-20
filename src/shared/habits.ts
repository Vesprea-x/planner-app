import { PLANNER_SCOPES, type PlannerScope } from './presets'

const SCOPE_INCLUDES: Readonly<Record<PlannerScope, readonly PlannerScope[]>> = {
  daily: ['daily', 'weekly', 'monthly', 'yearly'],
  weekly: ['weekly', 'monthly', 'yearly'],
  monthly: ['monthly', 'yearly'],
  yearly: ['yearly']
}

export function isPlannerScope(value: unknown): value is PlannerScope {
  return typeof value === 'string' && (PLANNER_SCOPES as readonly string[]).includes(value)
}

export function normalizePlannerScopes(values: readonly unknown[]): PlannerScope[] {
  const selected = new Set<PlannerScope>()
  for (const value of values) {
    if (isPlannerScope(value)) {
      selected.add(value)
    }
  }
  return PLANNER_SCOPES.filter((scope) => selected.has(scope))
}

export function parseStoredScopes(raw: string): PlannerScope[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? normalizePlannerScopes(parsed) : []
  } catch {
    return []
  }
}

export function effectivePlannerScopes(scopes: readonly PlannerScope[]): PlannerScope[] {
  const effective = new Set<PlannerScope>()

  for (const scope of scopes) {
    for (const included of SCOPE_INCLUDES[scope]) {
      effective.add(included)
    }
  }

  return PLANNER_SCOPES.filter((scope) => effective.has(scope))
}

export function habitIncludesScope(scopes: readonly PlannerScope[], period: PlannerScope): boolean {
  return effectivePlannerScopes(scopes).includes(period)
}

/**
 * A habit's lowest selected period is its base: selecting a smaller period
 * automatically includes every larger period in the plan views.
 */
export function basePlannerScope(scopes: readonly PlannerScope[]): PlannerScope {
  return PLANNER_SCOPES.find((scope) => scopes.includes(scope)) ?? 'daily'
}

/** The former rest-allowance values are target counts for period check-ins. */
export function targetCountFor(value: number): number {
  if (!Number.isFinite(value)) {
    return 1
  }
  return Math.max(1, Math.trunc(value))
}

export interface HabitRestAllowance {
  daily: number
  weekly: number
  monthly: number
  yearly: number
}

export interface HabitRecord {
  id: number
  name: string
  scope: PlannerScope[]
  restAllowance: HabitRestAllowance
  rewardIds: number[]
  createdAt: string
}

export interface RewardRecord {
  id: number
  text: string
  period: PlannerScope
  requireAll: boolean
  habitIds: number[]
  createdAt: string
}

export interface HabitOverview {
  habits: HabitRecord[]
  rewards: RewardRecord[]
}

export interface NewRewardInput {
  text: string
  period: PlannerScope
  requireAll?: boolean
}

export interface CreateHabitInput {
  name: string
  scope: PlannerScope[]
  restAllowance: HabitRestAllowance
  /** Optional compatibility field for callers that bind existing rewards. */
  rewardIds?: number[]
  /** Create and bind a reward in the same transaction as the habit. */
  newReward?: NewRewardInput
}

export interface UpdateHabitInput extends CreateHabitInput {
  id: number
}

export interface CreateRewardInput {
  text: string
  period: PlannerScope
  requireAll: boolean
  habitIds?: number[]
}

export interface UpdateRewardInput extends CreateRewardInput {
  id: number
}
