import { useEffect, useState } from 'react'
import { useTheme } from './ThemeProvider'
import {
  resolveTheme,
  THEME_BASE_OPTIONS,
  THEME_SCHEMES,
  type ThemeBase
} from '../../../shared/theme'
import type { BackupStatus, SettingsData } from '../../../shared/settings'

type ThemeChoice = { base: ThemeBase; schemeId: string }

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function backupSummary(result: BackupStatus['lastResult']): string {
  if (!result) return '尚未运行备份'
  const parts = [
    result.created ? `已创建 ${result.fileName}` : `${result.fileName} 今天已经存在`,
    result.deletedFiles.length > 0 ? `清理 ${result.deletedFiles.length} 份旧备份` : ''
  ]
  return parts.filter(Boolean).join('，')
}

export function PreferencesPanel() {
  const { applyTheme } = useTheme()
  const [data, setData] = useState<SettingsData | null>(null)
  const [backupStatus, setBackupStatus] = useState<BackupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const [themeChoice, setThemeChoice] = useState<ThemeChoice>({ base: 'light', schemeId: '' })
  const [themeBusy, setThemeBusy] = useState(false)
  const [themeError, setThemeError] = useState<string | null>(null)
  const [themeNotice, setThemeNotice] = useState<string | null>(null)

  const [backupDraft, setBackupDraft] = useState('')
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [backupNotice, setBackupNotice] = useState<string | null>(null)

  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(null)
    void Promise.all([
      window.planner.settings.get(),
      window.planner.settings.getBackupStatus()
    ])
      .then(([settingsResult, statusResult]) => {
        if (!active) return
        if (!settingsResult.ok) {
          setLoadError(settingsResult.error.message)
          return
        }
        setData(settingsResult.data)
        setThemeChoice({
          base: settingsResult.data.themeBase,
          schemeId: settingsResult.data.themeScheme
        })
        setBackupDraft(settingsResult.data.backupDirectory)
        if (statusResult.ok) {
          setBackupStatus(statusResult.data)
        } else {
          setLoadError(statusResult.error.message)
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(messageOf(error))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  async function refreshBackupStatus(): Promise<void> {
    const result = await window.planner.settings.getBackupStatus()
    if (result.ok) {
      setBackupStatus(result.data)
    }
  }

  async function chooseTheme(nextBase: ThemeBase, nextScheme: string): Promise<void> {
    if (themeBusy) return
    setThemeBusy(true)
    setThemeError(null)
    setThemeNotice(null)
    try {
      const result = await window.planner.settings.setTheme({
        base: nextBase,
        schemeId: nextScheme
      })
      if (!result.ok) {
        setThemeError(result.error.message)
        return
      }
      setData(result.data)
      setThemeChoice({ base: result.data.themeBase, schemeId: result.data.themeScheme })
      applyTheme(result.data.themeBase, result.data.themeScheme)
      setThemeNotice('主题已应用并保存')
    } catch (error) {
      setThemeError(messageOf(error))
    } finally {
      setThemeBusy(false)
    }
  }

  async function saveBackupDirectory(directory: string): Promise<void> {
    if (backupBusy) return
    setBackupBusy(true)
    setBackupError(null)
    setBackupNotice(null)
    try {
      const result = await window.planner.settings.setBackupDirectory({ directory })
      if (!result.ok) {
        setBackupError(result.error.message)
        return
      }
      setData(result.data.settings)
      setBackupDraft(result.data.settings.backupDirectory)
      setBackupNotice(backupSummary(result.data.backup))
      await refreshBackupStatus()
    } catch (error) {
      setBackupError(messageOf(error))
    } finally {
      setBackupBusy(false)
    }
  }

  async function runBackupNow(): Promise<void> {
    if (backupBusy) return
    setBackupBusy(true)
    setBackupError(null)
    setBackupNotice(null)
    try {
      const result = await window.planner.settings.runBackup()
      if (!result.ok) {
        setBackupError(result.error.message)
        await refreshBackupStatus()
        return
      }
      setBackupNotice(backupSummary(result.data))
      await refreshBackupStatus()
    } catch (error) {
      setBackupError(messageOf(error))
    } finally {
      setBackupBusy(false)
    }
  }

  async function runExport(kind: 'json' | 'csv'): Promise<void> {
    if (exportBusy) return
    setExportBusy(true)
    setExportError(null)
    setExportNotice(null)
    try {
      const result =
        kind === 'json'
          ? await window.planner.settings.exportJson()
          : await window.planner.settings.exportCsv()
      if (!result.ok) {
        setExportError(result.error.message)
        return
      }
      if (result.data.canceled) {
        setExportNotice('已取消导出')
      } else {
        setExportNotice(`已导出到：${result.data.path}`)
      }
    } catch (error) {
      setExportError(messageOf(error))
    } finally {
      setExportBusy(false)
    }
  }

  const selectedSchemeName =
    THEME_SCHEMES.find((scheme) => scheme.id === themeChoice.schemeId)?.name ?? '基础配色'
  const baseLabel = THEME_BASE_OPTIONS.find((item) => item.id === themeChoice.base)?.label ?? ''

  return (
    <section
      className="period-panel settings-panel settings-preferences-panel"
      data-testid="settings-preferences"
      aria-labelledby="settings-preferences-title"
    >
      <header className="period-panel-heading">
        <div>
          <p className="period-panel-kicker">把书写环境调成喜欢的样子</p>
          <h3 id="settings-preferences-title">主题、备份与导出</h3>
        </div>
        <div className="period-panel-aside">
          <span className="settings-chip" data-testid="theme-current-name">
            {baseLabel} · {selectedSchemeName}
          </span>
        </div>
      </header>

      {loading && !data ? (
        <p className="settings-item-meta" data-testid="settings-preferences-loading">
          正在读取主题和备份设置…
        </p>
      ) : null}

      {loadError && !data ? (
        <div
          className="settings-inline-error"
          role="alert"
          data-testid="settings-preferences-error"
        >
          <span>{loadError}</span>
          <button
            type="button"
            className="settings-link-button"
            data-testid="settings-preferences-retry"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新读取
          </button>
        </div>
      ) : null}

      {data ? (
        <div className="preferences-grid">
          <div className="preferences-card" data-testid="theme-preferences">
            <h4>外观主题</h4>
            <p className="settings-item-meta">
              选择基础档和配色方案；深色基础档会自动按规则压暗、反转背景，并保证正文可读。
            </p>

            <div className="theme-base-options" role="group" aria-label="基础主题">
              {THEME_BASE_OPTIONS.map((option) => {
                const active = themeChoice.base === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`theme-base-button${active ? ' is-active' : ''}`}
                    data-testid={`theme-base-${option.id}`}
                    aria-pressed={active}
                    disabled={themeBusy}
                    onClick={() => void chooseTheme(option.id, themeChoice.schemeId)}
                  >
                    <span
                      className="theme-base-dot"
                      style={{ background: option.palette.background }}
                    />
                    {option.label}
                  </button>
                )
              })}
            </div>

            <div className="theme-scheme-grid" role="group" aria-label="配色方案">
              <button
                type="button"
                className={`theme-scheme-button${themeChoice.schemeId === '' ? ' is-active' : ''}`}
                data-testid="theme-scheme-none"
                aria-pressed={themeChoice.schemeId === ''}
                disabled={themeBusy}
                onClick={() => void chooseTheme(themeChoice.base, '')}
              >
                <span className="theme-scheme-name">基础配色</span>
                <span className="theme-swatch-row" aria-hidden="true">
                  <span
                    className="theme-swatch"
                    style={{ background: resolveTheme(themeChoice.base, '').primary }}
                  />
                  <span
                    className="theme-swatch"
                    style={{ background: resolveTheme(themeChoice.base, '').secondary }}
                  />
                  <span
                    className="theme-swatch"
                    style={{ background: resolveTheme(themeChoice.base, '').background }}
                  />
                </span>
              </button>
              {THEME_SCHEMES.map((scheme) => {
                const preview = resolveTheme(themeChoice.base, scheme.id)
                const active = themeChoice.schemeId === scheme.id
                return (
                  <button
                    key={scheme.id}
                    type="button"
                    className={`theme-scheme-button${active ? ' is-active' : ''}`}
                    data-testid={`theme-scheme-${scheme.id}`}
                    aria-pressed={active}
                    title={`${scheme.name}${scheme.kind === 'tri' ? ' · 三色' : ' · 双色'}`}
                    disabled={themeBusy}
                    onClick={() => void chooseTheme(themeChoice.base, scheme.id)}
                  >
                    <span className="theme-scheme-name">{scheme.name}</span>
                    <span className="theme-swatch-row" aria-hidden="true">
                      <span className="theme-swatch" style={{ background: preview.primary }} />
                      <span className="theme-swatch" style={{ background: preview.secondary }} />
                      <span className="theme-swatch" style={{ background: preview.background }} />
                    </span>
                  </button>
                )
              })}
            </div>

            {themeError && (
              <div className="settings-inline-error" role="alert" data-testid="theme-error">
                {themeError}
              </div>
            )}
            <p className="settings-item-meta" data-testid="theme-save-status" aria-live="polite">
              {themeBusy ? '正在应用主题…' : themeNotice ?? '选择后立即生效并保存'}
            </p>
          </div>

          <div className="preferences-card" data-testid="backup-preferences">
            <h4>本地备份</h4>
            <p className="settings-item-meta">
              每天首次打开应用时自动生成一份数据库备份，按本地日期命名；最多保留最近 7 份同名前缀备份。
            </p>

            <label className="module-field">
              <span className="module-field-label">备份目录</span>
              <input
                type="text"
                className="module-field-input"
                data-testid="backup-directory-input"
                placeholder={data.defaultBackupDirectory}
                value={backupDraft}
                onChange={(event) => setBackupDraft(event.target.value)}
              />
            </label>
            <div className="preferences-actions">
              <button
                type="button"
                className="period-action-button"
                data-testid="backup-directory-save"
                disabled={backupBusy}
                onClick={() => void saveBackupDirectory(backupDraft.trim())}
              >
                应用目录并备份
              </button>
              <button
                type="button"
                className="settings-link-button"
                data-testid="backup-directory-reset"
                disabled={backupBusy}
                onClick={() => void saveBackupDirectory('')}
              >
                使用默认目录
              </button>
              <button
                type="button"
                className="settings-link-button"
                data-testid="backup-run"
                disabled={backupBusy}
                onClick={() => void runBackupNow()}
              >
                立即备份
              </button>
            </div>

            <dl className="preferences-facts">
              <div>
                <dt>当前目录</dt>
                <dd data-testid="backup-effective-directory">
                  {data.effectiveBackupDirectory}
                </dd>
              </div>
              <div>
                <dt>今日备份</dt>
                <dd data-testid="backup-status-file">
                  {backupStatus?.fileName ?? '—'}
                </dd>
              </div>
              <div>
                <dt>状态</dt>
                <dd data-testid="backup-status-exists">
                  {backupStatus?.exists ? '今日备份已生成' : '今日尚未备份'}
                </dd>
              </div>
              <div>
                <dt>最近结果</dt>
                <dd data-testid="backup-status-result">
                  {backupSummary(backupStatus?.lastResult ?? null)}
                </dd>
              </div>
            </dl>

            {backupStatus?.lastError && (
              <div className="settings-inline-error" role="alert" data-testid="backup-last-error">
                {backupStatus.lastError}
              </div>
            )}
            {backupError && (
              <div className="settings-inline-error" role="alert" data-testid="backup-error">
                {backupError}
              </div>
            )}
            <p className="settings-item-meta" data-testid="backup-save-status" aria-live="polite">
              {backupBusy ? '正在处理备份…' : backupNotice ?? ''}
            </p>

            <h4 className="preferences-subheading">导出与备份文件</h4>
            <p className="settings-item-meta" data-testid="export-attachment-notice">
              JSON 导出包含全部业务数据；附件只记录相对路径，需另行备份。
            </p>
            <div className="preferences-actions">
              <button
                type="button"
                className="period-action-button"
                data-testid="export-json"
                disabled={exportBusy}
                onClick={() => void runExport('json')}
              >
                导出 JSON 备份
              </button>
              <button
                type="button"
                className="settings-link-button"
                data-testid="export-csv"
                disabled={exportBusy}
                onClick={() => void runExport('csv')}
              >
                导出财务 CSV
              </button>
            </div>
            <p className="settings-item-meta" data-testid="export-status" aria-live="polite">
              {exportBusy ? '正在导出…' : exportNotice ?? '导出时会弹出保存位置选择'}
            </p>
            {exportError && (
              <div className="settings-inline-error" role="alert" data-testid="export-error">
                {exportError}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}
