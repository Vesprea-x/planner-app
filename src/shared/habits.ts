import { PLANNER_SCOPES, type PlannerScope } from './presets'

const SCOPE_INCLUDES: Readonly<Record<PlannerScope, readonly PlannerScope[]>> = {
  daily: ['daily'],
  weekly: ['weekly', 'daily'],
  monthly: ['monthly', 'weekly', 'daily'],
  yearly: ['yearly', 'monthly', 'weekly', 'daily']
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
