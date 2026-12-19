import { describe, expect, it } from 'vitest'
import {
  addDays,
  currentMonthKey,
  daysInMonth,
  formatChineseDate,
  getMonthGrid,
  getWeekDates,
  getWeekStart,
  getWeekdayIndex,
  isLeapYear,
  isValidDateKey,
  isValidMonthKey,
  isValidYearKey,
  parseDateKey,
  parseMonthKey,
  parseYearKey,
  resolveDayParam,
  resolveMonthParam,
  resolveWeekParam,
  resolveYearParam,
  shiftMonth,
  toDateKey,
  toMonthKey,
  todayKey
} from '../../src/shared/date'

const FIXED_NOW = new Date(2026, 11, 19, 12, 0, 0, 0)

describe('M1 shared calendar dates', () => {
  it('UT-CAL-01 builds Monday-first grids with complete months and adjacent-day padding', () => {
    const cases = [
      { year: 2026, month: 12, weeks: 5, first: '2026-11-30', last: '2027-01-03' },
      { year: 2024, month: 2, weeks: 5, first: '2024-01-29', last: '2024-03-03' },
      { year: 2027, month: 2, weeks: 4, first: '2027-02-01', last: '2027-02-28' },
      { year: 2026, month: 8, weeks: 6, first: '2026-07-27', last: '2026-09-06' }
    ]

    for (const sample of cases) {
      const weeks = getMonthGrid(sample.year, sample.month)
      const days = weeks.flat()

      expect(weeks).toHaveLength(sample.weeks)
      expect(weeks.every((week) => week.length === 7)).toBe(true)
      expect(days).toHaveLength(sample.weeks * 7)
      expect(days[0].dateKey).toBe(sample.first)
      expect(days[days.length - 1].dateKey).toBe(sample.last)

      for (const week of weeks) {
        expect(getWeekdayIndex(week[0].dateKey)).toBe(0)
        expect(getWeekdayIndex(week[6].dateKey)).toBe(6)
      }
      for (let index = 1; index < days.length; index += 1) {
        expect(days[index].dateKey).toBe(addDays(days[index - 1].dateKey, 1))
      }

      const inMonth = days.filter((day) => day.inCurrentMonth)
      expect(inMonth).toHaveLength(daysInMonth(sample.year, sample.month))
      expect(inMonth[0]).toMatchObject({ year: sample.year, month: sample.month, day: 1 })
      expect(inMonth[inMonth.length - 1].day).toBe(daysInMonth(sample.year, sample.month))
      expect(
        days
          .filter((day) => !day.inCurrentMonth)
          .every((day) => day.year !== sample.year || day.month !== sample.month)
      ).toBe(true)
    }
  })

  it('UT-DATE-01 shifts months across years and validates date keys without timezone drift', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 })
    expect(shiftMonth(2024, 2, 12)).toEqual({ year: 2025, month: 2 })
    expect(shiftMonth(2026, 3, -3)).toEqual({ year: 2025, month: 12 })
    expect(() => shiftMonth(1, 1, -1)).toThrow(RangeError)
    expect(() => shiftMonth(9999, 12, 1)).toThrow(RangeError)

    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(() => daysInMonth(2026, 0)).toThrow(RangeError)
    expect(() => daysInMonth(2026, 13)).toThrow(RangeError)

    expect(parseDateKey('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 })
    expect(parseDateKey('2023-02-29')).toBeNull()
    expect(parseDateKey('2026-04-31')).toBeNull()
    expect(parseDateKey('2026-00-10')).toBeNull()
    expect(parseDateKey('2026-1-1')).toBeNull()
    expect(isValidDateKey('2026-12-19')).toBe(true)
    expect(isValidDateKey('2026-12-32')).toBe(false)

    expect(parseMonthKey('2026-12')).toEqual({ year: 2026, month: 12 })
    expect(parseMonthKey('2026-13')).toBeNull()
    expect(isValidMonthKey('2024-02')).toBe(true)
    expect(isValidMonthKey('2024-2')).toBe(false)
    expect(parseYearKey('0001')).toBe(1)
    expect(parseYearKey('2026')).toBe(2026)
    expect(parseYearKey('0000')).toBeNull()
    expect(isValidYearKey('9999')).toBe(true)
    expect(isValidYearKey('10000')).toBe(false)

    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError)

    expect(toDateKey(new Date(2026, 11, 19, 12, 0, 0, 0))).toBe('2026-12-19')
    expect(todayKey(FIXED_NOW)).toBe('2026-12-19')
    expect(currentMonthKey(FIXED_NOW)).toBe('2026-12')
    expect(toMonthKey(2026, 12)).toBe('2026-12')
    expect(getWeekdayIndex('2026-12-19')).toBe(5)
    expect(formatChineseDate('2026-12-19', 5)).toBe('2026 年 12 月 19 日 · 周六')
  })

  it('UT-DATE-02 resolves route params and derives ISO weeks starting on Monday', () => {
    expect(getWeekStart('2025-12-31')).toBe('2025-12-29')
    expect(getWeekStart('2026-12-20')).toBe('2026-12-14')
    expect(getWeekDates('2026-01-01')).toEqual([
      '2025-12-29',
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04'
    ])

    expect(resolveDayParam('2024-02-29', FIXED_NOW)).toBe('2024-02-29')
    expect(resolveDayParam('2026-02-30', FIXED_NOW)).toBe('2026-12-19')
    expect(resolveDayParam(undefined, FIXED_NOW)).toBe('2026-12-19')

    expect(resolveWeekParam('2025-12-31', FIXED_NOW)).toBe('2025-12-31')
    expect(resolveWeekParam('2025-22-31', FIXED_NOW)).toBe('2026-12-19')
    expect(resolveWeekParam(undefined, FIXED_NOW)).toBe('2026-12-19')

    expect(resolveMonthParam('2024-02', FIXED_NOW)).toBe('2024-02')
    expect(resolveMonthParam('2024-13', FIXED_NOW)).toBe('2026-12')
    expect(resolveMonthParam(undefined, FIXED_NOW)).toBe('2026-12')

    expect(resolveYearParam('2025', FIXED_NOW)).toBe('2025')
    expect(resolveYearParam('0000', FIXED_NOW)).toBe('2026')
    expect(resolveYearParam(undefined, FIXED_NOW)).toBe('2026')
  })
})
