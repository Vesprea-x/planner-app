import type { PlannerScope } from './presets'

/** A personal to-do item attached to one day, week, month, or year. */
export interface PlanItem {
  id: number
  period: PlannerScope
  periodKey: string
  title: string
  completed: boolean
  wishId: number | null
  createdAt: string
  updatedAt: string
}

export interface AddPlanItemInput {
  period: PlannerScope
  periodKey: string
  title: string
}

export interface TogglePlanItemInput {
  id: number
}

export interface UpdatePlanItemInput {
  id: number
  title: string
}

export interface DeletePlanItemInput {
  id: number
}

export interface RecordPlanItemWishInput {
  id: number
}

export interface PeriodHabitCheckInput {
  habitId: number
  period: PlannerScope
  periodKey: string
  count: number
}
