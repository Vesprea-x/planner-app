import { useState } from 'react'
import { Alert } from 'antd'
import type { PlannerScope } from '../../../shared/presets'
import type { PlanItem } from '../../../shared/plans'
import { NotebookQuickInput } from './NotebookQuickInput'

export interface PlanTaskListProps {
  prefix: string
  period: PlannerScope
  periodKey: string
  tasks: readonly PlanItem[]
  onChanged: () => void
  hideHeading?: boolean
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败'
}

/**
 * Personal to-do list shared by the day, week, month and year plans.
 * Habits stay in their own list; these are the freely-written items the user
 * adds on top of them.
 */
export function PlanTaskList({
  prefix,
  period,
  periodKey,
  tasks,
  onChanged,
  hideHeading = false
}: PlanTaskListProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(actionId: string, action: () => Promise<boolean>): Promise<void> {
    setError(null)
    setPendingId(actionId)
    try {
      const ok = await action()
      if (ok) {
        onChanged()
      }
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setPendingId(null)
    }
  }

  async function addTask(title: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await window.planner.tasks.add({ period, periodKey, title })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    onChanged()
  }

  function toggleTask(task: PlanItem): void {
    void run(`toggle-${task.id}`, async () => {
      const result = await window.planner.tasks.toggle({ id: task.id })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      return true
    })
  }

  function deleteTask(task: PlanItem): void {
    void run(`delete-${task.id}`, async () => {
      const result = await window.planner.tasks.delete({ id: task.id })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      return true
    })
  }

  function recordToWish(task: PlanItem): void {
    void run(`wish-${task.id}`, async () => {
      const result = await window.planner.tasks.recordWish({ id: task.id })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      return true
    })
  }

  return (
    <div className="plan-tasks" data-testid={`${prefix}-task-block`}>
      {!hideHeading && (
        <div className="plan-tasks-heading">
          <h4>自己的待办</h4>
          <span className="period-help">做完可以记到心愿里</span>
        </div>
      )}

      {error && (
        <Alert
          className="plan-tasks-error"
          type="error"
          showIcon
          message={error}
          data-testid={`${prefix}-task-error`}
        />
      )}

      {tasks.length > 0 && (
        <ul className="plan-task-list" data-testid={`${prefix}-task-list`}>
          {tasks.map((task) => (
            <li
              key={task.id}
              className={`plan-task-row${task.completed ? ' is-done' : ''}`}
              data-testid={`${prefix}-task-row-${task.id}`}
            >
              <input
                type="checkbox"
                className="plan-task-checkbox"
                data-testid={`${prefix}-task-checkbox-${task.id}`}
                aria-label={task.completed ? `取消完成${task.title}` : `完成${task.title}`}
                checked={task.completed}
                disabled={pendingId !== null}
                onChange={() => toggleTask(task)}
              />
              <span className="plan-task-title">{task.title}</span>
              <button
                type="button"
                className={`plan-task-wish${task.wishId !== null ? ' is-linked' : ''}`}
                data-testid={`${prefix}-task-wish-${task.id}`}
                disabled={pendingId !== null || task.wishId !== null}
                title={task.wishId !== null ? '已记入心愿' : '记到心愿'}
                onClick={() => recordToWish(task)}
              >
                {task.wishId !== null ? '已记心愿' : '记到心愿'}
              </button>
              <button
                type="button"
                className="plan-task-delete"
                data-testid={`${prefix}-task-delete-${task.id}`}
                aria-label={`删除${task.title}`}
                disabled={pendingId !== null}
                onClick={() => deleteTask(task)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <NotebookQuickInput
        testId={`${prefix}-task-quick`}
        inputTestId={`${prefix}-task-input`}
        ariaLabel="添加一条自己的待办"
        placeholder="写下一件想做的小事…"
        hint="回车或点别处保存；完成会点亮这一页的小红花。"
        onSubmit={addTask}
      />
    </div>
  )
}
