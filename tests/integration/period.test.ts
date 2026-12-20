import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AggregationService } from '../../src/main/services/aggregation-service'
import { DailyService } from '../../src/main/services/daily-service'
import { HabitService } from '../../src/main/services/habit-service'
import type { HabitRestAllowance } from '../../src/shared/habits'
import type { PlannerScope } from '../../src/shared/presets'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

const ZERO_ALLOWANCE: HabitRestAllowance = { daily: 0, weekly: 0, monthly: 0, yearly: 0 }

describe('M3 period progress, notes and yearly goals', () => {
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

  function setCount(
    habitId: number,
    period: 'weekly' | 'monthly' | 'yearly',
    periodKey: string,
    count: number
  ): void {
    aggregation.setHabitPeriodCount({ habitId, period, periodKey, count })
  }

  function clearSeedHabits(): void {
    for (const habit of habits.getOverview().habits) {
      habits.deleteHabit(habit.id)
    }
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    habits = new HabitService(handle.connection)
    aggregation = new AggregationService(handle.connection)
    daily = new DailyService(handle.connection)
    clearSeedHabits()
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-AGG-01 builds weekly habit progress, plan rows and week notes', () => {
    const habitId = createHabit('阅读', ['weekly'], { weekly: 3 })
    setCount(habitId, 'weekly', '2027-01-08', 2)

    let week = aggregation.getWeek('2027-01-08')
    expect(week).toMatchObject({
      period: 'weekly',
      key: '2027-01-04',
      weekStart: '2027-01-04',
      weekEnd: '2027-01-10',
      totalDays: 7
    })
    expect(week.habits).toEqual([
      {
        habitId,
        name: '阅读',
        scope: ['weekly', 'monthly', 'yearly'],
        period: 'weekly',
        count: 2,
        target: 3,
        isFull: false
      }
    ])
    expect(week.periodFlower).toBe(false)

    setCount(habitId, 'weekly', '2027-01-07', 3)
    week = aggregation.getWeek('2027-01-08')
    expect(week.habits[0]).toMatchObject({ count: 3, target: 3, isFull: true })
    expect(week.periodFlower).toBe(true)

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

  it('IT-AGG-02 builds monthly habit progress and reflects its completion', () => {
    const habitId = createHabit('跑步', ['monthly'], { monthly: 2 })
    setCount(habitId, 'monthly', '2027-01', 2)

    const month = aggregation.getMonth('2027-01')
    expect(month).toMatchObject({
      period: 'monthly',
      key: '2027-01',
      monthKey: '2027-01',
      year: 2027,
      month: 1,
      totalDays: 31
    })
    expect(month.habits).toEqual([
      {
        habitId,
        name: '跑步',
        scope: ['monthly', 'yearly'],
        period: 'monthly',
        count: 2,
        target: 2,
        isFull: true
      }
    ])
    expect(month.periodFlower).toBe(true)
  })

  it('IT-AGG-03 keeps daily check-ins and period check-ins independent', () => {
    const habitId = createHabit('背单词', ['daily'], {
      weekly: 2,
      monthly: 2,
      yearly: 2
    })
    const date = '2027-02-03'

    daily.setHabitState({ habitId, date, state: 'done' })
    expect(aggregation.getWeek(date).habits[0]).toMatchObject({ count: 0, target: 2, isFull: false })
    expect(aggregation.getMonth('2027-02').habits[0]).toMatchObject({
      count: 0,
      target: 2,
      isFull: false
    })
    expect(aggregation.getYear('2027').habits[0]).toMatchObject({
      count: 0,
      target: 2,
      isFull: false
    })

    setCount(habitId, 'weekly', date, 1)
    expect(aggregation.getWeek(date).habits[0]).toMatchObject({ count: 1, target: 2, isFull: false })
    expect(daily.getDay(date).habits[0]?.state).toBe('done')
  })

  it('IT-AGG-04 requires every monthly habit target before showing period flowers', () => {
    const firstId = createHabit('阅读', ['monthly'], { monthly: 2 })
    const secondId = createHabit('不达标', ['monthly'], { monthly: 1 })
    setCount(firstId, 'monthly', '2027-01', 2)

    let month = aggregation.getMonth('2027-01')
    expect(month.periodFlower).toBe(false)
    expect(aggregation.getYear('2027').months.find((item) => item.month === 1)?.flower).toBe(false)

    setCount(secondId, 'monthly', '2027-01', 1)
    month = aggregation.getMonth('2027-01')
    expect(month.habits.every((habit) => habit.isFull)).toBe(true)
    expect(month.periodFlower).toBe(true)
    expect(aggregation.getYear('2027').months.find((item) => item.month === 1)?.flower).toBe(true)
    expect(aggregation.getYear('2027').months.find((item) => item.month === 2)?.flower).toBe(false)
  })

  it('IT-AGG-05 validates period check-ins and rejects habits outside a period', () => {
    const weeklyId = createHabit('拉伸', ['weekly'], { weekly: 2 })
    const yearlyId = createHabit('年度目标', ['yearly'], { yearly: 1 })

    expect(() => setCount(yearlyId, 'monthly', '2027-03', 0)).toThrow('该习惯不在当前周期范围内')
    expect(() => setCount(weeklyId, 'weekly', '2027-03-01', 3)).toThrow('打卡次数不能超过目标次数')
    expect(() =>
      aggregation.setHabitPeriodCount({
        habitId: weeklyId,
        period: 'weekly',
        periodKey: 'not-a-date',
        count: 1
      })
    ).toThrow('日期参数无效')

    setCount(weeklyId, 'weekly', '2027-03-01', 2)
    expect(aggregation.getWeek('2027-03-01').habits[0]).toMatchObject({
      count: 2,
      target: 2,
      isFull: true
    })
  })

  it('IT-AGG-06 normalizes week keys and isolates check-ins between weeks', () => {
    const habitId = createHabit('拉伸', ['weekly'], { weekly: 2 })
    setCount(habitId, 'weekly', '2027-01-01', 1)

    const week = aggregation.getWeek('2027-01-01')
    expect(week).toMatchObject({
      key: '2026-12-28',
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
      totalDays: 7
    })
    expect(week.habits[0]?.count).toBe(1)
    expect(aggregation.getWeek('2027-01-03').habits[0]?.count).toBe(1)
    expect(aggregation.getWeek('2027-01-04').habits[0]?.count).toBe(0)
  })

  it('IT-SCOPE-02 exposes habits only in periods allowed by upward scope', () => {
    createHabit('每日习惯', ['daily'])
    createHabit('每周习惯', ['weekly'])
    createHabit('每月习惯', ['monthly'])
    createHabit('每年习惯', ['yearly'])

    const names = (items: readonly { name: string }[]): string[] => items.map((item) => item.name)
    expect(names(daily.getDay('2027-02-03').habits)).toEqual(['每日习惯'])
    expect(names(aggregation.getWeek('2027-02-03').habits)).toEqual(['每日习惯', '每周习惯'])
    expect(names(aggregation.getMonth('2027-02').habits)).toEqual(['每日习惯', '每周习惯', '每月习惯'])
    expect(names(aggregation.getYear('2027').habits)).toEqual([
      '每日习惯',
      '每周习惯',
      '每月习惯',
      '每年习惯'
    ])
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
    expect(aggregation.saveYearSummary({ year: '2026', summary: '初稿' }).summary).toBe('初稿')

    aggregation.saveYearGoals({ year: '2026', goals })
    const withSummary = aggregation.saveYearSummary({ year: '2026', summary: '终稿' })
    expect(withSummary.summary).toBe('终稿')
    expect(withSummary.goals).toEqual(goals)

    aggregation.saveYearGoals({ year: '2026', goals: [{ id: 'g2', text: '新目标' }] })
    reopen()
    const persisted = aggregation.getYear('2026')
    expect(persisted.summary).toBe('终稿')
    expect(persisted.goals).toEqual([{ id: 'g2', text: '新目标' }])
    expect(() => aggregation.saveYearSummary({ year: '2026', summary: 42 as never })).toThrow(
      '年度总结参数无效'
    )
  })
})
