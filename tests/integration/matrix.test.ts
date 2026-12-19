import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { DailyService } from '../../src/main/services/daily-service'
import { HabitService } from '../../src/main/services/habit-service'
import type { HabitRestAllowance } from '../../src/shared/habits'
import type { MatrixPageData } from '../../src/shared/matrix'
import type { PlannerScope } from '../../src/shared/presets'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const ZERO_ALLOWANCE: HabitRestAllowance = { daily: 0, weekly: 0, monthly: 0, yearly: 0 }

describe('M6 monthly habit matrix', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let habits: HabitService
  let daily: DailyService
  let aggregation: AggregationService

  function createHabit(
    name: string,
    scope: PlannerScope[],
    allowance: Partial<HabitRestAllowance> = {}
  ): number {
    const overview = habits.createHabit({
      name,
      scope,
      restAllowance: { ...ZERO_ALLOWANCE, ...allowance }
    })
    return overview.habits.find((habit) => habit.name === name)!.id
  }

  function habitId(name: string): number {
    const habit = habits.getOverview().habits.find((candidate) => candidate.name === name)
    if (!habit) {
      throw new Error(`Habit not found: ${name}`)
    }
    return habit.id
  }

  function cellDone(matrix: MatrixPageData, date: string, id: number): boolean {
    const row = matrix.days.find((candidate) => candidate.date === date)
    if (!row) {
      throw new Error(`Matrix row not found: ${date}`)
    }
    const cell = row.cells.find((candidate) => candidate.habitId === id)
    if (!cell) {
      throw new Error(`Matrix cell not found: ${date} / ${id}`)
    }
    return cell.done
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
    daily = new DailyService(handle.connection)
    aggregation = new AggregationService(handle.connection)
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-MATRIX-01 builds a full month table with daily-effective habits and the completed-or-rest cell rule', () => {
    const customId = createHabit('静坐', ['weekly', 'monthly', 'yearly'])
    const readingId = habitId('读书')
    const sportId = habitId('运动')
    const waterId = habitId('喝水')

    daily.setHabitState({ habitId: readingId, date: '2027-02-03', state: 'done' })
    daily.setHabitState({ habitId: sportId, date: '2027-02-04', state: 'rest' })
    daily.setHabitState({ habitId: waterId, date: '2027-01-31', state: 'done' })
    daily.setHabitState({ habitId: waterId, date: '2027-03-01', state: 'done' })
    daily.setHabitState({ habitId: customId, date: '2027-02-05', state: 'done' })

    const matrix = aggregation.getMatrix('2027-02')
    const overview = habits.getOverview()
    expect(matrix.month).toBe('2027-02')
    expect(matrix.totalDays).toBe(28)
    expect(matrix.days.map((row) => row.date)).toEqual(
      Array.from(
        { length: 28 },
        (_, index) => `2027-02-${String(index + 1).padStart(2, '0')}`
      )
    )
    // 静坐 only names weekly/monthly/yearly, but effective scopes include daily.
    expect(matrix.habits).toEqual(
      overview.habits.map((habit) => ({ id: habit.id, name: habit.name }))
    )
    expect(matrix.habits.map((habit) => habit.name)).toEqual(['读书', '运动', '喝水', '静坐'])
    expect(matrix.days.every((row) => row.cells.length === matrix.habits.length)).toBe(true)

    expect(cellDone(matrix, '2027-02-03', readingId)).toBe(true)
    expect(cellDone(matrix, '2027-02-04', sportId)).toBe(true)
    expect(cellDone(matrix, '2027-02-05', customId)).toBe(true)
    expect(cellDone(matrix, '2027-02-02', readingId)).toBe(false)
    expect(cellDone(matrix, '2027-02-01', waterId)).toBe(false)
    expect(cellDone(matrix, '2027-02-03', customId)).toBe(false)

    const doneCount = matrix.days.reduce(
      (total, row) => total + row.cells.filter((cell) => cell.done).length,
      0
    )
    expect(doneCount).toBe(3)
    expect(matrix.days.some((row) => row.date === '2027-01-31')).toBe(false)
    expect(matrix.days.some((row) => row.date === '2027-03-01')).toBe(false)
    expect(() => aggregation.getMatrix('2027-13')).toThrow('月份参数无效')
  })

  it('IT-MATRIX-02 reflects DailyService done/rest/todo changes through the shared log source', () => {
    const readingId = habitId('读书')
    const date = '2027-02-10'

    expect(cellDone(aggregation.getMatrix('2027-02'), date, readingId)).toBe(false)

    daily.setHabitState({ habitId: readingId, date, state: 'done' })
    const done = aggregation.getMatrix('2027-02')
    expect(cellDone(done, date, readingId)).toBe(true)
    expect(daily.getDay(date).habits.find((habit) => habit.id === readingId)?.state).toBe('done')

    daily.setHabitState({ habitId: readingId, date, state: 'todo' })
    expect(cellDone(aggregation.getMatrix('2027-02'), date, readingId)).toBe(false)

    daily.setHabitState({ habitId: readingId, date, state: 'rest' })
    expect(cellDone(aggregation.getMatrix('2027-02'), date, readingId)).toBe(true)

    daily.setHabitState({ habitId: readingId, date, state: 'todo' })
    expect(cellDone(aggregation.getMatrix('2027-02'), date, readingId)).toBe(false)
  })
})
