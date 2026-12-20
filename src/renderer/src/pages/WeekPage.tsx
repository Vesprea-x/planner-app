import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { getWeekStart, resolveWeekParam } from '../../../shared/date'
import type { WeekPageData } from '../../../shared/period'
import { useDebouncedSave } from '../hooks/useDebouncedSave'
import {
  PeriodHabitList,
  PeriodPanelHeading,
  PeriodRewardList,
  SaveIndicator
} from '../components/PeriodPanels'
import { WeekPicker } from '../components/PeriodPickers'
import { PlanTaskList } from '../components/PlanTaskList'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

export function WeekPage() {
  const { date } = useParams<{ date: string }>()
  const canonical = resolveWeekParam(date)

  if (!date || date !== canonical) {
    return <Navigate to={`/week/${canonical}`} replace />
  }

  return <WeekBoard key={canonical} date={canonical} />
}

function WeekBoard({ date }: { date: string }) {
  const [data, setData] = useState<WeekPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const navigate = useNavigate()
  const weekStart = getWeekStart(date)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.week.get(date)
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setData(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '周计划加载失败')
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
  }, [date, reloadToken])

  return (
    <section className="page-surface period-page week-page" data-testid="week-page">
      <header className="page-heading">
        <div>
          <h2 className="page-title" data-testid="page-title">
            周计划
          </h2>
          <p className="page-lead">从周一到周日，把这一周慢慢排开。</p>
          <div className="period-facts-row">
            <dl className="period-facts">
              <div>
                <dt>周一</dt>
                <dd data-testid="week-start">{weekStart}</dd>
              </div>
              <div>
                <dt>周日</dt>
                <dd data-testid="week-end">{data?.weekEnd ?? weekStart}</dd>
              </div>
            </dl>
            <WeekPicker
              value={weekStart}
              onChange={(nextDate) => navigate(`/week/${getWeekStart(nextDate)}`)}
            />
          </div>
        </div>
        <div className="page-heading-side">
          {data?.periodFlower && (
            <span className="page-flower" data-testid="week-flower" aria-label="本周小红花" title="本周小红花">
              🌸
            </span>
          )}
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="week-loading">
          <Spin />
          <span>正在展开这一周…</span>
        </div>
      ) : error || !data ? (
        <div className="period-panel period-error-panel" data-testid="week-error">
          <Alert
            type="error"
            showIcon
            message="周计划加载失败"
            description={error ?? '没有取到这周的数据'}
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
        <WeekEditor
          data={data}
          onChanged={() => setReloadToken((value) => value + 1)}
        />
      )}
    </section>
  )
}

function WeekEditor({
  data,
  onChanged
}: {
  data: WeekPageData
  onChanged: () => void
}) {
  const [note, setNote] = useState(data.note)
  const noteSaver = useDebouncedSave<string>(async (value) => {
    const result = await window.planner.week.saveNote({
      weekStart: data.weekStart,
      text: value
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })

  return (
    <div className="week-grid">
      <section className="period-panel week-table-panel">
        <PeriodPanelHeading title="本周安排" />
        <div className="week-arrange-list" data-testid="week-table">
          {data.days.map((day, index) => (
            <div className="week-day-row" key={day.date}>
              <div className="week-day-label">
                <span className="week-table-weekday">{WEEKDAY_LABELS[index]}</span>
                <span className="week-table-date">{day.date}</span>
              </div>
              <WeekPlanCell date={day.date} initialText={day.planText} />
            </div>
          ))}
        </div>
      </section>

      <div className="week-side">
        <section className="period-panel week-todo-panel" data-testid="week-todo-panel">
          <PeriodPanelHeading
            kicker="这一周的小坚持"
            title="本周要做"
          />
          <PeriodHabitList
            prefix="week"
            period="weekly"
            periodKey={data.key}
            habits={data.habits}
            onChanged={onChanged}
            emptyHint="还没有这周要做的习惯。"
          />
          <PeriodRewardList prefix="week" rewards={data.rewards} />
          <PlanTaskList
            prefix="week"
            period="weekly"
            periodKey={data.key}
            tasks={data.tasks}
            onChanged={onChanged}
          />
        </section>

        <section className="period-panel week-note-panel" data-testid="week-note-panel">
          <PeriodPanelHeading
            kicker="随手写下"
            title="本周小结"
            aside={<SaveIndicator testId="week-note-save-status" state={noteSaver.state} />}
          />
          <textarea
            className="period-note-input"
            data-testid="week-note-input"
            aria-label="本周小结"
            placeholder="这一周有什么想记下来的？"
            value={note}
            onChange={(event) => {
              const value = event.target.value
              setNote(value)
              noteSaver.schedule(value)
            }}
          />
        </section>
      </div>
    </div>
  )
}

function WeekPlanCell({
  date,
  initialText
}: {
  date: string
  initialText: string
}) {
  const [text, setText] = useState(initialText)
  const saver = useDebouncedSave<string>(async (value) => {
    const result = await window.planner.week.savePlan({ date, text: value })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })

  return (
    <div className="week-plan-cell">
      <textarea
        className="week-plan-input"
        data-testid={`week-plan-input-${date}`}
        aria-label={`${date} 的计划`}
        placeholder="写下一件想做的事…"
        value={text}
        rows={2}
        onChange={(event) => {
          const value = event.target.value
          setText(value)
          saver.schedule(value)
        }}
      />
      <SaveIndicator testId={`week-plan-save-status-${date}`} state={saver.state} />
    </div>
  )
}
