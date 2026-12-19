import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Alert, Spin } from 'antd'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_RECORD,
  displayAttachmentName,
  isAllowedAttachmentName,
  type AttachmentPreview
} from '../../../shared/attachments'
import { todayKey } from '../../../shared/date'
import {
  getModuleDateField,
  getModulePresentation,
  getModuleTitleLabel,
  isCustomModuleKey,
  type ModuleDefinition,
  type ModuleItem,
  type ModulePageData
} from '../../../shared/modules'
import { isPlannerModuleKey } from '../navigation'
import { NotebookQuickInput } from '../components/NotebookQuickInput'

interface PendingAttachment {
  name: string
  data: Uint8Array
}

type EditorState = { mode: 'create' } | { mode: 'edit'; item: ModuleItem }

function toErrorText(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后再试'
}

function ModuleAttachmentGallery({ paths }: { paths: string[] }) {
  const signature = paths.join('|')
  const pathList = useMemo(() => (signature ? signature.split('|') : []), [signature])
  const [previews, setPreviews] = useState<(AttachmentPreview | null)[]>([])
  const [openError, setOpenError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadPreviews(): Promise<void> {
      const results = await Promise.all(
        pathList.map(async (path) => {
          if (!window.planner) {
            return null
          }
          const result = await window.planner.attachments.preview(path)
          return result.ok ? result.data : null
        })
      )
      if (active) {
        setPreviews(results)
      }
    }

    setPreviews([])
    void loadPreviews()

    return () => {
      active = false
    }
  }, [pathList])

  async function openAttachment(path: string): Promise<void> {
    if (!window.planner) {
      setOpenError('未检测到桌面桥接接口')
      return
    }
    const result = await window.planner.attachments.open(path)
    setOpenError(result.ok ? null : result.error.message)
  }

  return (
    <div className="module-attachment-gallery" data-testid="module-attachment-gallery">
      {pathList.map((path, index) => {
        const preview = previews[index]
        const label = preview?.name ?? displayAttachmentName(path)

        if (preview?.kind === 'image' && preview.dataUrl) {
          return (
            <figure
              className="module-attachment-image"
              data-testid={`module-attachment-image-${index}`}
              key={path}
            >
              <img src={preview.dataUrl} alt={label} />
              <figcaption>{label}</figcaption>
            </figure>
          )
        }

        return (
          <button
            className="module-attachment-file"
            data-testid={`module-attachment-open-${index}`}
            key={path}
            type="button"
            onClick={() => void openAttachment(path)}
          >
            {label}
          </button>
        )
      })}
      {openError && (
        <p className="module-attachment-error" role="alert" data-testid="module-attachment-open-error">
          {openError}
        </p>
      )}
    </div>
  )
}

function buildQuickAddExtra(module: ModuleDefinition, title: string): Record<string, string | number> {
  const today = todayKey()
  const presetDefaults: Readonly<Record<string, Record<string, string | number>>> = {
    books: { book_type: '未分类', finish_date: today },
    movies: { watch_type: '电影', watch_date: today },
    sports: { sport_type: '运动', sport_date: today, duration_minutes: 0 },
    food: { food_date: today, content: title },
    study: { study_content: title },
    travel: { travel_date: today, location: '待补充' }
  }

  if (module.kind === 'preset') {
    return { ...(presetDefaults[module.key] ?? {}) }
  }

  const extra: Record<string, string | number> = {}
  for (const field of module.fields) {
    if (!field.required) {
      continue
    }
    if (field.type === 'number') {
      extra[field.key] = 0
    } else if (field.type === 'date') {
      extra[field.key] = today
    } else if (field.type === 'select') {
      extra[field.key] = field.options?.[0] ?? ''
    } else if (field.key === 'content' || field.key === 'study_content') {
      extra[field.key] = title
    } else {
      extra[field.key] = '待补充'
    }
  }
  return extra
}

function ModuleNotebookEmpty({
  module,
  titleLabel,
  onAdd,
  onQuickCreate
}: {
  module: ModuleDefinition
  titleLabel: string
  onAdd: () => void
  onQuickCreate: (title: string) => Promise<void>
}) {
  return (
    <div className="module-empty-notebook" data-testid="module-empty">
      <p className="module-empty-copy">第一页还空着。</p>
      <NotebookQuickInput
        testId="module-empty-quick"
        inputTestId="module-empty-input"
        ariaLabel={`写下第一条${titleLabel}`}
        placeholder={`写第一条${titleLabel}…`}
        hint={`回车或点别处保存；也可以打开完整表单，补充${module.name}的其他信息。`}
        onSubmit={onQuickCreate}
      />
      <button
        className="period-action-button"
        data-testid="module-empty-add"
        type="button"
        onClick={onAdd}
      >
        打开完整表单
      </button>
      <p className="module-empty-hint">快速记录会先填好必要字段，之后仍可编辑。</p>
    </div>
  )
}

function ModuleEditor({
  module,
  item,
  onCancel,
  onSaved
}: {
  module: ModuleDefinition
  item?: ModuleItem
  onCancel: () => void
  onSaved: (data: ModulePageData) => void
}) {
  const titleLabel = getModuleTitleLabel(module.key)
  const semanticDateField = getModuleDateField(module)
  const hasBaseDate = semanticDateField === null
  const [title, setTitle] = useState(item?.title ?? '')
  const [recordDate, setRecordDate] = useState(item?.recordDate ?? todayKey())
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const field of module.fields) {
      const value = item?.extra[field.key]
      if (value !== undefined) {
        initial[field.key] = String(value)
      }
    }
    return initial
  })
  const [reflection, setReflection] = useState(item?.reflection ?? '')
  const [keptPaths, setKeptPaths] = useState<string[]>(item?.photoPaths ?? [])
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const remainingSlots = MAX_ATTACHMENTS_PER_RECORD - keptPaths.length - pendingFiles.length

  function setFieldValue(key: string, value: string): void {
    setValues((previous) => ({ ...previous, [key]: value }))
  }

  function removeExistingPath(index: number): void {
    setKeptPaths((previous) => previous.filter((_, currentIndex) => currentIndex !== index))
  }

  function removePendingFile(index: number): void {
    setPendingFiles((previous) => previous.filter((_, currentIndex) => currentIndex !== index))
  }

  async function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const selected = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''

    if (selected.length === 0) {
      return
    }
    if (selected.length > remainingSlots) {
      setError(`每条记录最多保存 ${MAX_ATTACHMENTS_PER_RECORD} 个附件`)
      return
    }

    const nextFiles: PendingAttachment[] = []
    for (const file of selected) {
      if (!isAllowedAttachmentName(file.name)) {
        setError(`不支持的附件类型：${file.name}`)
        return
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`附件“${file.name}”超过 20 MB 限制`)
        return
      }
      const data = new Uint8Array(await file.arrayBuffer())
      nextFiles.push({ name: file.name, data })
    }

    setError(null)
    setPendingFiles((previous) => [...previous, ...nextFiles])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (saving) {
      return
    }

    setError(null)
    setSaving(true)
    let importedPaths: string[] = []

    try {
      if (!window.planner) {
        throw new Error('未检测到桌面桥接接口')
      }

      if (pendingFiles.length > 0) {
        const importResult = await window.planner.attachments.importFiles({
          files: pendingFiles,
          existingCount: keptPaths.length
        })
        if (!importResult.ok) {
          throw new Error(importResult.error.message)
        }
        importedPaths = importResult.data.paths
      }

      const allPaths = [...keptPaths, ...importedPaths]
      const extra: Record<string, string> = {}
      for (const field of module.fields) {
        const value = values[field.key] ?? ''
        if (value !== '') {
          extra[field.key] = value
        }
      }

      const common = {
        moduleKey: module.key,
        title,
        extra,
        reflection,
        photoPaths: allPaths
      }
      const result = item
        ? await window.planner.modules.updateItem({
            id: item.id,
            ...common,
            recordDate: hasBaseDate ? recordDate : undefined
          })
        : await window.planner.modules.createItem({
            ...common,
            recordDate: hasBaseDate ? recordDate : undefined
          })

      if (!result.ok) {
        throw new Error(result.error.message)
      }

      onSaved(result.data)
    } catch (caught) {
      if (importedPaths.length > 0 && window.planner) {
        try {
          await window.planner.attachments.cleanup({ paths: importedPaths })
        } catch {
          // Best effort: creation/update failure cleanup should not hide the original error.
        }
      }
      setError(toErrorText(caught))
      setSaving(false)
    }
  }

  return (
    <form
      className="module-editor period-panel"
      data-testid="module-editor"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <div className="module-editor-heading">
        <div>
          <p className="period-panel-kicker">{item ? '修改记录' : '新的记录'}</p>
          <h3>{item ? `编辑${titleLabel}` : `新增${module.name}记录`}</h3>
        </div>
        <button
          className="module-form-cancel"
          data-testid="module-cancel"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          返回列表
        </button>
      </div>

      <div className="module-editor-fields">
        <label className="module-field" htmlFor="module-title-input">
          <span className="module-field-label">
            {titleLabel}
            <span className="module-required" aria-hidden="true"> *</span>
          </span>
          <input
            id="module-title-input"
            data-testid="module-title-input"
            type="text"
            value={title}
            placeholder={`请输入${titleLabel}`}
            onChange={(event) => setTitle(event.currentTarget.value)}
            disabled={saving}
          />
        </label>

        {hasBaseDate && (
          <label className="module-field" htmlFor="module-record-date">
            <span className="module-field-label">
              记录日期
              <span className="module-required" aria-hidden="true"> *</span>
            </span>
            <input
              id="module-record-date"
              data-testid="module-record-date"
              type="date"
              value={recordDate}
              onChange={(event) => setRecordDate(event.currentTarget.value)}
              disabled={saving}
            />
          </label>
        )}

        {module.fields.map((field) => {
          const inputId = `module-field-${field.key}`
          const label = (
            <span className="module-field-label">
              {field.label}
              {field.required && (
                <span className="module-required" aria-hidden="true"> *</span>
              )}
            </span>
          )

          if (field.type === 'textarea') {
            return (
              <label className="module-field module-field-wide" key={field.key} htmlFor={inputId}>
                {label}
                <textarea
                  id={inputId}
                  data-testid={inputId}
                  rows={3}
                  value={values[field.key] ?? ''}
                  placeholder={`请输入${field.label}`}
                  onChange={(event) => setFieldValue(field.key, event.currentTarget.value)}
                  disabled={saving}
                />
              </label>
            )
          }

          if (field.type === 'select') {
            return (
              <label className="module-field" key={field.key} htmlFor={inputId}>
                {label}
                <select
                  id={inputId}
                  data-testid={inputId}
                  value={values[field.key] ?? ''}
                  onChange={(event) => setFieldValue(field.key, event.currentTarget.value)}
                  disabled={saving}
                >
                  <option value="">请选择{field.label}</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            )
          }

          if (field.type === 'date') {
            return (
              <label className="module-field" key={field.key} htmlFor={inputId}>
                {label}
                <input
                  id={inputId}
                  data-testid={inputId}
                  type="date"
                  value={values[field.key] ?? ''}
                  onChange={(event) => setFieldValue(field.key, event.currentTarget.value)}
                  disabled={saving}
                />
              </label>
            )
          }

          if (field.type === 'number') {
            return (
              <label className="module-field" key={field.key} htmlFor={inputId}>
                {label}
                <input
                  id={inputId}
                  data-testid={inputId}
                  type="number"
                  min={field.key === 'duration_minutes' ? 0 : undefined}
                  step={field.key === 'duration_minutes' ? 1 : 'any'}
                  value={values[field.key] ?? ''}
                  placeholder={`请输入${field.label}`}
                  onChange={(event) => setFieldValue(field.key, event.currentTarget.value)}
                  disabled={saving}
                />
              </label>
            )
          }

          return (
            <label className="module-field" key={field.key} htmlFor={inputId}>
              {label}
              <input
                id={inputId}
                data-testid={inputId}
                type="text"
                value={values[field.key] ?? ''}
                placeholder={`请输入${field.label}`}
                onChange={(event) => setFieldValue(field.key, event.currentTarget.value)}
                disabled={saving}
              />
            </label>
          )
        })}

        <label className="module-field module-field-wide" htmlFor="module-reflection-input">
          <span className="module-field-label">感想</span>
          <textarea
            id="module-reflection-input"
            data-testid="module-reflection-input"
            rows={3}
            value={reflection}
            placeholder="可选：写下这件事带给你的想法"
            onChange={(event) => setReflection(event.currentTarget.value)}
            disabled={saving}
          />
        </label>
      </div>

      <div className="module-attachments">
        <div className="module-attachments-head">
          <div>
            <h4>附件</h4>
            <p className="module-hint">
              最多 {MAX_ATTACHMENTS_PER_RECORD} 个，单个不超过 20 MB；支持 jpg、jpeg、png、webp、gif、pdf、doc、docx、txt、md。
            </p>
          </div>
          <button
            className="period-action-button module-attachment-add"
            data-testid="module-attachment-add"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving || remainingSlots <= 0}
          >
            添加附件
          </button>
        </div>

        <input
          ref={fileInputRef}
          className="module-file-input"
          data-testid="module-attachment-input"
          type="file"
          accept={ATTACHMENT_ACCEPT}
          multiple
          aria-label="选择附件文件"
          onChange={(event) => void handleAttachmentChange(event)}
          disabled={saving}
        />

        <div className="module-attachment-chips">
          {keptPaths.map((path, index) => (
            <span className="module-attachment-chip" key={path}>
              {displayAttachmentName(path)}
              <button
                data-testid={`module-attachment-existing-remove-${index}`}
                type="button"
                onClick={() => removeExistingPath(index)}
                disabled={saving}
                aria-label={`移除附件 ${displayAttachmentName(path)}`}
              >
                移除
              </button>
            </span>
          ))}
          {pendingFiles.map((file, index) => (
            <span className="module-attachment-chip module-attachment-chip-pending" key={`${file.name}-${index}`}>
              {file.name}
              <button
                data-testid={`module-attachment-pending-remove-${index}`}
                type="button"
                onClick={() => removePendingFile(index)}
                disabled={saving}
                aria-label={`移除待上传附件 ${file.name}`}
              >
                移除
              </button>
            </span>
          ))}
          {keptPaths.length === 0 && pendingFiles.length === 0 && (
            <span className="module-attachment-empty">还没有附件</span>
          )}
        </div>
      </div>

      {error && (
        <p className="module-form-error" data-testid="module-form-error" role="alert">
          {error}
        </p>
      )}

      <div className="module-editor-actions">
        <button
          className="period-action-button"
          data-testid="module-save"
          type="submit"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存记录'}
        </button>
        <button
          className="module-form-cancel"
          data-testid="module-cancel-bottom"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          取消
        </button>
        <span className="module-hint module-save-hint">保存后，记录会按日期排在列表里。</span>
      </div>
    </form>
  )
}

function ModuleBoard({ moduleKey }: { moduleKey: string }) {
  const [data, setData] = useState<ModulePageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ModuleItem | null>(null)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [reloadVersion, setReloadVersion] = useState(0)

  const fallbackName = getModulePresentation(moduleKey)?.name ?? '自定义'
  const moduleName = data?.module.name ?? fallbackName
  const title = `${moduleName}记录`
  const titleLabel = data ? getModuleTitleLabel(data.module.key) : getModuleTitleLabel(moduleKey)

  useEffect(() => {
    let active = true

    async function loadPage(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.modules.getPage(moduleKey)
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setData(result.data)
        }
      } catch (caught) {
        if (active) {
          setData(null)
          setError(toErrorText(caught))
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void loadPage()

    return () => {
      active = false
    }
  }, [moduleKey, reloadVersion])

  useEffect(() => {
    setEditor(null)
    setDeleteTarget(null)
    setActionError(null)
  }, [moduleKey])

  function startCreate(): void {
    setActionError(null)
    setEditor({ mode: 'create' })
  }

  async function quickCreate(title: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    if (!data) {
      throw new Error('记录本还没有加载完成')
    }
    const semanticDateField = getModuleDateField(data.module)
    const quickExtra = buildQuickAddExtra(data.module, title)
    const result = await window.planner.modules.createItem({
      moduleKey: data.module.key,
      title,
      ...(semanticDateField ? {} : { recordDate: todayKey() }),
      extra: quickExtra
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setData(result.data)
    setActionError(null)
  }

  function startEdit(item: ModuleItem): void {
    setActionError(null)
    setEditor({ mode: 'edit', item })
  }

  function handleSaved(nextData: ModulePageData): void {
    setData(nextData)
    setEditor(null)
    setActionError(null)
  }

  function askDelete(item: ModuleItem): void {
    setActionError(null)
    setDeleteFiles(false)
    setDeleteTarget(item)
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget || deleteBusy) {
      return
    }
    if (!window.planner) {
      setActionError('未检测到桌面桥接接口')
      return
    }

    setDeleteBusy(true)
    try {
      const result = await window.planner.modules.deleteItem({
        moduleKey,
        id: deleteTarget.id,
        deleteFiles
      })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setData(result.data)
      setDeleteTarget(null)
    } catch (caught) {
      setActionError(toErrorText(caught))
      setDeleteTarget(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <section className="page-surface period-page module-page" data-testid="module-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">记录模块</p>
          <h2 className="page-title" data-testid="page-title">
            {title}
          </h2>
          <p className="page-lead">把关于{moduleName}的片段，慢慢收进自己的时间线。</p>
        </div>
        <div className="module-heading-side">
          <span className="module-key-chip" data-testid="module-key">
            {moduleName}
          </span>
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading && (
        <div className="period-loading-panel" data-testid="module-loading">
          <Spin />
          <span>正在翻开这本记录本…</span>
        </div>
      )}

      {!loading && error && (
        <div className="period-error-panel" data-testid="module-error">
          <Alert
            type="error"
            showIcon
            message="记录本暂时没有打开"
            description={error}
          />
          <button
            className="period-action-button"
            data-testid="module-retry"
            type="button"
            onClick={() => setReloadVersion((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <div className="module-body">
          {actionError && (
            <Alert
              className="module-action-error"
              data-testid="module-action-error"
              type="error"
              showIcon
              message={actionError}
            />
          )}

          {editor ? (
            <ModuleEditor
              key={editor.mode === 'edit' ? `edit-${editor.item.id}` : 'create'}
              module={data.module}
              item={editor.mode === 'edit' ? editor.item : undefined}
              onCancel={() => setEditor(null)}
              onSaved={handleSaved}
            />
          ) : (
            <>
              <div className="module-toolbar">
                <p className="module-count" data-testid="module-count">
                  {data.items.length === 0
                    ? '还没有记录'
                    : `共 ${data.items.length} 条记录，按日期从新到旧排列`}
                </p>
                <button
                  className="period-action-button"
                  data-testid="module-add"
                  type="button"
                  onClick={startCreate}
                >
                  ＋ 新增记录
                </button>
              </div>

              {data.items.length === 0 ? (
                <ModuleNotebookEmpty
                  module={data.module}
                  titleLabel={titleLabel}
                  onAdd={startCreate}
                  onQuickCreate={quickCreate}
                />
              ) : (
                <div className="module-list" data-testid="module-list">
                  {data.items.map((item) => (
                    <article
                      className="module-item period-panel"
                      data-testid={`module-item-${item.id}`}
                      key={item.id}
                    >
                      <div className="module-item-header">
                        <div>
                          <h3 data-testid={`module-item-title-${item.id}`}>{item.title}</h3>
                          <p className="module-item-date">
                            <time dateTime={item.recordDate}>{item.recordDate}</time>
                          </p>
                        </div>
                        <div className="module-item-actions">
                          <button
                            className="settings-link-button"
                            data-testid={`module-item-edit-${item.id}`}
                            type="button"
                            onClick={() => startEdit(item)}
                          >
                            编辑
                          </button>
                          <button
                            className="settings-link-button is-danger"
                            data-testid={`module-item-delete-${item.id}`}
                            type="button"
                            onClick={() => askDelete(item)}
                          >
                            删除
                          </button>
                        </div>
                      </div>

                      {data.module.fields.some((field) => item.extra[field.key] !== undefined) && (
                        <dl className="module-item-fields">
                          {data.module.fields.map((field) => {
                            const value = item.extra[field.key]
                            if (value === undefined) {
                              return null
                            }
                            return (
                              <div key={field.key}>
                                <dt>{field.label}</dt>
                                <dd>{String(value)}</dd>
                              </div>
                            )
                          })}
                        </dl>
                      )}

                      {item.reflection && (
                        <p className="module-item-reflection">{item.reflection}</p>
                      )}

                      {item.photoPaths.length > 0 && (
                        <ModuleAttachmentGallery paths={item.photoPaths} />
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {deleteTarget && (
            <div className="module-modal-backdrop" data-testid="module-delete-backdrop">
              <div
                className="module-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="module-delete-title"
                data-testid="module-delete-dialog"
              >
                <h3 id="module-delete-title">删除这条记录？</h3>
                <p>
                  “{deleteTarget.title}”删除后无法恢复。
                </p>
                <label className="module-checkbox-line" data-testid="module-delete-files-label">
                  <input
                    data-testid="module-delete-files"
                    type="checkbox"
                    checked={deleteFiles}
                    onChange={(event) => setDeleteFiles(event.currentTarget.checked)}
                    disabled={deleteBusy}
                  />
                  同时删除附件文件
                </label>
                <p className="module-hint">
                  不勾选时只解除附件引用；附件文件仍然留在本机附件目录中。
                </p>
                <div className="module-modal-actions">
                  <button
                    className="module-form-cancel"
                    data-testid="module-delete-cancel"
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    disabled={deleteBusy}
                  >
                    取消
                  </button>
                  <button
                    className="settings-link-button is-danger module-delete-confirm"
                    data-testid="module-delete-confirm"
                    type="button"
                    onClick={() => void confirmDelete()}
                    disabled={deleteBusy}
                  >
                    {deleteBusy ? '删除中…' : '确认删除'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function ModulePage() {
  const { moduleKey } = useParams<{ moduleKey: string }>()

  if (!moduleKey || (!isPlannerModuleKey(moduleKey) && !isCustomModuleKey(moduleKey))) {
    return <Navigate to="/" replace />
  }

  return <ModuleBoard moduleKey={moduleKey} />
}
