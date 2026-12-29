import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  formatChineseDate,
  getMonthGrid,
  getWeekdayIndex,
  parseDateKey,
  shiftMonth,
  todayKey,
  toMonthKey
} from '../../../shared/date'
import { MonthNavigator } from '../components/PeriodPickers'

interface CalendarView {
  year: number
  month: number
}

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export function HomeCalendar() {
  const navigate = useNavigate()
  const [today] = useState(() => todayKey())
  const [view, setView] = useState<CalendarView>(() => {
    const parts = parseDateKey(today)
    const now = new Date()
    return parts
      ? { year: parts.year, month: parts.month }
      : { year: now.getFullYear(), month: now.getMonth() + 1 }
  })

  const weeks = getMonthGrid(view.year, view.month)
  const monthKey = toMonthKey(view.year, view.month)
  const todayLabel = formatChineseDate(today, getWeekdayIndex(today))
  const atFirstMonth = view.year === 1 && view.month === 1
  const atLastMonth = view.year === 9999 && view.month === 12

  const changeMonth = (delta: number) => {
    setView((current) => shiftMonth(current.year, current.month, delta))
  }

  return (
    <section className="page-surface" data-testid="home-page">
      <header className="page-heading">
        <div>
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
          <MonthNavigator
            year={view.year}
            month={view.month}
            testIdPrefix="calendar"
            onYearChange={(year) => setView((current) => ({ ...current, year }))}
            onMonthChange={(month) => setView((current) => ({ ...current, month }))}
            onYearDoubleClick={() =>
              navigate(`/year/${String(view.year).padStart(4, '0')}`)
            }
            onMonthDoubleClick={() => navigate(`/month/${monthKey}`)}
            onPrevious={() => changeMonth(-1)}
            onNext={() => changeMonth(1)}
            previousDisabled={atFirstMonth}
            nextDisabled={atLastMonth}
          />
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
