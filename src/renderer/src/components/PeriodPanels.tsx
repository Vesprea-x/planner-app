import { useState } from 'react'
import type { ReactNode } from 'react'
import { Alert } from 'antd'
import type { HabitPeriodProgress, PeriodViewScope, RewardDisplay } from '../../../shared/period'
import type { DebouncedSaveState } from '../hooks/useDebouncedSave'

export type PeriodPrefix = 'week' | 'month' | 'year'

const PERIOD_LABELS: Record<PeriodViewScope, string> = {
  weekly: '本周',
  monthly: '本月',
  yearly: '本年'
}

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
  periodKey,
  habits,
  onChanged,
  emptyHint
}: {
  prefix: PeriodPrefix
  period: PeriodViewScope
  periodKey: string
  habits: readonly HabitPeriodProgress[]
  onChanged: () => void
  emptyHint: string
}) {
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function changeCount(habit: HabitPeriodProgress, nextCount: number): Promise<void> {
    if (!window.planner) {
      setError('未检测到桌面桥接接口')
      return
    }
    setError(null)
    setPendingId(habit.habitId)
    try {
      const result = await window.planner.habits.setPeriodCount({
        habitId: habit.habitId,
        period,
        periodKey,
        count: nextCount
      })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '打卡没有保存成功')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="period-progress-panel" data-testid={`${prefix}-period-progress`}>
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          data-testid={`${prefix}-habit-error`}
        />
      )}
      {habits.length === 0 ? (
        <p className="period-empty-hint" data-testid={`${prefix}-habits-empty`}>
          {emptyHint}
        </p>
      ) : (
        <div className="period-habit-list" data-testid={`${prefix}-habits`}>
          {habits.map((habit) => (
            <article
              className={`period-habit${habit.isFull ? ' is-full' : ''}`}
              key={habit.habitId}
              data-testid={`${prefix}-habit-${habit.habitId}`}
            >
              <div className="period-habit-main">
                <div className="period-habit-title-row">
                  <h4>{habit.name}</h4>
                  {habit.isFull && (
                    <span
                      className="period-habit-flower"
                      data-testid={`${prefix}-habit-flower-${habit.habitId}`}
                      title="目标已完成"
                    >
                      🌸
                    </span>
                  )}
                </div>
                <p
                  className="period-habit-meta"
                  data-testid={`${prefix}-aggregate-${habit.habitId}`}
                >
                  {PERIOD_LABELS[period]}已记录 {habit.count} / {habit.target} 次
                </p>
                {prefix === 'week' && (
                  <p className="period-habit-subtle" data-testid={`week-todo-text-${habit.habitId}`}>
                    本周{habit.name} {habit.count} 次
                  </p>
                )}
              </div>
              <div className="period-counter" role="group" aria-label={`${habit.name}打卡次数`}>
                <button
                  type="button"
                  className="period-counter-button"
                  data-testid={`${prefix}-habit-minus-${habit.habitId}`}
                  aria-label={`${habit.name}减少一次`}
                  disabled={pendingId !== null || habit.count <= 0}
                  onClick={() => void changeCount(habit, Math.max(0, habit.count - 1))}
                >
                  −
                </button>
                <span className="period-counter-value" data-testid={`${prefix}-habit-count-${habit.habitId}`}>
                  {habit.count}
                </span>
                <button
                  type="button"
                  className="period-counter-button"
                  data-testid={`${prefix}-habit-plus-${habit.habitId}`}
                  aria-label={`${habit.name}打卡一次`}
                  disabled={pendingId !== null || habit.count >= habit.target}
                  onClick={() => void changeCount(habit, habit.count + 1)}
                >
                  ＋
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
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
