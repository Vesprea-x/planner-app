import { useEffect, useState } from 'react'
import { Alert, Card, Descriptions, Spin, Tag } from 'antd'
import type { AppInfo, DatabaseStatus } from '../../shared/ipc'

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

  const isReady = !state.loading && !state.error && state.info !== undefined && state.status !== undefined

  return (
    <div className="m0-page">
      <div className="m0-ring m0-ring-one" aria-hidden="true" />
      <div className="m0-ring m0-ring-two" aria-hidden="true" />

      <div className="m0-frame">
        <header className="m0-hero">
          <div className="m0-eyebrow">
            <span className="m0-dot" />
            本地优先 · 桌面计划本
          </div>

          <div className="m0-hero-row">
            <div>
              <h1 className="m0-title" data-testid="app-title">
                电子计划本
              </h1>
              <p className="m0-tagline">把日子写轻一点，把计划放在自己手里。</p>
            </div>
            <div className="m0-flower" aria-hidden="true">
              ✿
            </div>
          </div>

          <p className="m0-lead">
            工程骨架已经就绪：数据只保存在这台电脑，后续的日历、计划、习惯与记录都会从这里展开。
          </p>
        </header>

        {state.loading && (
          <div className="m0-loading" data-testid="startup-loading">
            <Spin size="large" />
            <span>正在检查本地数据…</span>
          </div>
        )}

        {state.error && (
          <div data-testid="startup-error">
            <Alert
              type="error"
              showIcon
              banner
              message="启动检查失败"
              description={state.error}
            />
          </div>
        )}

        {isReady && state.info && state.status && (
          <main className="m0-board">
            <Card className="m0-card" variant="borderless">
              <div className="m0-card-head">
                <div>
                  <div className="m0-card-kicker">本机数据</div>
                  <h2 className="m0-card-title">本地数据库已就绪</h2>
                </div>
                <Tag color="success">运行正常</Tag>
              </div>

              <p className="m0-card-desc">
                所有核心数据都会写入本机 SQLite 数据库；附件使用相对路径保存，便于完整备份。
              </p>

              <Descriptions
                className="m0-descriptions"
                column={1}
                size="small"
                colon={false}
                items={[
                  {
                    key: 'app-version',
                    label: '应用版本',
                    children: <span className="m0-value">{state.info.version}</span>
                  },
                  {
                    key: 'database-path',
                    label: '数据库位置',
                    children: (
                      <code className="m0-path" data-testid="database-path">
                        {state.info.databasePath}
                      </code>
                    )
                  },
                  {
                    key: 'schema-version',
                    label: 'Schema 版本',
                    children: (
                      <span className="m0-value" data-testid="schema-version">
                        {state.status.schemaVersion}
                      </span>
                    )
                  },
                  {
                    key: 'journal-mode',
                    label: '日志模式',
                    children: (
                      <span className="m0-value">
                        {state.status.journalMode.toUpperCase()}
                      </span>
                    )
                  },
                  {
                    key: 'foreign-keys',
                    label: '外键约束',
                    children: (
                      <span className="m0-value">
                        {state.status.foreignKeysEnabled ? '已开启' : '未开启'}
                      </span>
                    )
                  },
                  {
                    key: 'table-count',
                    label: '数据表数量',
                    children: (
                      <span className="m0-value" data-testid="table-count">
                        {state.status.tables.length} 张
                      </span>
                    )
                  }
                ]}
              />
            </Card>

            <Card className="m0-card m0-card-secondary" variant="borderless">
              <div className="m0-card-kicker">启动环境</div>
              <h2 className="m0-card-title">准备好，慢慢开始</h2>

              <div className="m0-runtime-grid" aria-label="运行时版本">
                <div className="m0-runtime-item">
                  <span>Electron</span>
                  <strong>{state.info.runtimeVersions.electron}</strong>
                </div>
                <div className="m0-runtime-item">
                  <span>Chromium</span>
                  <strong>{state.info.runtimeVersions.chrome}</strong>
                </div>
                <div className="m0-runtime-item">
                  <span>Node</span>
                  <strong>{state.info.runtimeVersions.node}</strong>
                </div>
              </div>

              <ul className="m0-checks">
                <li>数据目录独立存放，不写入安装目录。</li>
                <li>数据库与界面之间只通过受控的本地接口通信。</li>
                <li>页面运行在隔离的渲染环境中，不直接访问文件系统。</li>
                <li>应用运行时不需要联网，也不依赖外部账号。</li>
              </ul>

              <div className="m0-note">
                <span className="m0-note-mark">✦</span>
                从今天开始，认真记录每一件小事。
              </div>
            </Card>
          </main>
        )}

        <footer className="m0-footer">本地优先 · 无需账号 · 无需联网</footer>
      </div>
    </div>
  )
}
