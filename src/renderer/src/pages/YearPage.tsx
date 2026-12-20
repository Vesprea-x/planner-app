import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link, Navigate, useParams } from 'react-router-dom'
import { resolveYearParam } from '../../../shared/date'
import type { YearPageData, YearlyGoal } from '../../../shared/period'
import { useDebouncedSave } from '../hooks/useDebouncedSave'
import {
  PeriodHabitList,
  PeriodPanelHeading,
  PeriodRewardList,
  SaveIndicator
} from '../components/PeriodPanels'
import { NotebookQuickInput } from '../components/NotebookQuickInput'
import { PlanTaskList } from '../components/PlanTaskList'

function createGoalId(): string {
  return `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function YearPage() {
  const { year } = useParams<{ year: string }>()
  const canonical = resolveYearParam(year)

  if (!year || year !== canonical) {
    return <Navigate to={`/year/${canonical}`} replace />
  }

  return <YearBoard key={canonical} yearKey={canonical} />
}

function YearBoard({ yearKey }: { yearKey: string }) {
  const [data, setData] = useState<YearPageData | null>(null)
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
        const result = await window.planner.year.get(yearKey)
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setData(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '年计划加载失败')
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
  }, [yearKey, reloadToken])

  return (
    <section className="page-surface period-page year-page" data-testid="year-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">计划 · 年视图</p>
          <h2 className="page-title" data-testid="page-title">
            年计划
          </h2>
          <p className="page-lead">把一整年的期待，放在可以看见的地方。</p>
          <dl className="period-facts">
            <div>
              <dt>年份</dt>
              <dd data-testid="year-key">{String(Number(yearKey))}</dd>
            </div>
          </dl>
        </div>
        <div className="page-heading-side">
          {data?.periodFlower && (
            <span className="page-flower" data-testid="year-flower-badge" aria-label="本年小红花" title="本年小红花">
              🌸
            </span>
          )}
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="year-loading">
          <Spin />
          <span>正在铺开这一年…</span>
        </div>
      ) : error || !data ? (
        <div className="period-panel period-error-panel" data-testid="year-error">
          <Alert
            type="error"
            showIcon
            message="年计划加载失败"
            description={error ?? '没有取到这一年的数据'}
          />
          <button
            type="button"
            className="period-action-button"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      ) : (
        <YearEditor
          data={data}
          onChanged={() => setReloadToken((value) => value + 1)}
        />
      )}
    </section>
  )
}

function YearEditor({
  data,
  onChanged
}: {
  data: YearPageData
  onChanged: () => void
}) {
  const [goals, setGoals] = useState<YearlyGoal[]>(data.goals)
  const [summary, setSummary] = useState(data.summary)
  const yearText = String(data.year)

  const goalsSaver = useDebouncedSave<YearlyGoal[]>(async (value) => {
    const result = await window.planner.year.saveGoals({
      year: yearText,
      goals: value
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })
  const summarySaver = useDebouncedSave<string>(async (value) => {
    const result = await window.planner.year.saveSummary({
      year: yearText,
      summary: value
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })

  function updateGoals(next: YearlyGoal[]): void {
    setGoals(next)
    goalsSaver.schedule(next)
  }

  async function quickAddGoal(text: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const next = [...goals, { id: createGoalId(), text }]
    const result = await window.planner.year.saveGoals({ year: yearText, goals: next })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setGoals(result.data.goals)
  }

  function addGoal(): void {
    updateGoals([...goals, { id: createGoalId(), text: '' }])
  }

  function updateGoal(goalId: string, text: string): void {
    updateGoals(goals.map((goal) => (goal.id === goalId ? { ...goal, text } : goal)))
  }

  function removeGoal(goalId: string): void {
    updateGoals(goals.filter((goal) => goal.id !== goalId))
  }

  return (
    <div className="year-grid">
      <section className="period-panel year-months-panel">
        <PeriodPanelHeading
          kicker="十二个月"
          title="年度月历"
          aside={<span className="period-help">每月红花显示在对应月份</span>}
        />
        <div className="year-month-grid" data-testid="year-month-grid">
          {data.months.map((monthSummary) => {
            const monthKey = `${String(data.year).padStart(4, '0')}-${String(monthSummary.month).padStart(2, '0')}`
            return (
              <Link
                className={`year-month-card${monthSummary.flower ? ' has-flower' : ''}`}
                data-testid={`year-month-${monthSummary.month}`}
                key={monthSummary.month}
                to={`/month/${monthKey}`}
                aria-label={`${monthSummary.month} 月${monthSummary.flower ? '，小红花' : ''}`}
              >
                <span className="year-month-number">{monthSummary.month} 月</span>
                {monthSummary.flower && (
                  <span
                    className="year-month-flower"
                    data-testid={`year-month-flower-${monthSummary.month}`}
                    title="小红花"
                  >
                    🌸
                  </span>
                )}
              </Link>
            )
          })}
        </div>
        <p className="period-subtle">
          全年 {data.totalDays} 天 · 月小红花由当月的习惯次数和自己的待办一起点亮。
        </p>
      </section>

      <div className="year-middle">
        <section className="period-panel year-goals-panel" data-testid="year-goals-panel">
          <PeriodPanelHeading
            kicker="今年想做成的事"
            title="年度目标"
            aside={
              <div className="year-goals-actions">
                <SaveIndicator testId="year-goals-save-status" state={goalsSaver.state} />
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="year-goal-add"
                  onClick={addGoal}
                >
                  新增目标
                </button>
              </div>
            }
          />
          {goals.length === 0 ? (
            <div className="period-empty-notebook" data-testid="year-goals-empty">
              <p>写下今年最想完成的一两件事，让它有一个被看见的位置。</p>
              <NotebookQuickInput
                testId="year-goals-empty-quick"
                inputTestId="year-goal-empty-input"
                ariaLabel="快速写下第一个年度目标"
                placeholder="写下一个年度目标，回车或点别处保存…"
                hint="回车或点别处保存；也可以点新增目标，继续补充第二条、第三条。"
                onSubmit={quickAddGoal}
              />
            </div>
          ) : (
            <div className="year-goal-list" data-testid="year-goal-list">
              {goals.map((goal, index) => (
                <div className="year-goal-row" data-testid={`year-goal-row-${goal.id}`} key={goal.id}>
                  <span className="year-goal-index" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <input
                    className="year-goal-input"
                    data-testid={`year-goal-input-${goal.id}`}
                    aria-label={`年度目标 ${index + 1}`}
                    placeholder="写下一个年度目标…"
                    value={goal.text}
                    onChange={(event) => updateGoal(goal.id, event.target.value)}
                  />
                  <button
                    type="button"
                    className="year-goal-remove"
                    data-testid={`year-goal-delete-${goal.id}`}
                    aria-label={`删除年度目标 ${index + 1}`}
                    title="删除目标"
                    onClick={() => removeGoal(goal.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="period-panel year-habits-panel" data-testid="year-habits-panel">
          <PeriodPanelHeading
            kicker="这一年的小坚持"
            title="年度习惯"
            aside={<span className="period-help">按年度目标次数实时汇总</span>}
          />
          <PeriodHabitList
            prefix="year"
            period="yearly"
            periodKey={data.key}
            habits={data.habits}
            onChanged={onChanged}
            emptyHint="还没有这年要做的习惯。去习惯管理里创建一个包含年计划的习惯吧。"
          />
          <PeriodRewardList prefix="year" rewards={data.rewards} />
          <PlanTaskList
            prefix="year"
            period="yearly"
            periodKey={data.key}
            tasks={data.tasks}
            onChanged={onChanged}
          />
        </section>
      </div>

      <section className="period-panel year-summary-panel" data-testid="year-summary-panel">
        <PeriodPanelHeading
          kicker="给这一年留一段话"
          title="年度总结"
          aside={<SaveIndicator testId="year-summary-save-status" state={summarySaver.state} />}
        />
        <textarea
          className="period-note-input year-summary-input"
          data-testid="year-summary-input"
          aria-label="年度总结"
          placeholder="这一年里，你最想记住的是什么？"
          value={summary}
          onChange={(event) => {
            const value = event.target.value
            setSummary(value)
            summarySaver.schedule(value)
          }}
        />
      </section>
    </div>
  )
}
