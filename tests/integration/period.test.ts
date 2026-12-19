import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { DailyService } from '../../src/main/services/daily-service'
import { HabitService } from '../../src/main/services/habit-service'
import type { HabitRestAllowance } from '../../src/shared/habits'
import type { PlannerScope } from '../../src/shared/presets'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const ZERO_ALLOWANCE: HabitRestAllowance = { daily: 0, weekly: 0, monthly: 0, yearly: 0 }

describe('M3 period aggregation, notes and yearly goals', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let habits: HabitService
  let aggregation: AggregationService
  let daily: DailyService

  function reopen(): void {
    handle?.close()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
    aggregation = new AggregationService(handle.connection)
    daily = new DailyService(handle.connection)
  }

  function createHabit(
    name: string,
    scope: PlannerScope[],
    allowance: Partial<HabitRestAllowance> = {}
  ): number {
    const result = habits.createHabit({
      name,
      scope,
      restAllowance: { ...ZERO_ALLOWANCE, ...allowance }
    })
    return result.habits.find((habit) => habit.name === name)!.id
  }

  function markDone(habitId: number, dates: readonly string[]): void {
    for (const date of dates) {
      daily.setHabitState({ habitId, date, state: 'done' })
    }
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
    aggregation = new AggregationService(handle.connection)
    daily = new DailyService(handle.connection)
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-AGG-01 builds weekly aggregates, plan rows and week notes', () => {
    const habitId = createHabit('阅读', ['weekly'], { weekly: 1 })
    markDone(habitId, [
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
      '2027-01-09'
    ])

    const week = aggregation.getWeek('2027-01-08')
    expect(week).toMatchObject({
      period: 'weekly',
      key: '2027-01-04',
      weekStart: '2027-01-04',
      weekEnd: '2027-01-10',
      totalDays: 7
    })
    expect(week.habits).toHaveLength(1)
    expect(week.habits[0]).toMatchObject({
      habitId,
      name: '阅读',
      doneDays: 6,
      totalDays: 7,
      allowance: 1,
      fullAttendance: true
    })
    expect(week.days.map((day) => day.date)).toEqual([
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
      '2027-01-09',
      '2027-01-10'
    ])

    aggregation.saveWeekPlan({ date: '2027-01-06', text: '读完第一本书' })
    aggregation.saveWeekPlan({ date: '2027-01-08', text: '写周复盘' })
    const saved = aggregation.getWeek('2027-01-07')
    expect(saved.days[2]?.planText).toBe('读完第一本书')
    expect(saved.days[4]?.planText).toBe('写周复盘')

    const withNote = aggregation.saveWeekNote({ weekStart: '2027-01-07', text: '本周很稳' })
    expect(withNote.key).toBe('2027-01-04')
    expect(withNote.note).toBe('本周很稳')
    expect(aggregation.getWeek('2027-01-04').note).toBe('本周很稳')
  })

  it('IT-AGG-02 aggregates monthly habit counts and full attendance', () => {
    const habitId = createHabit('跑步', ['monthly'], { monthly: 2 })
    markDone(
      habitId,
      Array.from({ length: 29 }, (_, index) => `2027-01-${String(index + 1).padStart(2, '0')}`)
    )

    const month = aggregation.getMonth('2027-01')
    expect(month).toMatchObject({
      period: 'monthly',
      key: '2027-01',
      monthKey: '2027-01',
      year: 2027,
      month: 1,
      totalDays: 31
    })
    expect(month.habits).toHaveLength(1)
    expect(month.habits[0]).toMatchObject({
      habitId,
      name: '跑步',
      doneDays: 29,
      totalDays: 31,
      allowance: 2,
      fullAttendance: true
    })
  })

  it('IT-AGG-03 reflects daily check-ins in week, month and year aggregates', () => {
    const habitId = createHabit('背单词', ['yearly'])
    const date = '2027-02-03'

    const weekBefore = aggregation.getWeek(date).habits.find((habit) => habit.habitId === habitId)
    const monthBefore = aggregation.getMonth('2027-02').habits.find((habit) => habit.habitId === habitId)
    const yearBefore = aggregation.getYear('2027').habits.find((habit) => habit.habitId === habitId)
    expect(weekBefore?.doneDays).toBe(0)
    expect(monthBefore?.doneDays).toBe(0)
    expect(yearBefore?.doneDays).toBe(0)

    daily.setHabitState({ habitId, date, state: 'done' })
    expect(aggregation.getWeek(date).habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(1)
    expect(aggregation.getMonth('2027-02').habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(1)
    expect(aggregation.getYear('2027').habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(1)

    daily.setHabitState({ habitId, date: '2027-02-04', state: 'rest' })
    expect(aggregation.getWeek(date).habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(2)

    daily.setHabitState({ habitId, date, state: 'todo' })
    expect(aggregation.getWeek(date).habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(1)
  })

  it('IT-AGG-04 counts rest days and applies monthly allowance and year-month flower rules', () => {
    const monthlyAllowance: Partial<HabitRestAllowance> = { monthly: 2 }
    const firstId = createHabit('阅读', ['monthly'], monthlyAllowance)
    markDone(
      firstId,
      Array.from({ length: 28 }, (_, index) => `2027-01-${String(index + 1).padStart(2, '0')}`)
    )
    daily.setHabitState({ habitId: firstId, date: '2027-01-29', state: 'rest' })

    const month = aggregation.getMonth('2027-01')
    expect(month.habits.find((habit) => habit.habitId === firstId)).toMatchObject({
      doneDays: 29,
      totalDays: 31,
      allowance: 2,
      fullAttendance: true
    })
    expect(aggregation.getYear('2027').months.find((item) => item.month === 1)?.flower).toBe(true)

    createHabit('不达标', ['monthly'], monthlyAllowance)
    expect(
      aggregation.getMonth('2027-01').habits.find((habit) => habit.name === '不达标')?.fullAttendance
    ).toBe(false)
    expect(aggregation.getYear('2027').months.find((item) => item.month === 1)?.flower).toBe(false)
    expect(aggregation.getYear('2027').months.find((item) => item.month === 2)?.flower).toBe(false)
  })

  it('IT-AGG-05 computes aggregates from habit_logs without stored counter tables', () => {
    const habitId = createHabit('拉伸', ['weekly'])
    const before = aggregation.getWeek('2027-03-01').habits.find((habit) => habit.habitId === habitId)
    expect(before?.doneDays).toBe(0)

    handle!.connection
      .prepare(
        `INSERT INTO habit_logs (habit_id, date, completed, is_rest_day)
         VALUES (?, ?, 1, 0)`
      )
      .run(habitId, '2027-03-02')

    const after = aggregation.getWeek('2027-03-01').habits.find((habit) => habit.habitId === habitId)
    expect(after?.doneDays).toBe(1)

    const counterTables = handle!.connection
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'table'
           AND (lower(name) LIKE '%count%' OR lower(name) LIKE '%aggregate%')`
      )
      .all()
    expect(counterTables).toEqual([])
  })

  it('IT-AGG-06 keeps week, month and year boundaries local to each date', () => {
    const habitId = createHabit('拉伸', ['weekly', 'monthly', 'yearly'])
    daily.setHabitState({ habitId, date: '2026-12-31', state: 'done' })
    daily.setHabitState({ habitId, date: '2027-01-01', state: 'done' })

    const week = aggregation.getWeek('2027-01-01')
    expect(week).toMatchObject({
      key: '2026-12-28',
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
      totalDays: 7
    })
    expect(week.habits.find((habit) => habit.habitId === habitId)?.doneDays).toBe(2)
    expect(aggregation.getWeek('2027-01-03').key).toBe('2026-12-28')

    expect(
      aggregation.getMonth('2026-12').habits.find((habit) => habit.habitId === habitId)?.doneDays
    ).toBe(1)
    expect(
      aggregation.getMonth('2027-01').habits.find((habit) => habit.habitId === habitId)?.doneDays
    ).toBe(1)
    expect(
      aggregation.getYear('2026').habits.find((habit) => habit.habitId === habitId)?.doneDays
    ).toBe(1)
    expect(
      aggregation.getYear('2027').habits.find((habit) => habit.habitId === habitId)?.doneDays
    ).toBe(1)
  })

  it('IT-NOTE-01 persists month notes independently and updates them', () => {
    aggregation.saveMonthNote({ month: '2026-12', text: '十二月总结' })
    expect(aggregation.saveMonthNote({ month: '2026-12', text: '更新后的总结' }).note).toBe(
      '更新后的总结'
    )
    aggregation.saveMonthNote({ month: '2027-01', text: '一月总结' })
    aggregation.saveWeekNote({ weekStart: '2026-12-31', text: '周总结' })

    expect(aggregation.getMonth('2026-12').note).toBe('更新后的总结')
    expect(aggregation.getMonth('2027-01').note).toBe('一月总结')

    reopen()
    expect(aggregation.getMonth('2026-12').note).toBe('更新后的总结')
    expect(() => aggregation.saveMonthNote({ month: '2026-13', text: '坏月份' })).toThrow(
      '月份参数无效'
    )
  })

  it('IT-GOALS-01 persists annual goals through add, edit and delete', () => {
    const goals = [
      { id: 'g1', text: '读完 12 本书' },
      { id: 'g2', text: '跑完 500 公里' }
    ]
    expect(aggregation.saveYearGoals({ year: '2026', goals }).goals).toEqual(goals)

    const edited = [
      { id: 'g1', text: '读完 24 本书' },
      { id: 'g3', text: '旅行两次' }
    ]
    expect(aggregation.saveYearGoals({ year: '2026', goals: edited }).goals).toEqual(edited)

    reopen()
    expect(aggregation.getYear('2026').goals).toEqual(edited)
    expect(() =>
      aggregation.saveYearGoals({
        year: '2026',
        goals: [
          { id: 'g1', text: '重复' },
          { id: 'g1', text: '重复' }
        ]
      })
    ).toThrow('年度目标编号重复')
    expect(() =>
      aggregation.saveYearGoals({ year: '2026', goals: [{ id: '', text: '空编号' }] })
    ).toThrow('年度目标参数无效')
  })

  it('IT-GOALS-02 keeps the annual summary independent from annual goals', () => {
    const goals = [{ id: 'g1', text: '坚持记录' }]
    expect(
      aggregation.saveYearSummary({ year: '2026', summary: '初稿' }).summary
    ).toBe('初稿')

    aggregation.saveYearGoals({ year: '2026', goals })
    const withSummary = aggregation.saveYearSummary({ year: '2026', summary: '终稿' })
    expect(withSummary.summary).toBe('终稿')
    expect(withSummary.goals).toEqual(goals)

    aggregation.saveYearGoals({ year: '2026', goals: [{ id: 'g2', text: '新目标' }] })
    reopen()
    const persisted = aggregation.getYear('2026')
    expect(persisted.summary).toBe('终稿')
    expect(persisted.goals).toEqual([{ id: 'g2', text: '新目标' }])
    expect(() =>
      aggregation.saveYearSummary({ year: '2026', summary: 42 as never })
    ).toThrow('年度总结参数无效')
  })
})
