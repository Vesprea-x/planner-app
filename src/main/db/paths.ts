import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface PlannerPaths {
  userData: string
  plannerData: string
  database: string
  attachments: string
  backups: string
}

export function resolvePlannerPaths(userDataPath: string): PlannerPaths {
  const userData = resolve(userDataPath)
  const plannerData = join(userData, 'planner-data')

  return {
    userData,
    plannerData,
    database: join(plannerData, 'planner.db'),
    attachments: join(plannerData, 'attachments'),
    backups: join(plannerData, 'backups')
  }
}

export function ensurePlannerDirectories(paths: PlannerPaths): void {
  mkdirSync(paths.plannerData, { recursive: true })
  mkdirSync(paths.attachments, { recursive: true })
  mkdirSync(paths.backups, { recursive: true })
}
