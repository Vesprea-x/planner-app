import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import type { ModuleDefinition } from '../../../shared/modules'
import { notifyModulesChanged } from '../navigation'
import { PreferencesPanel } from '../components/PreferencesPanel'
import { CustomModuleEditor } from './SettingsPage'

/**
 * Appearance, backup, export and record-module management still live here, but
 * the old “设置” page is no longer part of the main navigation. Habits and
 * rewards moved to their own page, and the diary took the old settings slot.
 */
export function PreferencesPage() {
  const [modules, setModules] = useState<ModuleDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [moduleEditorOpen, setModuleEditorOpen] = useState(false)
  const [moduleEditTarget, setModuleEditTarget] = useState<ModuleDefinition | null>(null)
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

  function openCreateModule(): void {
    setPageError(null)
    setModuleEditTarget(null)
    setModuleEditorOpen(true)
  }

  function openEditModule(module: ModuleDefinition): void {
    setPageError(null)
    setModuleEditTarget(module)
    setModuleEditorOpen(true)
  }

  function closeModuleEditor(): void {
    setModuleEditorOpen(false)
    setModuleEditTarget(null)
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
      setPageError(null)
      notifyModulesChanged()
    } finally {
      setModuleDeleteBusy(false)
    }
  }

  function moduleSaved(next: ModuleDefinition[]): void {
    setModules(next)
    closeModuleEditor()
    setPageError(null)
    notifyModulesChanged()
  }

  return (
    <section className="page-surface period-page settings-page preferences-page" data-testid="preferences-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">计划本设置</p>
          <h2 className="page-title" data-testid="page-title">
            偏好设置
          </h2>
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
          <span>正在加载偏好设置…</span>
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
                <h3>记录模块</h3>
              </div>
              <div className="period-panel-aside">
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="custom-module-add"
                  onClick={openCreateModule}
                >
                  添加模块
                </button>
              </div>
            </header>

            {modules.length === 0 ? (
              <div className="period-empty-notebook" data-testid="module-settings-empty">
                <p>还没有记录模块。</p>
              </div>
            ) : (
              <div className="settings-list" data-testid="module-settings-list">
                {modules.map((module) => (
                  <article
                    className="settings-item"
                    data-module-key={module.key}
                    data-module-kind={module.kind}
                    data-testid={`module-settings-row-${module.key}`}
                    key={module.id}
                  >
                    <div className="settings-item-main">
                      <h4>{module.name}</h4>
                      <div className="settings-chip-row">
                        <span className="settings-chip">
                          {module.kind === 'preset' ? '默认模块' : '自定义模块'}
                        </span>
                        <span className="settings-chip">
                          {module.fields.length > 0 ? `${module.fields.length} 个字段` : '固定字段'}
                        </span>
                      </div>
                      <p
                        className="settings-item-meta"
                        data-testid={`module-settings-description-${module.key}`}
                      >
                        {module.description}
                      </p>
                      {module.fields.length > 0 && (
                        <p className="settings-item-meta">
                          {module.fields.map((field) => field.label).join('、')}
                        </p>
                      )}
                    </div>
                    <div className="settings-item-actions">
                      <button
                        type="button"
                        className="settings-link-button"
                        data-testid={`module-settings-edit-${module.key}`}
                        onClick={() => openEditModule(module)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="settings-link-button is-danger"
                        data-testid={`module-settings-delete-${module.key}`}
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
          </section>

          <PreferencesPanel />
        </div>
      )}

      {moduleEditorOpen && (
        <CustomModuleEditor
          initialModule={moduleEditTarget ?? undefined}
          onCancel={closeModuleEditor}
          onSaved={moduleSaved}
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
    </section>
  )
}
