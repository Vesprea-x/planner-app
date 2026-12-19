export interface DateParts {
  year: number
  month: number
  day: number
}

export interface MonthParts {
  year: number
  month: number
}

export interface CalendarDay extends DateParts {
  dateKey: string
  inCurrentMonth: boolean
}

export type CalendarWeek = CalendarDay[]

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})$/
const YEAR_KEY_PATTERN = /^\d{4}$/

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function assertYear(year: number): void {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new RangeError(`Invalid year: ${year}`)
  }
}

function assertMonth(month: number): void {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Invalid month: ${month}`)
  }
}

export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

export function daysInMonth(year: number, month: number): number {
  assertYear(year)
  assertMonth(month)

  if (month === 2) {
    return isLeapYear(year) ? 29 : 28
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30
  }
  return 31
}

function createLocalDate(year: number, month: number, day: number): Date {
  const date = new Date(2000, 0, 1, 12, 0, 0, 0)
  date.setFullYear(year, month - 1, day)
  return date
}

export function toDateKey(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function toMonthKey(year: number, month: number): string {
  assertYear(year)
  assertMonth(month)
  return `${pad(year, 4)}-${pad(month)}`
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now)
}

export function currentMonthKey(now: Date = new Date()): string {
  return toMonthKey(now.getFullYear(), now.getMonth() + 1)
}

export function parseDateKey(value: string): DateParts | null {
  const match = DATE_KEY_PATTERN.exec(value)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (year < 1 || month < 1 || month > 12) {
    return null
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    return null
  }
  return { year, month, day }
}

export function isValidDateKey(value: string): boolean {
  return parseDateKey(value) !== null
}

export function parseMonthKey(value: string): MonthParts | null {
  const match = MONTH_KEY_PATTERN.exec(value)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  if (year < 1 || month < 1 || month > 12) {
    return null
  }
  return { year, month }
}

export function isValidMonthKey(value: string): boolean {
  return parseMonthKey(value) !== null
}

export function parseYearKey(value: string): number | null {
  if (!YEAR_KEY_PATTERN.test(value)) {
    return null
  }
  const year = Number(value)
  return year >= 1 && year <= 9999 ? year : null
}

export function isValidYearKey(value: string): boolean {
  return parseYearKey(value) !== null
}

function requireDateParts(dateKey: string): DateParts {
  const parts = parseDateKey(dateKey)
  if (!parts) {
    throw new RangeError(`Invalid date key: ${dateKey}`)
  }
  return parts
}

export function addDays(dateKey: string, delta: number): string {
  const parts = requireDateParts(dateKey)
  const date = createLocalDate(parts.year, parts.month, parts.day)
  date.setDate(date.getDate() + delta)
  return toDateKey(date)
}

export function getWeekdayIndex(dateKey: string): number {
  const parts = requireDateParts(dateKey)
  const date = createLocalDate(parts.year, parts.month, parts.day)
  return (date.getDay() + 6) % 7
}

/**
 * Returns the Monday of the week containing the supplied calendar date.
 */
export function getWeekStart(dateKey: string): string {
  return addDays(dateKey, -getWeekdayIndex(dateKey))
}

/**
 * Returns Monday through Sunday for the week containing the supplied date.
 */
export function getWeekDates(dateKey: string): string[] {
  const monday = getWeekStart(dateKey)
  return Array.from({ length: 7 }, (_, offset) => addDays(monday, offset))
}

export function shiftMonth(year: number, month: number, delta: number): MonthParts {
  assertYear(year)
  assertMonth(month)
  if (!Number.isInteger(delta)) {
    throw new RangeError(`Invalid month delta: ${delta}`)
  }

  const monthIndex = year * 12 + (month - 1) + delta
  const nextYear = Math.floor(monthIndex / 12)
  if (nextYear < 1 || nextYear > 9999) {
    throw new RangeError('Month shift is outside the supported year range')
  }
  const nextMonth = ((monthIndex % 12) + 12) % 12 + 1
  return { year: nextYear, month: nextMonth }
}

/**
 * Builds complete Monday-to-Sunday weeks covering the requested month. Leading
 * and trailing dates belong to adjacent months and are marked accordingly.
 */
export function getMonthGrid(year: number, month: number): CalendarWeek[] {
  assertYear(year)
  assertMonth(month)

  const firstDateKey = `${pad(year, 4)}-${pad(month)}-01`
  const leadingDays = getWeekdayIndex(firstDateKey)
  const totalCells = leadingDays + daysInMonth(year, month)
  const weekCount = Math.ceil(totalCells / 7)
  const gridStart = addDays(firstDateKey, -leadingDays)

  const weeks: CalendarWeek[] = []
  for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
    const week: CalendarWeek = []
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const dateKey = addDays(gridStart, weekIndex * 7 + dayIndex)
      const parts = requireDateParts(dateKey)
      week.push({
        ...parts,
        dateKey,
        inCurrentMonth: parts.year === year && parts.month === month
      })
    }
    weeks.push(week)
  }
  return weeks
}

export function resolveDayParam(value: string | undefined, now: Date = new Date()): string {
  return value && isValidDateKey(value) ? value : todayKey(now)
}

export function resolveWeekParam(value: string | undefined, now: Date = new Date()): string {
  return value && isValidDateKey(value) ? value : todayKey(now)
}

export function resolveMonthParam(value: string | undefined, now: Date = new Date()): string {
  return value && isValidMonthKey(value) ? value : currentMonthKey(now)
}

export function resolveYearParam(value: string | undefined, now: Date = new Date()): string {
  return value && isValidYearKey(value) ? value : String(now.getFullYear())
}

export function formatChineseDate(value: string, weekdayIndex: number): string {
  const parts = requireDateParts(value)
  const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  return `${parts.year} 年 ${parts.month} 月 ${parts.day} 日 · ${weekdays[weekdayIndex]}`
}
