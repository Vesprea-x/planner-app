import { describe, expect, it } from 'vitest'
import { isDailyFlowerComplete, type HabitDayState } from '../../src/shared/daily'
import { getWeekDates } from '../../src/shared/date'
import {
  aggregateText,
  getPeriodBounds,
  isFullAttendance,
  isYearMonthFlower,
  weeklyTodoText
} from '../../src/shared/period'

function monthStates(overrides: Readonly<Record<number, HabitDayState>>, days = 31): {
  state: HabitDayState
}[] {
  return Array.from({ length: days }, (_, dayIndex) => ({
    state: overrides[dayIndex + 1] ?? 'done'
  }))
}

describe('M3 period boundaries and aggregate rules', () => {
  it('UT-DATE-03 returns canonical week, month, year and day bounds', () => {
    const daily = getPeriodBounds('daily', '2026-12-19')
    expect(daily).toMatchObject({
      key: '2026-12-19',
      startDate: '2026-12-19',
      endDate: '2026-12-19',
      totalDays: 1
    })

    const week = getPeriodBounds('weekly', '2026-12-31')
    expect(week).toMatchObject({
      key: '2026-12-28',
      startDate: '2026-12-28',
      endDate: '2027-01-03',
      totalDays: 7
    })

    expect(getPeriodBounds('monthly', '2024-02')).toMatchObject({
      startDate: '2024-02-01',
      endDate: '2024-02-29',
      totalDays: 29
    })
    expect(getPeriodBounds('monthly', '2026-04').totalDays).toBe(30)
    expect(getPeriodBounds('monthly', '2026-12').totalDays).toBe(31)
    expect(getPeriodBounds('yearly', '2024')).toMatchObject({
      startDate: '2024-01-01',
      endDate: '2024-12-31',
      totalDays: 366
    })
    expect(getPeriodBounds('yearly', '2026').totalDays).toBe(365)

    expect(() => getPeriodBounds('daily', '2026-02-30')).toThrow(RangeError)
    expect(() => getPeriodBounds('weekly', '2026-13-01')).toThrow(RangeError)
    expect(() => getPeriodBounds('monthly', '2026-13')).toThrow(RangeError)
    expect(() => getPeriodBounds('yearly', '26')).toThrow(RangeError)
  })

  it('UT-FLOWER-02 treats a completed or resting month day as satisfying a cell', () => {
    expect(isDailyFlowerComplete(monthStates({}, 31))).toBe(true)
    expect(isDailyFlowerComplete(monthStates({ 15: 'rest' }, 31))).toBe(true)
    expect(isDailyFlowerComplete(monthStates({ 31: 'todo' }, 31))).toBe(false)
    expect(isDailyFlowerComplete([])).toBe(false)
  })

  it('UT-FLOWER-03 requires at least one monthly habit and all of them to be full', () => {
    expect(isYearMonthFlower([])).toBe(false)
    expect(isYearMonthFlower([true, true])).toBe(true)
    expect(isYearMonthFlower([true])).toBe(true)
    expect(isYearMonthFlower([true, false])).toBe(false)
    expect(isYearMonthFlower([false])).toBe(false)
  })

  it('UT-FLOWER-04 uses done >= total - allowance for full attendance', () => {
    expect(isFullAttendance(7, 7, 0)).toBe(true)
    expect(isFullAttendance(6, 7, 1)).toBe(true)
    expect(isFullAttendance(5, 7, 1)).toBe(false)
    expect(isFullAttendance(29, 31, 2)).toBe(true)
    expect(isFullAttendance(28, 31, 2)).toBe(false)
    expect(isFullAttendance(364, 365, 0)).toBe(false)
    expect(isFullAttendance(364, 366, 2)).toBe(true)
    expect(isFullAttendance(0, 28, 0)).toBe(false)
    expect(isFullAttendance(3, 7, -1)).toBe(false)
    expect(isFullAttendance(3.5, 7, 1)).toBe(false)
  })

  it('UT-FLOWER-05 counts a rest day toward a weekly full-attendance flower', () => {
    const week: HabitDayState[] = ['done', 'done', 'done', 'done', 'done', 'done', 'rest']
    const satisfyingDays = week.filter((state) => state === 'done' || state === 'rest').length
    const doneDays = week.filter((state) => state === 'done').length

    expect(satisfyingDays).toBe(7)
    expect(isFullAttendance(satisfyingDays, 7, 0)).toBe(true)
    expect(isFullAttendance(doneDays, 7, 0)).toBe(false)
    expect(isFullAttendance(doneDays, 7, 1)).toBe(true)
    expect(satisfyingDays).toBeGreaterThanOrEqual(7 - 0)
  })

  it('UT-FLOWER-06 attributes a cross-month week to Monday and evaluates all seven real days', () => {
    const bounds = getPeriodBounds('weekly', '2027-01-01')
    const weekDates = getWeekDates('2027-01-01')

    expect(bounds).toMatchObject({
      key: '2026-12-28',
      startDate: '2026-12-28',
      endDate: '2027-01-03',
      totalDays: 7
    })
    expect(bounds.key.slice(0, 7)).toBe('2026-12')
    expect(weekDates).toHaveLength(7)
    expect(weekDates[0]).toBe('2026-12-28')
    expect(weekDates[6]).toBe('2027-01-03')
    expect(weekDates.filter((date) => date.startsWith('2027-01'))).toHaveLength(3)
    expect(isFullAttendance(4, bounds.totalDays, 0)).toBe(false)
    expect(isFullAttendance(6, bounds.totalDays, 1)).toBe(true)
  })

  it('UT-AGG-01 formats weekly, monthly and yearly aggregate text and the weekly to-do label', () => {
    expect(aggregateText('weekly', '读书', 5)).toBe('这一周 共读书 5 天')
    expect(aggregateText('monthly', '运动', 12)).toBe('这一月 共运动 12 天')
    expect(aggregateText('yearly', '喝水', 300)).toBe('这一年 共喝水 300 天')
    expect(weeklyTodoText('读书', 5)).toBe('本周读书 5 天')
  })
})
