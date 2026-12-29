import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  DAILY_STATUS_GROUPS,
  DAILY_TIMELINE_HOURS,
  type DailyHabit,
  type DailyPageData,
  type DailyStatusKey,
  type HabitDayState,
  type TimelineNote
} from '../../../shared/daily'
import {
  addDays,
  getMonthGrid,
  getWeekdayIndex,
  parseDateKey,
  resolveDayParam,
  shiftMonth
} from '../../../shared/date'
import type { IpcResult } from '../../../shared/ipc'
import { useDebouncedSave } from '../hooks/useDebouncedSave'
import { NotebookQuickInput } from '../components/NotebookQuickInput'
import { MonthNavigator } from '../components/PeriodPickers'
import { PlanTaskList } from '../components/PlanTaskList'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
const MINI_WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const

function timelineTextsFromNotes(notes: readonly TimelineNote[]): string[] {
  const texts = Array.from({ length: 24 }, () => '')
  for (const note of notes) {
    if (Number.isInteger(note.hour) && note.hour >= 0 && note.hour < 24) {
      texts[note.hour] = note.text
    }
  }
  return texts
}

function timelineNotesFromTexts(texts: readonly string[]): TimelineNote[] {
  return texts
    .map((text, hour) => ({ hour, text }))
    .filter((note) => note.text.trim() !== '')
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : '未知错误'
}

function SaveStatus({
  testId,
  state
}: {
  testId: string
  state: {
    status: 'idle' | 'pending' | 'saving' | 'saved' | 'error'
    error?: string
  }
}) {
  return (
    <span
      className="save-status sr-only"
      data-testid={testId}
      data-status={state.status}
      aria-hidden="true"
    />
  )
}

function DailyMiniCalendar({ date }: { date: string }) {
  const parts = parseDateKey(date)
  const [view, setView] = useState(() => {
    const initial = parseDateKey(date)
    if (initial) {
      return { year: initial.year, month: initial.month }
    }
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })

  useEffect(() => {
    const current = parseDateKey(date)
    if (current) {
      setView({ year: current.year, month: current.month })
    }
  }, [date])

  if (!parts) {
    return null
  }

  const weeks = getMonthGrid(view.year, view.month)

  return (
    <section className="daily-panel daily-mini-calendar" data-testid="daily-mini-calendar">
      <header className="mini-calendar-head">
        <div className="mini-calendar-head-main">
          <div className="mini-calendar-head-topline">
            <p className="panel-kicker">今日坐标</p>
            <span className="mini-calendar-selected" data-testid="mini-calendar-selected">
              {date}
            </span>
          </div>
          <div className="mini-calendar-heading">
            <MonthNavigator
              year={view.year}
              month={view.month}
              testIdPrefix="day-calendar"
              className="mini-calendar-navigator"
              onYearChange={(year) => setView((current) => ({ ...current, year }))}
              onMonthChange={(month) => setView((current) => ({ ...current, month }))}
              onPrevious={() =>
                setView((current) => shiftMonth(current.year, current.month, -1))
              }
              onNext={() => setView((current) => shiftMonth(current.year, current.month, 1))}
            />
          </div>
        </div>
      </header>

      <div className="mini-calendar-weekdays" aria-hidden="true">
        {MINI_WEEKDAY_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="mini-calendar-grid" role="grid" aria-label={`${view.year} 年 ${view.month} 月`}>
        {weeks.flat().map((day) => (
          <Link
            key={day.dateKey}
            to={`/day/${day.dateKey}`}
            role="gridcell"
            className={`mini-calendar-day${day.inCurrentMonth ? '' : ' is-outside'}${
              day.dateKey === date ? ' is-selected' : ''
            }`}
            data-testid={`mini-calendar-day-${day.dateKey}`}
            aria-current={day.dateKey === date ? 'date' : undefined}
            aria-label={day.dateKey}
          >
            {day.day}
          </Link>
        ))}
      </div>
    </section>
  )
}

function HabitRow({
  habit,
  disabled,
  onStateChange,
  onFocusToggle
}: {
  habit: DailyHabit
  disabled: boolean
  onStateChange: (habit: DailyHabit, state: HabitDayState) => void
  onFocusToggle: (habit: DailyHabit) => void
}) {
  return (
    <li
      className={`daily-habit-row is-${habit.state}`}
      data-testid={`habit-row-${habit.id}`}
      data-habit-id={habit.id}
      data-habit-name={habit.name}
      data-state={habit.state}
    >
      <label className="habit-main">
        <input
          type="checkbox"
          className="habit-checkbox"
          data-testid={`habit-checkbox-${habit.id}`}
          aria-label={`${habit.name} 完成`}
          checked={habit.state === 'done'}
          disabled={disabled}
          onChange={() => onStateChange(habit, habit.state === 'done' ? 'todo' : 'done')}
        />
        {habit.isFocus && (
          <span
            className="habit-focus-mark"
            data-testid={`habit-focus-mark-${habit.id}`}
            aria-hidden="true"
          >
            *
          </span>
        )}
        <span className="habit-name" data-testid={`habit-name-${habit.id}`}>
          {habit.name}
        </span>
      </label>

      <button
        type="button"
        className={`habit-icon-button habit-focus-button${habit.isFocus ? ' is-active' : ''}`}
        data-testid={`habit-focus-${habit.id}`}
        aria-label={habit.isFocus ? `取消${habit.name}重点` : `将${habit.name}标为重点`}
        aria-pressed={habit.isFocus}
        title={habit.isFocus ? '取消重点' : '标为重点'}
        disabled={disabled}
        onClick={() => onFocusToggle(habit)}
      >
        {habit.isFocus ? '★' : '☆'}
      </button>

      {habit.state !== 'todo' && (
        <span
          className="habit-flower"
          data-testid={`habit-flower-${habit.id}`}
          aria-label={habit.state === 'rest' ? '休息打卡' : '完成打卡'}
          title={habit.state === 'rest' ? '休息打卡' : '完成打卡'}
        >
          🌸
        </span>
      )}

      <button
        type="button"
        className={`habit-icon-button habit-rest-button${habit.state === 'rest' ? ' is-active' : ''}`}
        data-testid={`habit-rest-${habit.id}`}
        aria-label={habit.state === 'rest' ? `取消${habit.name}休息` : `将${habit.name}标记为休息`}
        aria-pressed={habit.state === 'rest'}
        title={habit.state === 'rest' ? '取消休息' : '标记休息'}
        disabled={disabled}
        onClick={() => onStateChange(habit, habit.state === 'rest' ? 'todo' : 'rest')}
      >
        休
      </button>
    </li>
  )
}

function DailyBoard({ date }: { date: string }) {
  const [day, setDay] = useState<DailyPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [freeNotes, setFreeNotes] = useState('')
  const [timelineTexts, setTimelineTexts] = useState<string[]>(() =>
    Array.from({ length: 24 }, () => '')
  )

  const freeNotesSaver = useDebouncedSave<string>(async (text) => {
    const api = window.planner
    if (!api) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await api.daily.saveFreeNotes({ date, text })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })

  const timelineSaver = useDebouncedSave<TimelineNote[]>(async (notes) => {
    const api = window.planner
    if (!api) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await api.daily.saveTimeline({ date, notes })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(null)

    const api = window.planner
    if (!api) {
      setLoadError('未检测到桌面桥接接口')
      setLoading(false)
      return
    }

    api.daily
      .get(date)
      .then((result) => {
        if (!active) {
          return
        }
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        setDay(result.data)
        setFreeNotes(result.data.plan.freeNotes)
        setTimelineTexts(timelineTextsFromNotes(result.data.plan.timelineNotes))
        setActionError(null)
      })
      .catch((error: unknown) => {
        if (active) {
          setDay(null)
          setLoadError(messageFrom(error))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [date, reloadToken])

  async function quickCreateHabit(name: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await window.planner.habits.create({
      name,
      scope: ['daily'],
      restAllowance: { daily: 1, weekly: 0, monthly: 0, yearly: 0 }
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setReloadToken((value) => value + 1)
  }

  async function runAction(
    actionId: string,
    action: () => Promise<IpcResult<DailyPageData>>
  ): Promise<void> {
    if (!window.planner) {
      setActionError('未检测到桌面桥接接口')
      return
    }

    setActionError(null)
    setPendingAction(actionId)
    try {
      const result = await action()
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setDay(result.data)
    } catch (error) {
      setActionError(messageFrom(error))
    } finally {
      setPendingAction(null)
    }
  }

  function handleStatusClick(key: DailyStatusKey, value: number): void {
    if (!day) {
      return
    }
    const nextValue = day.plan[key] === value ? null : value
    void runAction(`status-${key}-${value}`, () =>
      window.planner.daily.setStatus({ date, key, value: nextValue })
    )
  }

  function handleHabitState(habit: DailyHabit, state: HabitDayState): void {
    void runAction(`habit-state-${habit.id}`, () =>
      window.planner.daily.setHabitState({ habitId: habit.id, date, state })
    )
  }

  function handleHabitFocus(habit: DailyHabit): void {
    void runAction(`habit-focus-${habit.id}`, () =>
      window.planner.daily.setHabitFocus({ habitId: habit.id, date, isFocus: !habit.isFocus })
    )
  }

  function handleTimelineChange(hour: number, value: string): void {
    const next = [...timelineTexts]
    next[hour] = value
    setTimelineTexts(next)
    timelineSaver.schedule(timelineNotesFromTexts(next))
  }

  function handleFreeNotesChange(value: string): void {
    setFreeNotes(value)
    freeNotesSaver.schedule(value)
  }

  const dateParts = parseDateKey(date)
  const disabled = pendingAction !== null || loading

  return (
    <section className="page-surface daily-page" data-testid="day-page">
      <header className="page-heading">
        <div>
          <h2 className="page-title" data-testid="page-title">
            日计划
          </h2>
          <p className="page-lead daily-date-line">
            <Link
              to={`/day/${addDays(date, -1)}`}
              className="date-step-button daily-date-step"
              data-testid="day-prev"
              aria-label="前一天"
              title="前一天"
            >
              <span aria-hidden="true">▲</span>
            </Link>
            <span data-testid="day-date">{date}</span>
            <Link
              to={`/day/${addDays(date, 1)}`}
              className="date-step-button daily-date-step"
              data-testid="day-next"
              aria-label="后一天"
              title="后一天"
            >
              <span aria-hidden="true">▼</span>
            </Link>
            <span className="daily-weekday">{WEEKDAY_LABELS[getWeekdayIndex(date)]}</span>
            {day?.dailyFlower && (
              <span className="daily-flower" data-testid="day-flower" aria-label="今日全部完成">
                🌸
              </span>
            )}
            {day && (
              <span className="daily-progress">
                {day.habits.length === 0 && day.tasks.length === 0
                  ? '今天还没有要做的事'
                  : `${day.habits.filter((habit) => habit.state !== 'todo').length + day.tasks.filter((task) => task.completed).length}/${
                      day.habits.length + day.tasks.length
                    } 项已完成`}
              </span>
            )}
          </p>
        </div>
      </header>

      {actionError && (
        <div className="daily-alert" data-testid="daily-action-error">
          <Alert
            type="error"
            showIcon
            message="操作没有保存成功"
            description={actionError}
            closable
            onClose={() => setActionError(null)}
          />
        </div>
      )}

      {loading ? (
        <div className="daily-loading-panel" data-testid="daily-loading">
          <Spin />
          <span>正在把这一天摊开…</span>
        </div>
      ) : loadError ? (
        <div className="daily-alert" data-testid="daily-load-error">
          <Alert
            type="error"
            showIcon
            message="这一页没有加载成功"
            description={loadError}
            action={
              <button
                type="button"
                className="daily-retry-button"
                onClick={() => setReloadToken((value) => value + 1)}
              >
                重新加载
              </button>
            }
          />
        </div>
      ) : day ? (
        <div className="daily-grid" data-testid="daily-grid">
          <div className="daily-column daily-status-column" data-testid="daily-status-column">
            <DailyMiniCalendar date={date} />

            <section className="daily-panel daily-status-panel" aria-labelledby="daily-status-title">
              <header className="panel-heading">
                <div>
                  <p className="panel-kicker">此刻状态</p>
                  <h3 id="daily-status-title">今日状态</h3>
                </div>
              </header>

              {DAILY_STATUS_GROUPS.map((group) => (
                <div
                  className="daily-status-group"
                  key={group.key}
                  data-testid={`status-group-${group.key}`}
                >
                  <div className="daily-status-label">
                    <span className="daily-status-label-icon" aria-hidden="true">
                      {group.glyph}
                    </span>
                    <span>{group.label}</span>
                  </div>
                  <div
                    className="daily-status-options"
                    role="group"
                    aria-label={group.label}
                  >
                    {group.options.map((option) => {
                      const selected = day.plan[group.key] === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          className={`daily-status-option${selected ? ' is-selected' : ''}`}
                          data-testid={`status-${group.key}-${option.value}`}
                          aria-label={`${group.label}：${option.label}`}
                          aria-pressed={selected}
                          title={option.label}
                          disabled={disabled}
                          onClick={() => handleStatusClick(group.key, option.value)}
                        >
                          <span className="daily-status-option-icon" aria-hidden="true">
                            {option.glyph}
                          </span>
                          <span>{option.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </section>
          </div>

          <div className="daily-column daily-timeline-column" data-testid="daily-timeline-column">
            <section className="daily-panel daily-timeline-panel" aria-labelledby="daily-timeline-title">
              <header className="panel-heading">
                <div>
                  <p className="panel-kicker">24 小时</p>
                  <h3 id="daily-timeline-title">时间轴</h3>
                </div>
                <SaveStatus testId="timeline-save-status" state={timelineSaver.state} />
              </header>

              <div className="timeline-rows">
                {DAILY_TIMELINE_HOURS.map((hour) => (
                  <label
                    className="timeline-row"
                    key={hour}
                    data-testid={`timeline-row-${hour}`}
                  >
                    <span className="timeline-hour">{String(hour).padStart(2, '0')}:00</span>
                    <input
                      type="text"
                      className="timeline-input"
                      data-testid={`timeline-input-${hour}`}
                      aria-label={`${String(hour).padStart(2, '0')} 点`}
                      value={timelineTexts[hour] ?? ''}
                      placeholder="记下这一小时"
                      disabled={disabled}
                      onChange={(event) => handleTimelineChange(hour, event.target.value)}
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>

          <div className="daily-column daily-right-column" data-testid="daily-right-column">
            <section
        className="daily-panel daily-todos-panel"
        data-testid="daily-todos-panel"
        aria-labelledby="daily-todos-title"
      >
              <header className="panel-heading">
                <div>
                  <p className="panel-kicker">今天要做</p>
                  <h3 id="daily-todos-title">每日必做</h3>
                </div>
                <span className="panel-hint">{day.habits.length} 项</span>
              </header>

              {day.habits.length === 0 ? (
                <div className="daily-empty-notebook" data-testid="daily-habit-empty">
                  <p>还没有每日习惯。</p>
                  <NotebookQuickInput
                    testId="daily-habit-empty-quick"
                    inputTestId="daily-habit-empty-input"
                    ariaLabel="快速创建一个每日习惯"
                    placeholder="写一个每日习惯，如 早睡…"
                    onSubmit={quickCreateHabit}
                  />
                </div>
              ) : (
                <ul className="daily-habit-list" data-testid="daily-habit-list">
                  {day.habits.map((habit) => (
                    <HabitRow
                      key={habit.id}
                      habit={habit}
                      disabled={disabled}
                      onStateChange={handleHabitState}
                      onFocusToggle={handleHabitFocus}
                    />
                  ))}
                </ul>
              )}

              <PlanTaskList
                prefix="daily"
                period="daily"
                periodKey={date}
                tasks={day.tasks}
                onChanged={() => setReloadToken((value) => value + 1)}
              />
            </section>

            <section
        className="daily-panel daily-notes-panel"
        data-testid="daily-notes-panel"
        aria-labelledby="daily-notes-title"
      >
              <header className="panel-heading">
                <div>
                  <p className="panel-kicker">随手写下</p>
                  <h3 id="daily-notes-title">自由记录</h3>
                </div>
                <SaveStatus testId="free-notes-save-status" state={freeNotesSaver.state} />
              </header>

              <textarea
                className="daily-notes-input"
                data-testid="free-notes-input"
                aria-label="自由记录"
                value={freeNotes}
                placeholder="把今天剩下的心情和想法，写在这页纸上…"
                disabled={loading}
                onChange={(event) => handleFreeNotesChange(event.target.value)}
              />
            </section>
          </div>
        </div>
      ) : null}

      <span className="sr-only" data-testid="daily-date-parts">
        {dateParts ? `${dateParts.year}-${dateParts.month}-${dateParts.day}` : ''}
      </span>
    </section>
  )
}

export function DailyPage() {
  const { date } = useParams<{ date: string }>()
  const canonical = resolveDayParam(date)

  if (!date || date !== canonical) {
    return <Navigate to={`/day/${canonical}`} replace />
  }

  return <DailyBoard key={date} date={date} />
}
