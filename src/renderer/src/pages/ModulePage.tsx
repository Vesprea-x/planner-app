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
  COVER_OFFSET_LIMIT,
  COVER_ZOOM_MAX,
  COVER_ZOOM_MIN,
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

interface PendingCover extends PendingAttachment {
  previewUrl: string
}

const COVER_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'
const COVER_IMAGE_NAME = /\.(?:jpe?g|png|webp|gif)$/i

function coverImageStyle(zoom: number, offsetX: number, offsetY: number): { transform: string } {
  return { transform: `translate(${offsetX}%, ${offsetY}%) scale(${zoom})` }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('封面图片读取失败'))
    reader.readAsDataURL(file)
  })
}

export function DefaultCoverArt() {
  return (
    <svg
      className="record-cover-default"
      viewBox="0 0 300 400"
      role="presentation"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="300" height="400" fill="#f3e7cf" />
      <circle cx="152" cy="162" r="118" fill="#e9d6af" opacity="0.72" />
      <g transform="translate(152 162)">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <ellipse
            key={angle}
            cx="0"
            cy="-67"
            rx="21"
            ry="52"
            fill={angle % 90 === 0 ? '#d4a144' : '#e1b75f'}
            transform={`rotate(${angle})`}
          />
        ))}
        <circle r="25" fill="#49786f" />
        <circle r="9" fill="#f2dba9" />
      </g>
      <path
        d="M58 294 C95 266 125 276 150 300 C184 332 220 331 252 300"
        fill="none"
        stroke="#b9a16f"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.8"
      />
      <ellipse cx="239" cy="94" rx="34" ry="55" fill="#6e978c" opacity="0.76" transform="rotate(28 239 94)" />
      <ellipse cx="66" cy="94" rx="23" ry="42" fill="#c88a6b" opacity="0.58" transform="rotate(-35 66 94)" />
    </svg>
  )
}

export function ModuleCoverArt({
  path,
  zoom,
  offsetX,
  offsetY
}: {
  path: string | null
  zoom: number
  offsetX: number
  offsetY: number
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!path || !window.planner) {
      setPreviewUrl(null)
      return
    }
    void window.planner.attachments.preview(path).then((result) => {
      if (active) {
        setPreviewUrl(result.ok ? result.data.dataUrl ?? null : null)
      }
    })
    return () => {
      active = false
    }
  }, [path])

  return (
    <span className="record-cover-frame">
      {previewUrl ? (
        <img
          className="record-cover-image"
          src={previewUrl}
          alt=""
          style={coverImageStyle(zoom, offsetX, offsetY)}
        />
      ) : (
        <DefaultCoverArt />
      )}
    </span>
  )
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
    </div>
  )
}

function ModuleEditor({
  module,
  item,
  onCancel,
  onSaved,
  onDelete
}: {
  module: ModuleDefinition
  item?: ModuleItem
  onCancel: () => void
  onSaved: (data: ModulePageData) => void
  onDelete?: () => void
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
  const [coverPath, setCoverPath] = useState<string | null>(item?.coverPath ?? null)
  const [pendingCover, setPendingCover] = useState<PendingCover | null>(null)
  const [existingCoverPreview, setExistingCoverPreview] = useState<string | null>(null)
  const [coverZoom, setCoverZoom] = useState(item?.coverZoom ?? 1)
  const [coverOffsetX, setCoverOffsetX] = useState(item?.coverOffsetX ?? 0)
  const [coverOffsetY, setCoverOffsetY] = useState(item?.coverOffsetY ?? 0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const remainingSlots = MAX_ATTACHMENTS_PER_RECORD - keptPaths.length - pendingFiles.length
  const hasCover = Boolean(pendingCover || coverPath)
  const coverPreviewUrl = pendingCover?.previewUrl ?? existingCoverPreview

  useEffect(() => {
    let active = true
    if (!coverPath || !window.planner) {
      setExistingCoverPreview(null)
      return
    }
    void window.planner.attachments.preview(coverPath).then((result) => {
      if (active) {
        setExistingCoverPreview(result.ok ? result.data.dataUrl ?? null : null)
      }
    })
    return () => {
      active = false
    }
  }, [coverPath])

  function resetCoverTransform(): void {
    setCoverZoom(1)
    setCoverOffsetX(0)
    setCoverOffsetY(0)
  }

  async function handleCoverChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) {
      return
    }
    if (!COVER_IMAGE_NAME.test(file.name)) {
      setError(`不支持的封面图片类型：${file.name}`)
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`封面图片“${file.name}”超过 20 MB 限制`)
      return
    }
    try {
      const [data, previewUrl] = await Promise.all([
        file.arrayBuffer().then((buffer) => new Uint8Array(buffer)),
        readFileAsDataUrl(file)
      ])
      setPendingCover({ name: file.name, data, previewUrl })
      setCoverPath(null)
      setExistingCoverPreview(null)
      resetCoverTransform()
      setError(null)
    } catch (caught) {
      setError(toErrorText(caught))
    }
  }

  function removeCover(): void {
    setPendingCover(null)
    setCoverPath(null)
    setExistingCoverPreview(null)
    resetCoverTransform()
  }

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
    const importedPaths: string[] = []

    try {
      if (!window.planner) {
        throw new Error('未检测到桌面桥接接口')
      }

      let finalCoverPath = coverPath
      if (pendingCover) {
        const coverImport = await window.planner.attachments.importFiles({
          files: [{ name: pendingCover.name, data: pendingCover.data }],
          existingCount: 0
        })
        if (!coverImport.ok) {
          throw new Error(coverImport.error.message)
        }
        const [importedCover] = coverImport.data.paths
        if (!importedCover) {
          throw new Error('封面图片导入失败')
        }
        importedPaths.push(importedCover)
        finalCoverPath = importedCover
      }

      let importedPhotoPaths: string[] = []
      if (pendingFiles.length > 0) {
        const importResult = await window.planner.attachments.importFiles({
          files: pendingFiles,
          existingCount: keptPaths.length
        })
        if (!importResult.ok) {
          throw new Error(importResult.error.message)
        }
        importedPhotoPaths = importResult.data.paths
        importedPaths.push(...importedPhotoPaths)
      }

      const allPaths = [...keptPaths, ...importedPhotoPaths]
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
        photoPaths: allPaths,
        coverPath: finalCoverPath,
        coverZoom,
        coverOffsetX,
        coverOffsetY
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

      <div className="module-cover-editor">
        <div className="module-cover-preview" data-testid="module-cover-preview">
          {coverPreviewUrl ? (
            <img
              className="record-cover-image"
              src={coverPreviewUrl}
              alt=""
              style={coverImageStyle(coverZoom, coverOffsetX, coverOffsetY)}
            />
          ) : (
            <DefaultCoverArt />
          )}
        </div>
        <div className="module-cover-controls">
          <div className="module-cover-actions">
            <button
              className="period-action-button"
              data-testid="module-cover-choose"
              type="button"
              onClick={() => coverInputRef.current?.click()}
              disabled={saving}
            >
              {hasCover ? '更换封面' : '添加封面'}
            </button>
            {hasCover && (
              <button
                className="module-form-cancel"
                data-testid="module-cover-remove"
                type="button"
                onClick={removeCover}
                disabled={saving}
              >
                恢复默认封面
              </button>
            )}
          </div>
          <input
            ref={coverInputRef}
            className="module-file-input"
            data-testid="module-cover-input"
            type="file"
            accept={COVER_IMAGE_ACCEPT}
            aria-label="选择封面图片"
            onChange={(event) => void handleCoverChange(event)}
            disabled={saving}
          />
          {hasCover && (
            <div className="module-cover-adjust">
              <label>
                <span>缩放</span>
                <input
                  type="range"
                  data-testid="module-cover-zoom"
                  min={COVER_ZOOM_MIN}
                  max={COVER_ZOOM_MAX}
                  step={0.05}
                  value={coverZoom}
                  onChange={(event) => setCoverZoom(Number(event.currentTarget.value))}
                  disabled={saving}
                />
              </label>
              <label>
                <span>左右</span>
                <input
                  type="range"
                  data-testid="module-cover-offset-x"
                  min={-COVER_OFFSET_LIMIT}
                  max={COVER_OFFSET_LIMIT}
                  step={1}
                  value={coverOffsetX}
                  onChange={(event) => setCoverOffsetX(Number(event.currentTarget.value))}
                  disabled={saving}
                />
              </label>
              <label>
                <span>上下</span>
                <input
                  type="range"
                  data-testid="module-cover-offset-y"
                  min={-COVER_OFFSET_LIMIT}
                  max={COVER_OFFSET_LIMIT}
                  step={1}
                  value={coverOffsetY}
                  onChange={(event) => setCoverOffsetY(Number(event.currentTarget.value))}
                  disabled={saving}
                />
              </label>
            </div>
          )}
        </div>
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
        {keptPaths.length > 0 && <ModuleAttachmentGallery paths={keptPaths} />}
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
        {onDelete && (
          <button
            className="module-form-cancel module-delete-inline"
            data-testid="module-editor-delete"
            type="button"
            onClick={onDelete}
            disabled={saving}
          >
            删除这条记录
          </button>
        )}
      </div>
    </form>
  )
}

function ModuleViewer({
  module,
  item,
  onEdit,
  onBack,
  onDelete
}: {
  module: ModuleDefinition
  item: ModuleItem
  onEdit: () => void
  onBack: () => void
  onDelete: () => void
}) {
  const fields = module.fields
    .map((field) => ({ field, value: item.extra[field.key] }))
    .filter(({ value }) => value !== undefined && String(value).trim() !== '')
  const notesTitle = module.key === 'books' ? '读书笔记' : '感悟'

  return (
    <article className="module-viewer period-panel" data-testid="module-view">
      <div className="module-viewer-layout">
        <div className="module-cover-preview module-viewer-cover" data-testid="module-view-cover">
          <ModuleCoverArt
            path={item.coverPath}
            zoom={item.coverZoom}
            offsetX={item.coverOffsetX}
            offsetY={item.coverOffsetY}
          />
        </div>

        <div className="module-viewer-info" data-testid="module-view-info">
          <div className="module-viewer-title-row">
            <h3 className="module-viewer-title" data-testid="module-view-title">
              {item.title}
            </h3>
            <button
              className="module-form-cancel"
              data-testid="module-view-back"
              type="button"
              onClick={onBack}
            >
              返回列表
            </button>
          </div>

          {fields.length > 0 && (
            <dl className="module-viewer-fields" data-testid="module-view-fields">
              {fields.map(({ field, value }) => (
                <div className="module-viewer-field" key={field.key}>
                  <dt>{field.label}</dt>
                  <dd data-testid={`module-view-field-${field.key}`}>{String(value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      <section className="module-viewer-notes" data-testid="module-view-notes">
        <h4 className="module-viewer-notes-title" data-testid="module-view-notes-title">
          {notesTitle}
        </h4>
        <p
          className="diary-content-view module-viewer-notes-paper"
          data-testid="module-view-reflection"
        >
          {item.reflection}
        </p>
      </section>

      {item.photoPaths.length > 0 && (
        <div className="module-attachments">
          <div className="module-attachments-head">
            <div>
              <h4>附件</h4>
            </div>
          </div>
          <ModuleAttachmentGallery paths={item.photoPaths} />
        </div>
      )}

      <div className="settings-editor-actions module-viewer-actions">
        <button
          className="period-action-button"
          data-testid="module-view-edit"
          type="button"
          onClick={onEdit}
        >
          修改内容
        </button>
        <button
          className="module-form-cancel"
          data-testid="module-view-back-bottom"
          type="button"
          onClick={onBack}
        >
          返回列表
        </button>
        <button
          className="settings-link-button is-danger"
          data-testid="module-view-delete"
          type="button"
          onClick={onDelete}
        >
          删除这条记录
        </button>
      </div>
    </article>
  )
}

function ModuleBoard({ moduleKey }: { moduleKey: string }) {
  const [data, setData] = useState<ModulePageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [viewing, setViewing] = useState<ModuleItem | null>(null)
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
    setViewing(null)
    setDeleteTarget(null)
    setActionError(null)
  }, [moduleKey])

  function startCreate(): void {
    setActionError(null)
    setViewing(null)
    setEditor({ mode: 'create' })
  }

  function startView(item: ModuleItem): void {
    setActionError(null)
    setViewing(item)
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
    if (editor?.mode === 'edit') {
      setViewing(nextData.items.find((item) => item.id === editor.item.id) ?? null)
    }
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
      setEditor(null)
      setViewing(null)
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
          {data?.module.description ? <p className="page-lead">{data.module.description}</p> : null}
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
              onDelete={editor.mode === 'edit' ? () => askDelete(editor.item) : undefined}
            />
          ) : viewing ? (
            <ModuleViewer
              module={data.module}
              item={viewing}
              onEdit={() => startEdit(viewing)}
              onBack={() => setViewing(null)}
              onDelete={() => askDelete(viewing)}
            />
          ) : (
            <>
              <p className="module-count" data-testid="module-count">
                {data.items.length === 0
                  ? '还没有记录'
                  : `共 ${data.items.length} 条记录，按日期从新到旧排列`}
              </p>

              <div className="record-grid" data-testid="module-list">
                {data.items.map((item) => (
                  <button
                    className="record-card module-record-card"
                    data-testid={`module-item-${item.id}`}
                    key={item.id}
                    type="button"
                    onClick={() => startView(item)}
                  >
                    <ModuleCoverArt
                      path={item.coverPath}
                      zoom={item.coverZoom}
                      offsetX={item.coverOffsetX}
                      offsetY={item.coverOffsetY}
                    />
                    <span className="module-record-caption">
                      <strong className="record-card-title" data-testid={`module-item-title-${item.id}`}>
                        {item.title}
                      </strong>
                      <span className="record-card-date" data-testid={`module-item-date-${item.id}`}>
                        {item.recordDate}
                      </span>
                    </span>
                  </button>
                ))}
                <button
                  className="record-card record-card-add module-record-add"
                  data-testid="module-add"
                  type="button"
                  aria-label="新增记录"
                  onClick={startCreate}
                >
                  <span className="record-add-circle" aria-hidden="true">
                    ＋
                  </span>
                  <span className="record-add-label">新增记录</span>
                </button>
              </div>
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
