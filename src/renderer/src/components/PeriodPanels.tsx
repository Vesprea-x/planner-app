import type { ReactNode } from 'react'
import {
  aggregateText,
  weeklyTodoText,
  type HabitAggregate,
  type PeriodViewScope,
  type RewardDisplay
} from '../../../shared/period'
import type { DebouncedSaveState } from '../hooks/useDebouncedSave'

export type PeriodPrefix = 'week' | 'month' | 'year'

export function saveStateText(status: DebouncedSaveState['status']): string {
  if (status === 'pending') {
    return '等待保存…'
  }
  if (status === 'saving') {
    return '保存中…'
  }
  if (status === 'error') {
    return '保存失败'
  }
  return '已保存'
}

export function SaveIndicator({
  testId,
  state
}: {
  testId: string
  state: DebouncedSaveState
}) {
  return (
    <span
      className={`save-status is-${state.status}`}
      data-testid={testId}
      data-status={state.status}
      title={state.error ?? saveStateText(state.status)}
    >
      {saveStateText(state.status)}
    </span>
  )
}

export function PeriodPanelHeading({
  kicker,
  title,
  aside
}: {
  kicker?: string
  title: string
  aside?: ReactNode
}) {
  return (
    <header className="period-panel-heading">
      <div>
        {kicker && <p className="period-panel-kicker">{kicker}</p>}
        <h3>{title}</h3>
      </div>
      {aside && <div className="period-panel-aside">{aside}</div>}
    </header>
  )
}

export function PeriodHabitList({
  prefix,
  period,
  habits,
  showWeeklyLabel = false,
  emptyHint
}: {
  prefix: PeriodPrefix
  period: PeriodViewScope
  habits: readonly HabitAggregate[]
  showWeeklyLabel?: boolean
  emptyHint: string
}) {
  if (habits.length === 0) {
    return (
      <div className="period-empty-notebook" data-testid={`${prefix}-habits-empty`}>
        <span />
        <span />
        <span />
        <p>{emptyHint}</p>
      </div>
    )
  }

  return (
    <div className="period-habit-list" data-testid={`${prefix}-habits`}>
      {habits.map((habit) => (
        <article
          className={`period-habit${habit.fullAttendance ? ' is-full' : ''}`}
          key={habit.habitId}
          data-testid={`${prefix}-habit-${habit.habitId}`}
        >
          <div className="period-habit-title-row">
            <h4>{habit.name}</h4>
            {habit.fullAttendance && (
              <span
                className="period-habit-flower"
                data-testid={`${prefix}-habit-flower-${habit.habitId}`}
                title="全勤小红花"
              >
                🌸
              </span>
            )}
          </div>
          {showWeeklyLabel && (
            <p className="period-todo-label" data-testid={`week-todo-text-${habit.habitId}`}>
              {weeklyTodoText(habit.name, habit.doneDays)}
            </p>
          )}
          <p className="period-habit-meta" data-testid={`${prefix}-aggregate-${habit.habitId}`}>
            {aggregateText(period, habit.name, habit.doneDays)}
          </p>
          <p className="period-habit-subtle">
            共 {habit.totalDays} 天，休息额度 {habit.allowance} 天
          </p>
        </article>
      ))}
    </div>
  )
}

export function PeriodRewardList({
  prefix,
  rewards
}: {
  prefix: PeriodPrefix
  rewards: readonly RewardDisplay[]
}) {
  if (rewards.length === 0) {
    return null
  }

  return (
    <div className="period-rewards" data-testid={`${prefix}-rewards`}>
      {rewards.map((reward) => (
        <p
          className="period-reward"
          data-testid={`${prefix}-reward-${reward.rewardId}`}
          key={reward.rewardId}
        >
          <span aria-hidden="true">🎁</span>
          {reward.message}
        </p>
      ))}
    </div>
  )
}
