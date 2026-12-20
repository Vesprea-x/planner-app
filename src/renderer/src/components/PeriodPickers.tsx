import { useState } from 'react'
import { Popover } from 'antd'

export function buildYearOptions(viewYear: number, currentYear = new Date().getFullYear()): number[] {
  const start = Math.max(1, Math.min(currentYear - 10, viewYear))
  const end = Math.min(9999, Math.max(currentYear + 10, viewYear))
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

export function MonthYearPicker({
  year,
  month,
  testIdPrefix,
  onChange,
  showValue = false,
  valueTestId
}: {
  year: number
  month: number
  testIdPrefix: string
  onChange: (year: number, month: number) => void
  showValue?: boolean
  valueTestId?: string
}) {
  const [open, setOpen] = useState(false)
  const currentYear = new Date().getFullYear()
  const yearOptions = buildYearOptions(year, currentYear)
  const label = '选择年份和月份'
  const value = `${year}-${String(month).padStart(2, '0')}`

  return (
    <Popover
      content={
        <div className="calendar-picker" data-testid={`${testIdPrefix}-picker`}>
          <label className="picker-field">
            <span>年份</span>
            <select
              data-testid={`${testIdPrefix}-year-select`}
              value={year}
              onChange={(event) => onChange(Number(event.target.value), month)}
            >
              {yearOptions.map((option) => (
                <option key={option} value={option}>
                  {option} 年
                </option>
              ))}
            </select>
          </label>
          <label className="picker-field">
            <span>月份</span>
            <select
              data-testid={`${testIdPrefix}-month-select`}
              value={month}
              onChange={(event) => onChange(year, Number(event.target.value))}
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map((option) => (
                <option key={option} value={option}>
                  {option} 月
                </option>
              ))}
            </select>
          </label>
        </div>
      }
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottom"
      arrow={false}
      rootClassName="calendar-picker-popover"
    >
      <button
        type="button"
        className={`calendar-picker-trigger${showValue ? ' calendar-picker-trigger-value' : ''}`}
        data-testid={`${testIdPrefix}-picker-trigger`}
        aria-label={label}
        title={label}
      >
        {showValue ? (
          <>
            <span data-testid={valueTestId}>{value}</span>
            <span className="calendar-picker-trigger-caret" aria-hidden="true">▾</span>
          </>
        ) : (
          <span aria-hidden="true">▾</span>
        )}
      </button>
    </Popover>
  )
}

export function WeekPicker({
  value,
  onChange,
  testIdPrefix = 'week'
}: {
  value: string
  onChange: (dateKey: string) => void
  testIdPrefix?: string
}) {
  const [open, setOpen] = useState(false)
  const label = '选择周'

  return (
    <Popover
      content={
        <div className="calendar-picker" data-testid={`${testIdPrefix}-picker`}>
          <label className="picker-field">
            <span>选择一周（任意一天）</span>
            <input
              type="date"
              className="picker-date-input"
              data-testid={`${testIdPrefix}-picker-input`}
              value={value}
              onChange={(event) => {
                if (event.target.value) {
                  onChange(event.target.value)
                  setOpen(false)
                }
              }}
            />
          </label>
        </div>
      }
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottom"
      arrow={false}
      rootClassName="calendar-picker-popover"
    >
      <button
        type="button"
        className="calendar-picker-trigger"
        data-testid={`${testIdPrefix}-picker-trigger`}
        aria-label={label}
        title={label}
      >
        <span aria-hidden="true">▾</span>
      </button>
    </Popover>
  )
}

export function YearPicker({
  value,
  onChange,
  testIdPrefix = 'year'
}: {
  value: number
  onChange: (year: number) => void
  testIdPrefix?: string
}) {
  const [open, setOpen] = useState(false)
  const currentYear = new Date().getFullYear()
  const yearOptions = buildYearOptions(value, currentYear)
  const label = '选择年份'

  return (
    <Popover
      content={
        <div className="calendar-picker" data-testid={`${testIdPrefix}-picker`}>
          <label className="picker-field">
            <span>年份</span>
            <select
              data-testid={`${testIdPrefix}-picker-select`}
              value={value}
              onChange={(event) => {
                onChange(Number(event.target.value))
                setOpen(false)
              }}
            >
              {yearOptions.map((option) => (
                <option key={option} value={option}>
                  {option} 年
                </option>
              ))}
            </select>
          </label>
        </div>
      }
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottom"
      arrow={false}
      rootClassName="calendar-picker-popover"
    >
      <button
        type="button"
        className="calendar-picker-trigger"
        data-testid={`${testIdPrefix}-picker-trigger`}
        aria-label={label}
        title={label}
      >
        <span aria-hidden="true">▾</span>
      </button>
    </Popover>
  )
}
