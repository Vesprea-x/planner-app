import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import {
  currentMonthKey,
  isValidMonthKey,
  parseMonthKey,
  shiftMonth,
  toMonthKey
} from '../../../shared/date'
import {
  MATRIX_DONE_SYMBOL,
  MATRIX_MISSED_SYMBOL,
  type MatrixPageData
} from '../../../shared/matrix'
import { NotebookQuickInput } from '../components/NotebookQuickInput'

export function MatrixPage() {
  const [monthKey, setMonthKey] = useState(currentMonthKey())
  const [data, setData] = useState<MatrixPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.matrix.get(monthKey)
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setData(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '月度打卡表加载失败')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [monthKey, reloadToken])

  function moveMonth(delta: number): void {
    const parts = parseMonthKey(monthKey)
    if (!parts) {
      return
    }
    const next = shiftMonth(parts.year, parts.month, delta)
    setMonthKey(toMonthKey(next.year, next.month))
  }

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

  return (
    <section
      className="page-surface period-page matrix-page"
      data-testid="monthly-matrix-page"
    >
      <header className="page-heading">
        <div>
          <p className="page-kicker">月度打卡表</p>
          <h2 className="page-title" data-testid="page-title">
            月度打卡表
          </h2>
          <p className="page-lead">用一张表，看见一个月里一点一滴的坚持。</p>
        </div>
        <div className="page-heading-side">
          <span className="page-flower" aria-hidden="true">
            ✿
          </span>
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      <div className="period-panel matrix-toolbar">
        <div className="matrix-month-controls">
          <button
            type="button"
            className="period-action-button"
            data-testid="matrix-prev-month"
            aria-label="上个月"
            onClick={() => moveMonth(-1)}
          >
            上个月
          </button>
          <label className="matrix-month-field">
            <span>月份</span>
            <input
              type="month"
              className="matrix-month-input"
              data-testid="matrix-month-input"
              value={monthKey}
              onChange={(event) => {
                if (isValidMonthKey(event.target.value)) {
                  setMonthKey(event.target.value)
                }
              }}
            />
          </label>
          <button
            type="button"
            className="period-action-button"
            data-testid="matrix-next-month"
            aria-label="下个月"
            onClick={() => moveMonth(1)}
          >
            下个月
          </button>
        </div>
        <span className="period-help">只读统计 · 打卡请到日计划</span>
      </div>

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="matrix-loading">
          <Spin />
          <span>正在整理这个月的打卡…</span>
        </div>
      ) : error || !data ? (
        <div className="period-panel period-error-panel" data-testid="matrix-error">
          <Alert
            type="error"
            showIcon
            message="月度打卡表加载失败"
            description={error ?? '没有取到这个月的数据'}
          />
          <button
            type="button"
            className="period-action-button"
            data-testid="matrix-retry"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      ) : (
        <MatrixTable data={data} onQuickCreateHabit={quickCreateHabit} />
      )}
    </section>
  )
}

function MatrixTable({
  data,
  onQuickCreateHabit
}: {
  data: MatrixPageData
  onQuickCreateHabit: (name: string) => Promise<void>
}) {
  const habitNames = new Map(data.habits.map((habit) => [habit.id, habit.name]))

  return (
    <div className="period-panel matrix-panel">
      {data.habits.length === 0 && (
        <div className="matrix-empty notebook-empty-block" data-testid="matrix-empty">
          <p className="period-help">还没有每日习惯。写下第一个，它会显示在打卡表里。</p>
          <NotebookQuickInput
            testId="matrix-empty-quick"
            inputTestId="matrix-empty-input"
            ariaLabel="快速创建一个每日习惯"
            placeholder="写一个每日习惯，如 读书…"
            hint="回车或点别处保存为每日习惯，默认每天休息额度为 1。"
            onSubmit={onQuickCreateHabit}
          />
        </div>
      )}
      <div className="matrix-table-wrap">
        <table className="matrix-table" data-testid="matrix-table">
          <thead>
            <tr>
              <th scope="col" className="matrix-date-column" data-testid="matrix-heading-date">
                日期
              </th>
              {data.habits.map((habit) => (
                <th scope="col" key={habit.id} data-testid={`matrix-habit-${habit.id}`}>
                  {habit.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.days.map((day) => (
              <tr key={day.date} data-testid={`matrix-row-${day.date}`}>
                <th scope="row" className="matrix-date-cell" data-testid={`matrix-date-${day.date}`}>
                  {day.date}
                </th>
                {day.cells.map((cell) => (
                  <td
                    key={cell.habitId}
                    className={cell.done ? 'matrix-cell is-done' : 'matrix-cell is-missed'}
                    data-testid={`matrix-cell-${day.date}-${cell.habitId}`}
                    data-done={cell.done ? 'true' : 'false'}
                    aria-label={`${day.date} ${habitNames.get(cell.habitId) ?? ''}：${cell.done ? '已完成' : '未完成'}`}
                  >
                    {cell.done ? MATRIX_DONE_SYMBOL : MATRIX_MISSED_SYMBOL}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="period-help matrix-footnote">
        共 {data.days.length} 天 · {data.habits.length} 个每日习惯 · 表内只显示结果
      </p>
    </div>
  )
}
