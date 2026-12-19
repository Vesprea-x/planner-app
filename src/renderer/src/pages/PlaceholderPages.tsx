import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  addDays,
  currentMonthKey,
  getWeekStart,
  resolveDayParam,
  resolveMonthParam,
  resolveWeekParam,
  resolveYearParam,
  todayKey
} from '../../../shared/date'
import { PRESET_MODULES } from '../../../shared/presets'
import { isPlannerModuleKey } from '../navigation'

interface PageFact {
  label: string
  value: string
  testId?: string
}

interface PlaceholderPageProps {
  pageTestId: string
  kicker: string
  title: string
  description: string
  emblem: string
  facts?: readonly PageFact[]
  hint: string
}

function PlaceholderPage({
  pageTestId,
  kicker,
  title,
  description,
  emblem,
  facts,
  hint
}: PlaceholderPageProps) {
  return (
    <section className="page-surface placeholder-page" data-testid={pageTestId}>
      <header className="page-heading">
        <div>
          <p className="page-kicker">{kicker}</p>
          <h2 className="page-title" data-testid="page-title">
            {title}
          </h2>
          <p className="page-lead">{description}</p>
        </div>
      </header>

      <div className="placeholder-panel">
        <div className="placeholder-emblem" aria-hidden="true">
          {emblem}
        </div>
        <h3 className="placeholder-title">这一页的骨架已经就位</h3>
        <p className="placeholder-copy">{hint}</p>

        {facts && facts.length > 0 && (
          <dl className="placeholder-facts">
            {facts.map((fact) => (
              <div className="placeholder-fact" key={fact.label}>
                <dt>{fact.label}</dt>
                <dd data-testid={fact.testId}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <Link to="/" className="placeholder-back" data-testid="back-home">
          回到首页日历
        </Link>
      </div>
    </section>
  )
}

export function DayPage() {
  const { date } = useParams<{ date: string }>()
  const canonical = resolveDayParam(date)
  if (!date || date !== canonical) {
    return <Navigate to={`/day/${canonical}`} replace />
  }

  return (
    <PlaceholderPage
      pageTestId="day-page"
      kicker="计划 · 日视图"
      title="日计划"
      description="把一天拆成可以完成的小段。"
      emblem="日"
      facts={[{ label: '日期', value: date, testId: 'day-date' }]}
      hint="当天状态、时间轴、待办与习惯打卡会在后续阶段接入；这里先保留页面位置和日期路由。"
    />
  )
}

export function WeekPage() {
  const { date } = useParams<{ date: string }>()
  const canonical = resolveWeekParam(date)
  if (!date || date !== canonical) {
    return <Navigate to={`/week/${canonical}`} replace />
  }

  const weekStart = getWeekStart(date)
  const weekEnd = addDays(weekStart, 6)

  return (
    <PlaceholderPage
      pageTestId="week-page"
      kicker="计划 · 周视图"
      title="周计划"
      description="从周一到周日，把这一周慢慢排开。"
      emblem="周"
      facts={[
        { label: '周一', value: weekStart, testId: 'week-start' },
        { label: '周日', value: weekEnd, testId: 'week-end' }
      ]}
      hint="周计划表、周目标和每周奖励会在后续阶段接入；当前显示所选日期所在周的起止日期。"
    />
  )
}

export function MonthPage() {
  const { ym } = useParams<{ ym: string }>()
  const canonical = resolveMonthParam(ym)
  if (!ym || ym !== canonical) {
    return <Navigate to={`/month/${canonical}`} replace />
  }

  return (
    <PlaceholderPage
      pageTestId="month-page"
      kicker="计划 · 月视图"
      title="月计划"
      description="给这个月留一点回望和整理的空间。"
      emblem="月"
      facts={[{ label: '年月', value: ym, testId: 'month-key' }]}
      hint="月历聚合、月度奖励和月度备注会在后续阶段接入；当前显示所选月份。"
    />
  )
}

export function YearPage() {
  const { year } = useParams<{ year: string }>()
  const canonical = resolveYearParam(year)
  if (!year || year !== canonical) {
    return <Navigate to={`/year/${canonical}`} replace />
  }

  return (
    <PlaceholderPage
      pageTestId="year-page"
      kicker="计划 · 年视图"
      title="年计划"
      description="把一整年的期待，放在可以看见的地方。"
      emblem="年"
      facts={[{ label: '年份', value: String(Number(year)), testId: 'year-key' }]}
      hint="年度目标、年度总结和年度习惯聚合会在后续阶段接入；当前显示所选年份。"
    />
  )
}

export function ModulePage() {
  const { moduleKey } = useParams<{ moduleKey: string }>()

  if (!moduleKey || !isPlannerModuleKey(moduleKey)) {
    return <Navigate to="/" replace />
  }

  const module = PRESET_MODULES.find((item) => item.key === moduleKey)
  if (!module) {
    return <Navigate to="/" replace />
  }

  return (
    <PlaceholderPage
      pageTestId="module-page"
      kicker="记录模块"
      title={`${module.name}记录`}
      description={`把关于${module.name}的片段，慢慢收进自己的时间线。`}
      emblem={module.name.slice(-1)}
      facts={[{ label: '模块', value: module.name, testId: 'module-key' }]}
      hint="记录列表、表单、筛选和附件会在后续阶段接入；这里先为这个模块留好入口。"
    />
  )
}

export function FinancePage() {
  return (
    <PlaceholderPage
      pageTestId="finance-page"
      kicker="记录模块"
      title="财务记录"
      description="把每一笔日常收支，安静地放在一起。"
      emblem="财"
      hint="收支录入、筛选、月度汇总和图表会在后续阶段接入。"
    />
  )
}

export function WishesPage() {
  return (
    <PlaceholderPage
      pageTestId="wishes-page"
      kicker="心愿"
      title="心愿"
      description="把想要完成的事写下来，等它慢慢开花。"
      emblem="愿"
      hint="心愿列表、触发条件和达成状态会在后续阶段接入。"
    />
  )
}

export function MatrixPage() {
  return (
    <PlaceholderPage
      pageTestId="monthly-matrix-page"
      kicker="月度打卡表"
      title="月度打卡表"
      description="用一张表，看见一个月里一点一滴的坚持。"
      emblem="表"
      hint="习惯与日期的打卡矩阵会在后续阶段接入。"
    />
  )
}

export function SettingsPage() {
  return (
    <PlaceholderPage
      pageTestId="settings-page"
      kicker="设置"
      title="设置"
      description="让这个计划本更贴合你的使用习惯。"
      emblem="设"
      hint="主题、备份目录、导出和计划本信息会在后续阶段接入。"
    />
  )
}

export function DayIndexRedirect(): ReactNode {
  return <Navigate to={`/day/${todayKey()}`} replace />
}

export function WeekIndexRedirect(): ReactNode {
  return <Navigate to={`/week/${todayKey()}`} replace />
}

export function MonthIndexRedirect(): ReactNode {
  return <Navigate to={`/month/${currentMonthKey()}`} replace />
}

export function YearIndexRedirect(): ReactNode {
  return <Navigate to={`/year/${new Date().getFullYear()}`} replace />
}
