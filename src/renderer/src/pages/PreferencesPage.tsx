import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import type { ModuleDefinition } from '../../../shared/modules'
import { notifyModulesChanged } from '../navigation'
import { PreferencesPanel } from '../components/PreferencesPanel'
import { NotebookQuickInput } from '../components/NotebookQuickInput'
import { CustomModuleEditor } from './SettingsPage'

/**
 * Appearance, backup, export and custom module management still live here, but
 * the old “设置” page is no longer part of the main navigation. Habits and
 * rewards moved to their own page, and the diary took the old settings slot.
 */
export function PreferencesPage() {
  const [modules, setModules] = useState<ModuleDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [moduleEditing, setModuleEditing] = useState(false)
  const [moduleDeleteTarget, setModuleDeleteTarget] = useState<ModuleDefinition | null>(null)
  const [moduleDeleteFiles, setModuleDeleteFiles] = useState(false)
  const [moduleDeleteBusy, setModuleDeleteBusy] = useState(false)
  const [moduleDeleteError, setModuleDeleteError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.modules.getDefinitions()
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setModules(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '偏好设置加载失败')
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
  }, [reloadToken])

  async function quickCreateModule(name: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await window.planner.modules.createCustomModule({ name, fields: [] })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setModules(result.data)
    setPageError(null)
    notifyModulesChanged()
  }

  async function confirmModuleDelete(): Promise<void> {
    if (!moduleDeleteTarget) {
      return
    }
    setModuleDeleteError(null)
    setModuleDeleteBusy(true)
    try {
      const result = await window.planner.modules.deleteCustomModule({
        moduleKey: moduleDeleteTarget.key,
        deleteFiles: moduleDeleteFiles
      })
      if (!result.ok) {
        setModuleDeleteError(result.error.message)
        return
      }
      setModules(result.data)
      setModuleDeleteTarget(null)
      setModuleDeleteFiles(false)
      notifyModulesChanged()
    } finally {
      setModuleDeleteBusy(false)
    }
  }

  function moduleCreated(next: ModuleDefinition[]): void {
    setModules(next)
    setModuleEditing(false)
    notifyModulesChanged()
  }

  const customModules = modules.filter((module) => module.kind === 'custom')

  return (
    <section className="page-surface period-page settings-page preferences-page" data-testid="preferences-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">计划本设置</p>
          <h2 className="page-title" data-testid="page-title">
            偏好设置
          </h2>
          <p className="page-lead">把主题、备份和记录方式调成你喜欢的样子。</p>
        </div>
        <div className="page-heading-side">
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {pageError && (
        <Alert
          className="settings-page-error"
          type="error"
          showIcon
          message="操作没有完成"
          description={pageError}
          closable
          onClose={() => setPageError(null)}
        />
      )}

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="preferences-loading">
          <Spin />
          <span>正在整理偏好设置…</span>
        </div>
      ) : error ? (
        <div className="period-panel period-error-panel" data-testid="preferences-error">
          <Alert type="error" showIcon message="偏好设置加载失败" description={error} />
          <button
            type="button"
            className="period-action-button"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      ) : (
        <div className="settings-grid">
          <section
            className="period-panel settings-panel custom-module-settings-panel"
            data-testid="module-settings-panel"
          >
            <header className="period-panel-heading">
              <div>
                <p className="period-panel-kicker">自己的记录方式</p>
                <h3>记录模块</h3>
              </div>
              <div className="period-panel-aside">
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="custom-module-add"
                  onClick={() => setModuleEditing(true)}
                >
                  添加模块
                </button>
              </div>
            </header>

            {customModules.length === 0 ? (
              <div className="period-empty-notebook" data-testid="custom-module-empty">
                <p>还没有自定义模块。把正在坚持的小事情也写进来吧。</p>
                <NotebookQuickInput
                  testId="custom-module-empty-quick"
                  inputTestId="custom-module-empty-input"
                  ariaLabel="快速写下第一个自定义模块名称"
                  placeholder="写一个模块名，如 咖啡手记…"
                  hint="回车或点别处保存为只使用固定字段的模块；自定义字段可点添加模块。"
                  onSubmit={quickCreateModule}
                />
              </div>
            ) : (
              <div className="settings-list" data-testid="custom-module-list">
                {customModules.map((module) => (
                  <article
                    className="settings-item"
                    data-testid={`custom-module-row-${module.id}`}
                    key={module.id}
                  >
                    <div className="settings-item-main">
                      <h4>{module.name}</h4>
                      <div className="settings-chip-row">
                        <span className="settings-chip">自定义模块</span>
                        <span className="settings-chip">
                          {module.fields.length > 0
                            ? `${module.fields.length} 个自定义字段`
                            : '只使用固定字段'}
                        </span>
                      </div>
                      <p className="settings-item-meta">
                        自定义字段：
                        {module.fields.length > 0
                          ? module.fields.map((field) => field.label).join('、')
                          : '暂无，使用名称、日期、感悟和附件'}
                      </p>
                    </div>
                    <div className="settings-item-actions">
                      <button
                        type="button"
                        className="settings-link-button is-danger"
                        data-testid={`custom-module-delete-${module.id}`}
                        onClick={() => {
                          setModuleDeleteTarget(module)
                          setModuleDeleteFiles(false)
                          setModuleDeleteError(null)
                        }}
                      >
                        删除
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <p className="custom-module-note">
              阅读、观影、运动、美食、学习、旅行和财务是内置模块，不能删除。
            </p>
          </section>

          <PreferencesPanel />
        </div>
      )}

      {moduleEditing && (
        <CustomModuleEditor
          onCancel={() => setModuleEditing(false)}
          onSaved={moduleCreated}
        />
      )}

      {moduleDeleteTarget && (
        <div
          className="module-modal-backdrop"
          data-testid="custom-module-delete-backdrop"
        >
          <div
            className="module-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-module-delete-title"
            data-testid="custom-module-delete-dialog"
          >
            <h3 id="custom-module-delete-title">删除模块</h3>
            <p className="module-modal-note">
              确定删除“{moduleDeleteTarget.name}”模块吗？模块中的记录会一起删除，
              删除后不能恢复。
            </p>
            <label className="module-checkbox-line">
              <input
                type="checkbox"
                data-testid="custom-module-delete-files"
                checked={moduleDeleteFiles}
                onChange={(event) => setModuleDeleteFiles(event.target.checked)}
              />
              <span>同时删除附件文件（未勾选时保留磁盘文件）</span>
            </label>
            {moduleDeleteError && (
              <div className="module-form-error" role="alert" data-testid="custom-module-delete-error">
                {moduleDeleteError}
              </div>
            )}
            <div className="module-modal-actions">
              <button
                type="button"
                className="settings-link-button"
                data-testid="custom-module-delete-cancel"
                disabled={moduleDeleteBusy}
                onClick={() => {
                  setModuleDeleteTarget(null)
                  setModuleDeleteError(null)
                }}
              >
                取消
              </button>
              <button
                type="button"
                className="module-delete-confirm"
                data-testid="custom-module-delete-confirm"
                disabled={moduleDeleteBusy}
                onClick={() => void confirmModuleDelete()}
              >
                {moduleDeleteBusy ? '删除中…' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="settings-footnote">主题、备份和导出只作用于这台电脑上的计划本数据。</p>
    </section>
  )
}
