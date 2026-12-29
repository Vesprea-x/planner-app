import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { getMonthGrid, resolveMonthParam, shiftMonth, toMonthKey } from '../../../shared/date'
import type { MonthPageData } from '../../../shared/period'
import { useDebouncedSave } from '../hooks/useDebouncedSave'
import {
  PeriodHabitList,
  PeriodPanelHeading,
  PeriodRewardList,
  SaveIndicator
} from '../components/PeriodPanels'
import { MonthNavigator, YearMonthControls } from '../components/PeriodPickers'
import { PlanTaskList } from '../components/PlanTaskList'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const

export function MonthPage() {
  const { ym } = useParams<{ ym: string }>()
  const canonical = resolveMonthParam(ym)

  if (!ym || ym !== canonical) {
    return <Navigate to={`/month/${canonical}`} replace />
  }

  return <MonthBoard key={canonical} monthKey={canonical} />
}

function MonthBoard({ monthKey }: { monthKey: string }) {
  const navigate = useNavigate()
  const factYear = Number(monthKey.slice(0, 4))
  const factMonth = Number(monthKey.slice(5, 7))
  const [data, setData] = useState<MonthPageData | null>(null)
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
        const result = await window.planner.month.get(monthKey)
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setData(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '月计划加载失败')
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

  return (
    <section className="page-surface period-page month-page" data-testid="month-page">
      <header className="page-heading">
        <div>
          <h2 className="page-title" data-testid="page-title">
            月计划
          </h2>
          <p className="page-lead">给这个月留一点回望和整理的空间。</p>
          <dl className="period-facts">
            <div>
              <dt>年月</dt>
              <dd>
                <YearMonthControls
                  year={factYear}
                  month={factMonth}
                  testIdPrefix="month-fact"
                  onYearChange={(year) =>
                    navigate(`/month/${toMonthKey(year, factMonth)}`)
                  }
                  onMonthChange={(month) =>
                    navigate(`/month/${toMonthKey(factYear, month)}`)
                  }
                />
              </dd>
            </div>
          </dl>
        </div>
        <div className="page-heading-side">
          {data?.periodFlower && (
            <span className="page-flower" data-testid="month-flower-badge" aria-label="本月小红花" title="本月小红花">
              🌸
            </span>
          )}
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="month-loading">
          <Spin />
          <span>正在翻开这个月…</span>
        </div>
      ) : error || !data ? (
        <div className="period-panel period-error-panel" data-testid="month-error">
          <Alert
            type="error"
            showIcon
            message="月计划加载失败"
            description={error ?? '没有取到这个月的数据'}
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
        <MonthEditor
          data={data}
          onChanged={() => setReloadToken((value) => value + 1)}
        />
      )}
    </section>
  )
}

function MonthEditor({
  data,
  onChanged
}: {
  data: MonthPageData
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const [note, setNote] = useState(data.note)
  const noteSaver = useDebouncedSave<string>(async (value) => {
    const result = await window.planner.month.saveNote({
      month: data.monthKey,
      text: value
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
  })
  const weeks = getMonthGrid(data.year, data.month)

  return (
    <div className="period-grid month-layout">
      <section className="period-panel month-calendar-panel">
        <header className="period-panel-heading month-calendar-heading">
          <MonthNavigator
            year={data.year}
            month={data.month}
            testIdPrefix="month-calendar"
            className="month-calendar-navigator"
            onYearChange={(year) =>
              navigate(`/month/${toMonthKey(year, data.month)}`)
            }
            onMonthChange={(month) =>
              navigate(`/month/${toMonthKey(data.year, month)}`)
            }
            onPrevious={() => {
              const previous = shiftMonth(data.year, data.month, -1)
              navigate(`/month/${toMonthKey(previous.year, previous.month)}`)
            }}
            onNext={() => {
              const next = shiftMonth(data.year, data.month, 1)
              navigate(`/month/${toMonthKey(next.year, next.month)}`)
            }}
          />
        </header>
        <div className="month-weekdays" aria-hidden="true">
          {WEEKDAY_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="month-calendar-grid" data-testid="month-calendar">
          {weeks.flat().map((day) => {
            const hasFlower = data.flowers[day.dateKey] === true
            return (
              <Link
                className={`month-day${day.inCurrentMonth ? '' : ' is-outside'}${hasFlower ? ' has-flower' : ''}`}
                data-testid={`month-day-${day.dateKey}`}
                key={day.dateKey}
                to={`/day/${day.dateKey}`}
                aria-label={`${day.dateKey}${hasFlower ? '，小红花' : ''}`}
              >
                <span className="month-day-number">{day.day}</span>
                {hasFlower && (
                  <span
                    className="month-day-flower"
                    data-testid={`month-flower-${day.dateKey}`}
                    title="小红花"
                  >
                    🌸
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      </section>

      <section className="period-panel month-todo-panel">
        <PeriodPanelHeading
          kicker="这一月的小坚持"
          title="本月要做"
        />
        <PeriodHabitList
          prefix="month"
          period="monthly"
          periodKey={data.monthKey}
          habits={data.habits}
          onChanged={onChanged}
          emptyHint="还没有这月要做的习惯。"
        />
        <PeriodRewardList prefix="month" rewards={data.rewards} />
        <PlanTaskList
          prefix="month"
          period="monthly"
          periodKey={data.monthKey}
          tasks={data.tasks}
          onChanged={onChanged}
        />
      </section>

      <section className="period-panel month-note-panel" data-testid="month-note-panel">
        <PeriodPanelHeading
          kicker="随手写下"
          title="本月小结"
          aside={<SaveIndicator testId="month-note-save-status" state={noteSaver.state} />}
        />
        <textarea
          className="period-note-input"
          data-testid="month-note-input"
          aria-label="本月小结"
          placeholder="这个月有什么想留下的？"
          value={note}
          onChange={(event) => {
            const value = event.target.value
            setNote(value)
            noteSaver.schedule(value)
          }}
        />
      </section>
    </div>
  )
}
