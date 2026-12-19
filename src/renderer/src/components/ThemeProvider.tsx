import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  resolveTheme,
  themeVariables,
  type ResolvedTheme,
  type ThemeBase,
  type ThemeSettings
} from '../../../shared/theme'

interface ThemeContextValue {
  settings: ThemeSettings
  resolved: ResolvedTheme
  ready: boolean
  applyTheme: (base: ThemeBase, schemeId: string) => void
  refresh: () => Promise<void>
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) {
    throw new Error('useTheme 必须在 ThemeProvider 内使用')
  }
  return value
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<ThemeSettings>({ base: 'light', schemeId: '' })
  const [ready, setReady] = useState(false)
  const resolved = useMemo(
    () => resolveTheme(settings.base, settings.schemeId),
    [settings.base, settings.schemeId]
  )

  useEffect(() => {
    const variables = themeVariables(resolved)
    const root = document.documentElement
    for (const [name, value] of Object.entries(variables)) {
      root.style.setProperty(name, value)
    }
    root.dataset.theme = resolved.isDark ? 'dark' : 'light'
    root.dataset.themeBase = settings.base
    root.dataset.themeScheme = settings.schemeId || 'none'
  }, [resolved, settings.base, settings.schemeId])

  useEffect(() => {
    let active = true
    void window.planner.settings
      .get()
      .then((result) => {
        if (!active) return
        if (result.ok) {
          setSettings({ base: result.data.themeBase, schemeId: result.data.themeScheme })
        } else {
          console.error('[theme] Failed to load theme settings', result.error)
        }
      })
      .catch((error: unknown) => {
        console.error('[theme] Failed to load theme settings', error)
      })
      .finally(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  const applyTheme = (base: ThemeBase, schemeId: string): void => {
    setSettings({ base, schemeId })
  }

  const refresh = async (): Promise<void> => {
    const result = await window.planner.settings.get()
    if (result.ok) {
      setSettings({ base: result.data.themeBase, schemeId: result.data.themeScheme })
    }
  }

  const antdConfig = useMemo(
    () => ({
      algorithm: resolved.isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      token: {
        colorPrimary: resolved.primary,
        colorInfo: resolved.primary,
        colorSuccess: resolved.primary,
        colorWarning: resolved.secondary,
        colorError: resolved.danger,
        colorBgLayout: resolved.background,
        colorBgContainer: resolved.panel,
        colorBgElevated: resolved.panel,
        colorText: resolved.text,
        colorTextSecondary: resolved.muted,
        colorBorder: `rgba(${resolved.textRgb}, 0.12)`,
        colorBorderSecondary: `rgba(${resolved.textRgb}, 0.12)`,
        borderRadius: 12,
        fontFamily: '"PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif'
      }
    }),
    [resolved]
  )

  const value = useMemo<ThemeContextValue>(
    () => ({ settings, resolved, ready, applyTheme, refresh }),
    [settings, resolved, ready]
  )

  return (
    <ThemeContext.Provider value={value}>
      <ConfigProvider locale={zhCN} theme={antdConfig}>
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </ThemeContext.Provider>
  )
}
