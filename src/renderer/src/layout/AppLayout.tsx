import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Layout, Menu } from 'antd'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { AppInfo, DatabaseStatus } from '../../../shared/ipc'
import type { ModuleDefinition } from '../../../shared/modules'
import { WishReminderHost } from '../components/WishReminderHost'
import {
  buildNavItems,
  getActiveNavKey,
  getNavPath,
  MODULES_CHANGED_EVENT
} from '../navigation'
import type { NavKey } from '../navigation'

const { Sider, Content } = Layout

export interface AppLayoutProps {
  info: AppInfo
  status: DatabaseStatus
  children: ReactNode
}

export function AppLayout({ info, status, children }: AppLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [customModules, setCustomModules] = useState<ModuleDefinition[]>([])
  const location = useLocation()
  const navigate = useNavigate()
  const activeKey = getActiveNavKey(location.pathname)

  useEffect(() => {
    let active = true

    async function loadModules(): Promise<void> {
      if (!window.planner) {
        return
      }
      try {
        const result = await window.planner.modules.getDefinitions()
        if (active && result.ok) {
          setCustomModules(result.data.filter((module) => module.kind === 'custom'))
        }
      } catch {
        // Navigation still works for built-in pages when module definitions cannot load.
      }
    }

    void loadModules()
    const handleModulesChanged = (): void => {
      void loadModules()
    }
    window.addEventListener(MODULES_CHANGED_EVENT, handleModulesChanged)
    return () => {
      active = false
      window.removeEventListener(MODULES_CHANGED_EVENT, handleModulesChanged)
    }
  }, [])

  const menuItems = useMemo(
    () =>
      buildNavItems(customModules).map((item) => ({
        key: item.key,
        title: item.label,
        icon: (
          <span className="nav-glyph" aria-hidden="true">
            {item.glyph}
          </span>
        ),
        label: <span data-testid={`nav-item-${item.key}`}>{item.label}</span>
      })),
    [customModules]
  )

  return (
    <Layout className="app-shell">
      <Sider
        className="app-sider"
        width={252}
        collapsedWidth={76}
        collapsed={collapsed}
        trigger={null}
        theme="light"
      >
        <div className="sider-inner">
          <Link className="brand" to="/" aria-label="回到首页日历">
            <span className="brand-flower" aria-hidden="true">
              ✿
            </span>
            <div className={collapsed ? 'brand-copy sr-only' : 'brand-copy'}>
              <h1 className="brand-title" data-testid="app-title">
                电子计划本
              </h1>
              <span className="brand-subtitle">本地手账</span>
            </div>
          </Link>

          <nav className="nav-region" aria-label="主导航">
            <Menu
              mode="inline"
              inlineCollapsed={collapsed}
              inlineIndent={10}
              selectedKeys={activeKey ? [activeKey] : []}
              items={menuItems}
              onClick={({ key }) => navigate(getNavPath(key as NavKey))}
              className="nav-menu"
            />
          </nav>

          {!collapsed && (
            <div className="sidebar-status" aria-label="本地数据状态">
              <div className="status-heading">
                <span className="status-dot" aria-hidden="true" />
                <span>本地数据已就绪</span>
                <span className="status-version">v{info.version}</span>
              </div>
              <div className="status-row">
                <span>Schema 版本</span>
                <strong data-testid="schema-version">{status.schemaVersion}</strong>
              </div>
              <code
                className="status-path"
                data-testid="database-path"
                title={info.databasePath}
              >
                {info.databasePath}
              </code>
            </div>
          )}

          <Link
            to="/preferences"
            className="nav-preferences"
            data-testid="preferences-link"
            title="偏好设置"
            aria-label="偏好设置"
            aria-current={location.pathname === '/preferences' ? 'page' : undefined}
          >
            <span className="nav-glyph" aria-hidden="true">
              ⚙
            </span>
            {!collapsed && <span>偏好设置</span>}
          </Link>

          <button
            type="button"
            className="nav-toggle"
            data-testid="nav-collapse-toggle"
            aria-label={collapsed ? '展开导航' : '折叠导航'}
            title={collapsed ? '展开导航' : '折叠导航'}
            onClick={() => setCollapsed((value) => !value)}
          >
            <span aria-hidden="true">{collapsed ? '»' : '«'}</span>
            {!collapsed && <span>收起导航</span>}
          </button>
        </div>
      </Sider>

      <Content className="app-content">
        <div className="app-content-inner" data-testid="app-content">
          <WishReminderHost />
          {children}
        </div>
      </Content>
    </Layout>
  )
}
