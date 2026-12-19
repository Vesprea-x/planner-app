import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpus, platform, release, totalmem } from 'node:os'
import { performance } from 'node:perf_hooks'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { DailyService } from '../../src/main/services/daily-service'
import { addDays } from '../../src/shared/date'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const P95_LIMIT_MS = 200
const WARMUP_RUNS = 10
const MEASURED_RUNS = 100

interface HabitIdRow {
  id: number
}

function percentile95(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second)
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)]
}

function measure(run: () => void): { p95: number; max: number; values: number[] } {
  for (let index = 0; index < WARMUP_RUNS; index += 1) {
    run()
  }
  const values: number[] = []
  for (let index = 0; index < MEASURED_RUNS; index += 1) {
    const startedAt = performance.now()
    run()
    values.push(performance.now() - startedAt)
  }
  return { p95: percentile95(values), max: Math.max(...values), values }
}

describe('M7 performance baseline', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle
  let daily: DailyService
  let aggregation: AggregationService

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    daily = new DailyService(handle.connection)
    aggregation = new AggregationService(handle.connection)
  })

  afterEach(() => {
    handle.close()
    temp.cleanup()
  })

  it('IT-PERF-01 keeps p95 query latency under 200ms with 500 habit logs', () => {
    const habits = handle.connection
      .prepare('SELECT id FROM habits ORDER BY id LIMIT 3')
      .all() as HabitIdRow[]
    expect(habits).toHaveLength(3)

    const dates = Array.from({ length: 365 }, (_, index) => addDays('2026-01-01', index))
    const insert = handle.connection.prepare(
      'INSERT INTO habit_logs (habit_id, date, completed, is_rest_day) VALUES (?, ?, 1, 0)'
    )
    handle.connection.transaction(() => {
      for (let index = 0; index < 135; index += 1) {
        insert.run(habits[0].id, dates[index])
        insert.run(habits[1].id, dates[index])
      }
      for (let index = 135; index < 365; index += 1) {
        insert.run(habits[2].id, dates[index])
      }
    })()

    const totalLogs = (
      handle.connection.prepare('SELECT COUNT(*) AS count FROM habit_logs').get() as {
        count: number
      }
    ).count
    expect(totalLogs).toBe(500)

    const day = measure(() => {
      daily.getDay('2026-12-19')
    })
    const month = measure(() => {
      aggregation.getMonth('2026-12')
    })
    const matrix = measure(() => {
      aggregation.getMatrix('2026-12')
    })

    const result = {
      fixture: '3 daily habits + 500 habit_logs = 2 habits x 135 days + 1 habit x 230 days across 2026',
      warmupRuns: WARMUP_RUNS,
      measuredRuns: MEASURED_RUNS,
      limitMs: P95_LIMIT_MS,
      p95Ms: {
        dailyPlan: day.p95,
        monthAggregation: month.p95,
        monthlyMatrix: matrix.p95
      },
      maxMs: {
        dailyPlan: day.max,
        monthAggregation: month.max,
        monthlyMatrix: matrix.max
      },
      environment: {
        platform: platform(),
        release: release(),
        cpu: cpus()[0]?.model ?? 'unknown',
        totalMemoryMb: Math.round(totalmem() / 1024 / 1024),
        node: process.version
      }
    }
    console.log(`IT-PERF-01 ${JSON.stringify(result)}`)

    expect(day.p95).toBeLessThan(P95_LIMIT_MS)
    expect(month.p95).toBeLessThan(P95_LIMIT_MS)
    expect(matrix.p95).toBeLessThan(P95_LIMIT_MS)
  }, 30_000)
})
