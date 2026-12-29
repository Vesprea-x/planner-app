import { useState } from 'react'
import { Popover } from 'antd'
import { addDays, getMonthGrid, parseDateKey, shiftMonth } from '../../../shared/date'

export function buildYearOptions(viewYear: number, currentYear = new Date().getFullYear()): number[] {
  const start = Math.max(1, Math.min(currentYear - 10, viewYear))
  const end = Math.min(9999, Math.max(currentYear + 10, viewYear))
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

function StepButton({
  direction,
  label,
  onClick,
  disabled,
  className,
  testId
}: {
  direction: 'previous' | 'next'
  label: string
  onClick?: () => void
  disabled?: boolean
  className?: string
  testId?: string
}) {
  return (
    <button
      type="button"
      className={`date-step-button${className ? ` ${className}` : ''}`}
      data-testid={testId}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <span aria-hidden="true">{direction === 'previous' ? '▲' : '▼'}</span>
    </button>
  )
}

function OptionGrid({
  type,
  value,
  prefix,
  onChange
}: {
  type: 'year' | 'month'
  value: number
  prefix: string
  onChange: (value: number) => void
}) {
  const options =
    type === 'year'
      ? buildYearOptions(value)
      : Array.from({ length: 12 }, (_, index) => index + 1)

  return (
    <div
      className={`calendar-picker date-option-grid${type === 'year' ? ' date-option-grid-years' : ''}`}
      data-testid={`${prefix}-picker`}
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={`date-option-button${option === value ? ' is-current' : ''}`}
          data-testid={`${prefix}-option-${option}`}
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {option}
          {type === 'year' ? ' 年' : ' 月'}
        </button>
      ))}
    </div>
  )
}

export function YearMonthControls({
  year,
  month,
  testIdPrefix,
  yearTestId,
  monthTestId,
  onYearChange,
  onMonthChange,
  onYearDoubleClick,
  onMonthDoubleClick
}: {
  year: number
  month: number
  testIdPrefix: string
  yearTestId?: string
  monthTestId?: string
  onYearChange: (year: number) => void
  onMonthChange: (month: number) => void
  onYearDoubleClick?: () => void
  onMonthDoubleClick?: () => void
}) {
  const [openPart, setOpenPart] = useState<'year' | 'month' | null>(null)

  return (
    <span className="date-picker-controls">
      <Popover
        trigger="click"
        placement="bottom"
        arrow={false}
        rootClassName="calendar-picker-popover"
        open={openPart === 'year'}
        onOpenChange={(open) =>
          setOpenPart((current) => (open ? 'year' : current === 'year' ? null : current))
        }
        content={
          <OptionGrid
            type="year"
            value={year}
            prefix={`${testIdPrefix}-year`}
            onChange={(nextYear) => {
              onYearChange(nextYear)
              setOpenPart(null)
            }}
          />
        }
      >
        <button
          type="button"
          className="date-picker-button"
          data-testid={yearTestId ?? `${testIdPrefix}-year`}
          data-year={year}
          aria-label={`${year} 年，选择年份`}
          onDoubleClick={onYearDoubleClick}
        >
          <span>{year}</span>
          <small>年</small>
        </button>
      </Popover>
      <Popover
        trigger="click"
        placement="bottom"
        arrow={false}
        rootClassName="calendar-picker-popover"
        open={openPart === 'month'}
        onOpenChange={(open) =>
          setOpenPart((current) => (open ? 'month' : current === 'month' ? null : current))
        }
        content={
          <OptionGrid
            type="month"
            value={month}
            prefix={`${testIdPrefix}-month`}
            onChange={(nextMonth) => {
              onMonthChange(nextMonth)
              setOpenPart(null)
            }}
          />
        }
      >
        <button
          type="button"
          className="date-picker-button"
          data-testid={monthTestId ?? `${testIdPrefix}-month`}
          data-month={month}
          aria-label={`${month} 月，选择月份`}
          onDoubleClick={onMonthDoubleClick}
        >
          <span>{month}</span>
          <small>月</small>
        </button>
      </Popover>
    </span>
  )
}

export function MonthNavigator({
  year,
  month,
  testIdPrefix,
  className,
  prevTestId,
  nextTestId,
  onYearChange,
  onMonthChange,
  onYearDoubleClick,
  onMonthDoubleClick,
  onPrevious,
  onNext,
  previousDisabled,
  nextDisabled
}: {
  year: number
  month: number
  testIdPrefix: string
  className?: string
  prevTestId?: string
  nextTestId?: string
  onYearChange: (year: number) => void
  onMonthChange: (month: number) => void
  onYearDoubleClick?: () => void
  onMonthDoubleClick?: () => void
  onPrevious: () => void
  onNext: () => void
  previousDisabled?: boolean
  nextDisabled?: boolean
}) {
  return (
    <div className={`date-navigator${className ? ` ${className}` : ''}`} data-testid={`${testIdPrefix}-navigator`}>
      <StepButton
        direction="previous"
        label="上个月"
        testId={prevTestId ?? `${testIdPrefix}-prev`}
        disabled={previousDisabled}
        onClick={onPrevious}
      />
      <YearMonthControls
        year={year}
        month={month}
        testIdPrefix={testIdPrefix}
        onYearChange={onYearChange}
        onMonthChange={onMonthChange}
        onYearDoubleClick={onYearDoubleClick}
        onMonthDoubleClick={onMonthDoubleClick}
      />
      <StepButton
        direction="next"
        label="下个月"
        testId={nextTestId ?? `${testIdPrefix}-next`}
        disabled={nextDisabled}
        onClick={onNext}
      />
    </div>
  )
}

export function WeekNavigator({
  weekStart,
  weekEnd,
  onChange,
  onPrevious,
  onNext
}: {
  weekStart: string
  weekEnd?: string
  onChange: (dateKey: string) => void
  onPrevious: () => void
  onNext: () => void
}) {
  const [openAnchor, setOpenAnchor] = useState<'start' | 'end' | null>(null)
  const startParts = parseDateKey(weekStart)
  const [view, setView] = useState(() => ({
    year: startParts?.year ?? new Date().getFullYear(),
    month: startParts?.month ?? new Date().getMonth() + 1
  }))

  function resetView(): void {
    const parts = parseDateKey(weekStart)
    if (parts) {
      setView({ year: parts.year, month: parts.month })
    }
  }

  const calendar = (
    <div className="calendar-picker date-calendar-panel" data-testid="week-picker">
      <div className="date-calendar-head">
        <StepButton
          direction="previous"
          label="上个月"
          testId="week-picker-prev"
          onClick={() => setView((current) => shiftMonth(current.year, current.month, -1))}
        />
        <span className="date-calendar-title">
          {view.year} 年 {view.month} 月
        </span>
        <StepButton
          direction="next"
          label="下个月"
          testId="week-picker-next"
          onClick={() => setView((current) => shiftMonth(current.year, current.month, 1))}
        />
      </div>
      <div className="date-calendar-weekdays" aria-hidden="true">
        {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="date-calendar-grid">
        {getMonthGrid(view.year, view.month)
          .flat()
          .map((day) => {
            const inWeek = day.dateKey >= weekStart && day.dateKey <= addDays(weekStart, 6)
            return (
              <button
                key={day.dateKey}
                type="button"
                className={`date-calendar-day${day.inCurrentMonth ? '' : ' is-outside'}${inWeek ? ' is-current-week' : ''}`}
                data-testid={`week-picker-day-${day.dateKey}`}
                aria-label={day.dateKey}
                onClick={() => {
                  onChange(day.dateKey)
                  setOpenAnchor(null)
                }}
              >
                {day.day}
              </button>
            )
          })}
      </div>
    </div>
  )

  return (
    <div className="period-facts-row week-facts-row">
      <StepButton
        direction="previous"
        label="上一周"
        testId="week-prev"
        onClick={onPrevious}
      />
      <dl className="period-facts week-facts">
        <div>
          <dt>周一</dt>
          <dd>
            <Popover
              trigger="click"
              placement="bottom"
              arrow={false}
              rootClassName="calendar-picker-popover"
              open={openAnchor === 'start'}
              onOpenChange={(nextOpen) => {
                setOpenAnchor((current) => (nextOpen ? 'start' : current === 'start' ? null : current))
                if (nextOpen) {
                  resetView()
                }
              }}
              content={calendar}
            >
              <button
                type="button"
                className="date-picker-button week-date-button"
                data-testid="week-start"
                aria-label={`${weekStart}，选择周`}
              >
                {weekStart}
              </button>
            </Popover>
          </dd>
        </div>
        <div>
          <dt>周日</dt>
          <dd>
            <Popover
              trigger="click"
              placement="bottom"
              arrow={false}
              rootClassName="calendar-picker-popover"
              open={openAnchor === 'end'}
              onOpenChange={(nextOpen) => {
                setOpenAnchor((current) => (nextOpen ? 'end' : current === 'end' ? null : current))
                if (nextOpen) {
                  resetView()
                }
              }}
              content={calendar}
            >
              <button
                type="button"
                className="date-picker-button week-date-button"
                data-testid="week-end"
                aria-label={`${weekEnd ?? addDays(weekStart, 6)}，选择周`}
              >
                {weekEnd ?? addDays(weekStart, 6)}
              </button>
            </Popover>
          </dd>
        </div>
      </dl>
      <StepButton direction="next" label="下一周" testId="week-next" onClick={onNext} />
    </div>
  )
}

export function YearNavigator({
  year,
  onChange,
  onPrevious,
  onNext
}: {
  year: number
  onChange: (year: number) => void
  onPrevious: () => void
  onNext: () => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="period-facts-row year-facts-row">
      <StepButton direction="previous" label="上一年" testId="year-prev" onClick={onPrevious} />
      <dl className="period-facts year-facts">
        <div>
          <dt>年份</dt>
          <dd>
            <Popover
              trigger="click"
              placement="bottom"
              arrow={false}
              rootClassName="calendar-picker-popover"
              open={open}
              onOpenChange={setOpen}
              content={
                <OptionGrid
                  type="year"
                  value={year}
                  prefix="year-key"
                  onChange={(nextYear) => {
                    onChange(nextYear)
                    setOpen(false)
                  }}
                />
              }
            >
              <button
                type="button"
                className="date-picker-button week-date-button"
                data-testid="year-key"
                aria-label={`${year} 年，选择年份`}
              >
                {year}
              </button>
            </Popover>
          </dd>
        </div>
      </dl>
      <StepButton direction="next" label="下一年" testId="year-next" onClick={onNext} />
    </div>
  )
}
