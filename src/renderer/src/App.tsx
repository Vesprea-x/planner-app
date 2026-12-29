import { useEffect, useState, type ReactNode } from 'react'
import { Alert, Spin } from 'antd'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { AppInfo, DatabaseStatus } from '../../shared/ipc'
import { currentMonthKey, todayKey } from '../../shared/date'
import { AppLayout } from './layout/AppLayout'
import { DailyPage } from './pages/DailyPage'
import { DiaryPage } from './pages/DiaryPage'
import { FinancePage } from './pages/FinancePage'
import { HabitsPage } from './pages/HabitsPage'
import { HomeCalendar } from './pages/HomeCalendar'
import { MatrixPage } from './pages/MatrixPage'
import { MonthPage } from './pages/MonthPage'
import { ModulePage } from './pages/ModulePage'
import { PreferencesPage } from './pages/PreferencesPage'
import { WeekPage } from './pages/WeekPage'
import { WishesPage } from './pages/WishesPage'
import { YearPage } from './pages/YearPage'
function DayIndexRedirect(): ReactNode {
  return <Navigate to={`/day/${todayKey()}`} replace />
}

function WeekIndexRedirect(): ReactNode {
  return <Navigate to={`/week/${todayKey()}`} replace />
}

function MonthIndexRedirect(): ReactNode {
  return <Navigate to={`/month/${currentMonthKey()}`} replace />
}

function YearIndexRedirect(): ReactNode {
  return <Navigate to={`/year/${new Date().getFullYear()}`} replace />
}

interface StartupState {
  loading: boolean
  info?: AppInfo
  status?: DatabaseStatus
  error?: string
}

export function App() {
  const [state, setState] = useState<StartupState>({ loading: true })

  useEffect(() => {
    let active = true

    async function loadStartupState(): Promise<void> {
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }

        const [infoResult, statusResult] = await Promise.all([
          window.planner.app.getInfo(),
          window.planner.database.getStatus()
        ])

        if (!infoResult.ok) {
          throw new Error(infoResult.error.message)
        }
        if (!statusResult.ok) {
          throw new Error(statusResult.error.message)
        }

        if (active) {
          setState({
            loading: false,
            info: infoResult.data,
            status: statusResult.data
          })
        }
      } catch (error) {
        if (active) {
          setState({
            loading: false,
            error: error instanceof Error ? error.message : '未知错误'
          })
        }
      }
    }

    void loadStartupState()

    return () => {
      active = false
    }
  }, [])

  if (state.loading || state.error || !state.info || !state.status) {
    return (
      <div className="app-boot">
        <div className="boot-panel">
          <div className="boot-mark" aria-hidden="true">
            ✿
          </div>
          <h1 className="boot-title" data-testid="app-title">
            电子计划本
          </h1>

          {state.loading ? (
            <div className="boot-loading" data-testid="startup-loading">
              <Spin />
              <span>正在整理今天的计划本…</span>
            </div>
          ) : (
            <div className="boot-error" data-testid="startup-error">
              <Alert
                type="error"
                showIcon
                message="启动检查没有通过"
                description={state.error ?? '启动信息不完整'}
              />
              <button
                type="button"
                className="boot-retry"
                onClick={() => window.location.reload()}
              >
                重新检查
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const { info, status } = state

  return (
    <AppLayout info={info} status={status}>
      <Routes>
        <Route path="/" element={<HomeCalendar />} />
        <Route path="/habits" element={<HabitsPage />} />
        <Route path="/day" element={<DayIndexRedirect />} />
        <Route path="/day/:date" element={<DailyPage />} />
        <Route path="/week" element={<WeekIndexRedirect />} />
        <Route path="/week/:date" element={<WeekPage />} />
        <Route path="/month" element={<MonthIndexRedirect />} />
        <Route path="/month/:ym" element={<MonthPage />} />
        <Route path="/year" element={<YearIndexRedirect />} />
        <Route path="/year/:year" element={<YearPage />} />
        <Route path="/modules/:moduleKey" element={<ModulePage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/wishes" element={<WishesPage />} />
        <Route path="/matrix" element={<MatrixPage />} />
        <Route path="/diary" element={<DiaryPage />} />
        <Route path="/preferences" element={<PreferencesPage />} />
        <Route path="/settings" element={<Navigate to="/preferences" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  )
}
