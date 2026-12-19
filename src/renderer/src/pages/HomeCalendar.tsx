import { useState } from 'react'
import { Popover } from 'antd'
import { Link } from 'react-router-dom'
import {
  formatChineseDate,
  getMonthGrid,
  getWeekdayIndex,
  parseDateKey,
  shiftMonth,
  todayKey,
  toMonthKey
} from '../../../shared/date'

interface CalendarView {
  year: number
  month: number
}

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function buildYearOptions(viewYear: number, currentYear: number): number[] {
  const start = Math.max(1, Math.min(currentYear - 10, viewYear))
  const end = Math.min(9999, Math.max(currentYear + 10, viewYear))
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

export function HomeCalendar() {
  const [today] = useState(() => todayKey())
  const [view, setView] = useState<CalendarView>(() => {
    const parts = parseDateKey(today)
    const now = new Date()
    return parts
      ? { year: parts.year, month: parts.month }
      : { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const [pickerOpen, setPickerOpen] = useState(false)

  const todayParts = parseDateKey(today)
  const currentYear = todayParts?.year ?? view.year
  const weeks = getMonthGrid(view.year, view.month)
  const monthKey = toMonthKey(view.year, view.month)
  const todayLabel = formatChineseDate(today, getWeekdayIndex(today))
  const yearOptions = buildYearOptions(view.year, currentYear)
  const atFirstMonth = view.year === 1 && view.month === 1
  const atLastMonth = view.year === 9999 && view.month === 12

  const changeMonth = (delta: number) => {
    setView((current) => shiftMonth(current.year, current.month, delta))
  }

  const pickerContent = (
    <div className="calendar-picker" data-testid="calendar-picker">
      <label className="picker-field">
        <span>年份</span>
        <select
          data-testid="calendar-year-select"
          value={view.year}
          onChange={(event) => {
            const year = Number(event.target.value)
            setView((current) => ({ ...current, year }))
          }}
        >
          {yearOptions.map((year) => (
            <option key={year} value={year}>
              {year} 年
            </option>
          ))}
        </select>
      </label>
      <label className="picker-field">
        <span>月份</span>
        <select
          data-testid="calendar-month-select"
          value={view.month}
          onChange={(event) => {
            const month = Number(event.target.value)
            setView((current) => ({ ...current, month }))
          }}
        >
          {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
            <option key={month} value={month}>
              {month} 月
            </option>
          ))}
        </select>
      </label>
    </div>
  )

  return (
    <section className="page-surface" data-testid="home-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">首页 · 月历</p>
          <h2 className="page-title" data-testid="page-title">
            首页日历
          </h2>
          <p className="page-lead">今天 · {todayLabel}</p>
        </div>
        <span className="page-flower" aria-hidden="true">
          ✿
        </span>
      </header>

      <div className="calendar-panel">
        <div className="calendar-toolbar">
          <button
            type="button"
            className="calendar-nav-button"
            data-testid="calendar-prev"
            aria-label="上一月"
            disabled={atFirstMonth}
            onClick={() => changeMonth(-1)}
          >
            <span aria-hidden="true">‹</span>
            <span>上一月</span>
          </button>

          <div className="calendar-title-group">
            <Link
              className="calendar-title-link"
              data-testid="calendar-year"
              data-year={view.year}
              to={`/year/${String(view.year).padStart(4, '0')}`}
              aria-label={`打开 ${view.year} 年的年计划`}
            >
              <span>{view.year}</span>
              <small>年</small>
            </Link>
            <Link
              className="calendar-title-link"
              data-testid="calendar-month"
              data-month={view.month}
              to={`/month/${monthKey}`}
              aria-label={`打开 ${view.year} 年 ${view.month} 月的月计划`}
            >
              <span>{view.month}</span>
              <small>月</small>
            </Link>

            <Popover
              content={pickerContent}
              trigger="click"
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              placement="bottom"
              arrow={false}
              rootClassName="calendar-picker-popover"
            >
              <button
                type="button"
                className="calendar-picker-trigger"
                data-testid="calendar-picker-trigger"
                aria-label="选择年份和月份"
                title="选择年份和月份"
              >
                <span aria-hidden="true">▾</span>
              </button>
            </Popover>
          </div>

          <button
            type="button"
            className="calendar-nav-button calendar-nav-next"
            data-testid="calendar-next"
            aria-label="下一月"
            disabled={atLastMonth}
            onClick={() => changeMonth(1)}
          >
            <span>下一月</span>
            <span aria-hidden="true">›</span>
          </button>
        </div>

        <div className="calendar-weekdays">
          <div className="calendar-weekday-cells" aria-hidden="true">
            {WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <span className="calendar-weekday-jump" aria-hidden="true">
            周
          </span>
        </div>

        <div
          className="calendar-grid"
          data-testid="calendar-grid"
          aria-label={`${view.year} 年 ${view.month} 月月历`}
        >
          {weeks.map((week) => {
            const weekStart = week[0].dateKey
            return (
              <div
                key={weekStart}
                className="calendar-week-row"
                data-testid="calendar-week-row"
                data-week-start={weekStart}
              >
                <div className="calendar-week-days">
                  {week.map((day) => {
                    const isToday = day.dateKey === today
                    const classNames = ['calendar-day']
                    if (!day.inCurrentMonth) {
                      classNames.push('is-outside')
                    }
                    if (isToday) {
                      classNames.push('is-today')
                    }
                    return (
                      <Link
                        key={day.dateKey}
                        to={`/day/${day.dateKey}`}
                        className={classNames.join(' ')}
                        data-testid={`calendar-day-${day.dateKey}`}
                        data-date={day.dateKey}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={`${day.year} 年 ${day.month} 月 ${day.day} 日`}
                      >
                        <span className="calendar-day-number">{day.day}</span>
                      </Link>
                    )
                  })}
                </div>
                <Link
                  to={`/week/${weekStart}`}
                  className="calendar-week-link"
                  data-testid="week-link"
                  aria-label={`打开 ${weekStart} 这一周`}
                >
                  周
                </Link>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
