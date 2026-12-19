import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_RECORD,
  displayAttachmentName,
  isAllowedAttachmentName,
  type AttachmentPreview
} from '../../../shared/attachments'
import { currentMonthKey, isValidMonthKey, todayKey } from '../../../shared/date'
import {
  FINANCE_TYPES,
  formatYuan,
  getFinanceCategories,
  parseYuanToCents,
  type FinancePageData,
  type FinanceRecord,
  type FinanceType
} from '../../../shared/finance'
import { NotebookQuickInput } from '../components/NotebookQuickInput'

interface PendingAttachment {
  name: string
  data: Uint8Array
}

type EditorState = { mode: 'create' } | { mode: 'edit'; record: FinanceRecord }

function toErrorText(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后再试'
}

function defaultRecordDate(monthKey: string): string {
  const today = todayKey()
  return today.startsWith(monthKey) ? today : `${monthKey}-01`
}

function FinanceAttachmentGallery({ paths }: { paths: string[] }) {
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
    <div className="module-attachment-gallery" data-testid="finance-attachment-gallery">
      {pathList.map((path, index) => {
        const preview = previews[index]
        const label = preview?.name ?? displayAttachmentName(path)

        if (preview?.kind === 'image' && preview.dataUrl) {
          return (
            <figure
              className="module-attachment-image"
              data-testid={`finance-attachment-image-${index}`}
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
            data-testid={`finance-attachment-open-${index}`}
            key={path}
            type="button"
            onClick={() => void openAttachment(path)}
          >
            {label}
          </button>
        )
      })}
      {openError && (
        <p
          className="module-attachment-error"
          role="alert"
          data-testid="finance-attachment-open-error"
        >
          {openError}
        </p>
      )}
    </div>
  )
}

function FinanceEditor({
  month,
  record,
  onCancel,
  onSaved
}: {
  month: string
  record?: FinanceRecord
  onCancel: () => void
  onSaved: (data: FinancePageData) => void
}) {
  const [type, setType] = useState<FinanceType>(record?.type ?? '支出')
  const [category, setCategory] = useState(
    record?.category ?? getFinanceCategories(record?.type ?? '支出')[0]
  )
  const [amountText, setAmountText] = useState(record ? formatYuan(record.amount) : '')
  const [recordDate, setRecordDate] = useState(record?.recordDate ?? defaultRecordDate(month))
  const [place, setPlace] = useState(record?.place ?? '')
  const [note, setNote] = useState(record?.note ?? '')
  const [keptPaths, setKeptPaths] = useState<string[]>(record?.photoPaths ?? [])
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const categories = getFinanceCategories(type)
  const remainingSlots = MAX_ATTACHMENTS_PER_RECORD - keptPaths.length - pendingFiles.length

  function changeType(nextType: FinanceType): void {
    setType(nextType)
    if (!getFinanceCategories(nextType).includes(category)) {
      setCategory(getFinanceCategories(nextType)[0])
    }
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

    const amount = parseYuanToCents(amountText)
    if (amount === null) {
      setError('请输入正确的金额（最多两位小数）')
      return
    }
    if (!recordDate) {
      setError('请选择记录日期')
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

      const input = {
        type,
        category,
        amount,
        place,
        recordDate,
        note,
        photoPaths: [...keptPaths, ...importedPaths]
      }
      const result = record
        ? await window.planner.finance.updateRecord({ id: record.id, ...input })
        : await window.planner.finance.createRecord(input)

      if (!result.ok) {
        throw new Error(result.error.message)
      }

      onSaved(result.data)
    } catch (caught) {
      if (importedPaths.length > 0 && window.planner) {
        try {
          await window.planner.attachments.cleanup({ paths: importedPaths })
        } catch {
          // Best effort: cleanup failure must not hide the original save error.
        }
      }
      setError(toErrorText(caught))
      setSaving(false)
    }
  }

  return (
    <form
      className="module-editor period-panel finance-editor"
      data-testid="finance-editor"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <div className="module-editor-heading">
        <div>
          <p className="period-panel-kicker">{record ? '修改记录' : '新的记录'}</p>
          <h3>{record ? '编辑财务记录' : '记一笔收支'}</h3>
        </div>
        <button
          className="module-form-cancel"
          data-testid="finance-cancel"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          返回列表
        </button>
      </div>

      <div className="module-editor-fields finance-editor-fields">
        <label className="module-field" htmlFor="finance-type-select">
          <span className="module-field-label">
            类型
            <span className="module-required" aria-hidden="true"> *</span>
          </span>
          <select
            id="finance-type-select"
            data-testid="finance-type-select"
            value={type}
            onChange={(event) => changeType(event.currentTarget.value as FinanceType)}
            disabled={saving}
          >
            {FINANCE_TYPES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="module-field" htmlFor="finance-category-select">
          <span className="module-field-label">
            分类
            <span className="module-required" aria-hidden="true"> *</span>
          </span>
          <select
            id="finance-category-select"
            data-testid="finance-category-select"
            value={category}
            onChange={(event) => setCategory(event.currentTarget.value)}
            disabled={saving}
          >
            {categories.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="module-field" htmlFor="finance-amount-input">
          <span className="module-field-label">
            金额（元）
            <span className="module-required" aria-hidden="true"> *</span>
          </span>
          <input
            id="finance-amount-input"
            data-testid="finance-amount-input"
            type="text"
            inputMode="decimal"
            value={amountText}
            placeholder="0.00"
            onChange={(event) => setAmountText(event.currentTarget.value)}
            disabled={saving}
          />
        </label>

        <label className="module-field" htmlFor="finance-date-input">
          <span className="module-field-label">
            日期
            <span className="module-required" aria-hidden="true"> *</span>
          </span>
          <input
            id="finance-date-input"
            data-testid="finance-date-input"
            type="date"
            value={recordDate}
            onChange={(event) => setRecordDate(event.currentTarget.value)}
            disabled={saving}
          />
        </label>

        <label className="module-field" htmlFor="finance-place-input">
          <span className="module-field-label">地点</span>
          <input
            id="finance-place-input"
            data-testid="finance-place-input"
            type="text"
            value={place}
            placeholder="花在了哪里，或从哪里来"
            onChange={(event) => setPlace(event.currentTarget.value)}
            disabled={saving}
          />
        </label>

        <label className="module-field module-field-wide" htmlFor="finance-note-input">
          <span className="module-field-label">备注</span>
          <textarea
            id="finance-note-input"
            data-testid="finance-note-input"
            rows={3}
            value={note}
            placeholder="可选：补充这笔钱的来龙去脉"
            onChange={(event) => setNote(event.currentTarget.value)}
            disabled={saving}
          />
        </label>
      </div>

      <div className="module-attachments">
        <div className="module-attachments-head">
          <div>
            <h4>凭证附件</h4>
            <p className="module-hint">
              最多 {MAX_ATTACHMENTS_PER_RECORD} 个，单个不超过 20 MB；支持 jpg、jpeg、png、webp、gif、pdf、doc、docx、txt、md。
            </p>
          </div>
          <button
            className="period-action-button module-attachment-add"
            data-testid="finance-attachment-add"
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
          data-testid="finance-attachment-input"
          type="file"
          accept={ATTACHMENT_ACCEPT}
          multiple
          aria-label="选择财务凭证附件"
          onChange={(event) => void handleAttachmentChange(event)}
          disabled={saving}
        />

        <div className="module-attachment-chips">
          {keptPaths.map((path, index) => (
            <span className="module-attachment-chip" key={path}>
              {displayAttachmentName(path)}
              <button
                data-testid={`finance-attachment-existing-remove-${index}`}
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
            <span
              className="module-attachment-chip module-attachment-chip-pending"
              key={`${file.name}-${index}`}
            >
              {file.name}
              <button
                data-testid={`finance-attachment-pending-remove-${index}`}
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
        <p className="module-form-error" data-testid="finance-form-error" role="alert">
          {error}
        </p>
      )}

      <div className="module-editor-actions">
        <button
          className="period-action-button"
          data-testid="finance-save"
          type="submit"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存记录'}
        </button>
        <button
          className="module-form-cancel"
          data-testid="finance-cancel-bottom"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          取消
        </button>
      </div>
    </form>
  )
}

export function FinancePage() {
  const [month, setMonth] = useState(currentMonthKey())
  const [data, setData] = useState<FinancePageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FinanceRecord | null>(null)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [reloadVersion, setReloadVersion] = useState(0)

  useEffect(() => {
    let active = true

    async function loadPage(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.finance.getPage(month)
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
  }, [month, reloadVersion])

  function handleMonthChange(rawMonth: string): void {
    if (!isValidMonthKey(rawMonth)) {
      return
    }
    setMonth(rawMonth)
    setEditor(null)
    setDeleteTarget(null)
    setActionError(null)
  }

  function startCreate(): void {
    setActionError(null)
    setEditor({ mode: 'create' })
  }

  async function quickCreate(rawAmount: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const amount = parseYuanToCents(rawAmount)
    if (amount === null) {
      throw new Error('请输入非负金额，最多两位小数，例如 28.50')
    }
    const result = await window.planner.finance.createRecord({
      type: '支出',
      category: '其他',
      amount,
      recordDate: defaultRecordDate(month)
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setData(result.data)
    setActionError(null)
  }

  function startEdit(record: FinanceRecord): void {
    setActionError(null)
    setEditor({ mode: 'edit', record })
  }

  function handleSaved(nextData: FinancePageData): void {
    setData(nextData)
    setEditor(null)
    setActionError(null)
    if (nextData.month !== month) {
      setMonth(nextData.month)
    }
  }

  function askDelete(record: FinanceRecord): void {
    setActionError(null)
    setDeleteFiles(false)
    setDeleteTarget(record)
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
      const result = await window.planner.finance.deleteRecord({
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
    <section className="page-surface period-page finance-page" data-testid="finance-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">生活账本</p>
          <h2 className="page-title" data-testid="page-title">
            财务记录
          </h2>
          <p className="page-lead">把每一笔来去记清楚，钱就慢慢有了方向。</p>
        </div>
        <div className="finance-heading-side">
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading && (
        <div className="period-loading-panel" data-testid="finance-loading">
          <Spin />
          <span>正在翻看这一月的账本…</span>
        </div>
      )}

      {!loading && error && (
        <div className="period-error-panel" data-testid="finance-error">
          <Alert type="error" showIcon message="账本暂时没有打开" description={error} />
          <button
            className="period-action-button"
            data-testid="finance-retry"
            type="button"
            onClick={() => setReloadVersion((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <div className="finance-body">
          {actionError && (
            <Alert
              className="module-action-error"
              data-testid="finance-action-error"
              type="error"
              showIcon
              message={actionError}
            />
          )}

          <div className="finance-summary-bar period-panel">
            <label className="finance-month-field" htmlFor="finance-month">
              <span>月份</span>
              <input
                id="finance-month"
                data-testid="finance-month"
                type="month"
                value={month}
                onChange={(event) => handleMonthChange(event.currentTarget.value)}
              />
            </label>
            <div className="finance-summary" data-testid="finance-summary">
              <span className="finance-summary-item is-income">
                收入：
                <strong data-testid="finance-income-total">
                  {formatYuan(data.summary.income)}
                </strong>
              </span>
              <span className="finance-summary-item is-expense">
                支出：
                <strong data-testid="finance-expense-total">
                  {formatYuan(data.summary.expense)}
                </strong>
              </span>
            </div>
          </div>

          {editor ? (
            <FinanceEditor
              key={editor.mode === 'edit' ? `edit-${editor.record.id}` : 'create'}
              month={month}
              record={editor.mode === 'edit' ? editor.record : undefined}
              onCancel={() => setEditor(null)}
              onSaved={handleSaved}
            />
          ) : (
            <>
              <div className="module-toolbar">
                <p className="module-count" data-testid="finance-count">
                  {data.records.length === 0
                    ? '这个月还没有记账'
                    : `共 ${data.records.length} 笔记录，按日期从新到旧排列`}
                </p>
                <button
                  className="period-action-button"
                  data-testid="finance-add"
                  type="button"
                  onClick={startCreate}
                >
                  ＋ 记一笔
                </button>
              </div>

              {data.records.length === 0 ? (
                <div className="finance-empty" data-testid="finance-empty">
                  <p className="finance-empty-title">账本这一页还是空白。</p>
                  <p>从今天的第一笔开始，把生活慢慢记下来。</p>
                  <NotebookQuickInput
                    testId="finance-empty-quick"
                    inputTestId="finance-empty-input"
                    ariaLabel="快速记一笔支出金额"
                    placeholder="写下一笔支出金额，如 28.50…"
                    inputMode="decimal"
                    hint="回车或点别处保存为一笔“其他支出”，之后可以点记一笔或编辑补充分类、地点和备注。"
                    onSubmit={quickCreate}
                  />
                  <button
                    className="period-action-button"
                    data-testid="finance-empty-add"
                    type="button"
                    onClick={startCreate}
                  >
                    记下第一笔（完整表单）
                  </button>
                </div>
              ) : (
                <div className="module-list finance-list" data-testid="finance-list">
                  {data.records.map((record) => (
                    <article
                      className="module-item period-panel finance-record"
                      data-testid={`finance-record-${record.id}`}
                      key={record.id}
                    >
                      <div className="module-item-header">
                        <div>
                          <div className="finance-record-heading">
                            <span
                              className={`finance-type-chip is-${record.type === '收入' ? 'income' : 'expense'}`}
                              data-testid={`finance-record-type-${record.id}`}
                            >
                              {record.type}
                            </span>
                            <h3 data-testid={`finance-record-category-${record.id}`}>
                              {record.category}
                            </h3>
                          </div>
                          <p className="module-item-date">
                            <time
                              dateTime={record.recordDate}
                              data-testid={`finance-record-date-${record.id}`}
                            >
                              {record.recordDate}
                            </time>
                          </p>
                        </div>
                        <div className="finance-record-side">
                          <strong
                            className={`finance-record-amount is-${record.type === '收入' ? 'income' : 'expense'}`}
                            data-testid={`finance-record-amount-${record.id}`}
                          >
                            {record.type === '收入' ? '+' : '-'}
                            {formatYuan(record.amount)}
                          </strong>
                          <div className="module-item-actions">
                            <button
                              className="settings-link-button"
                              data-testid={`finance-edit-${record.id}`}
                              type="button"
                              onClick={() => startEdit(record)}
                            >
                              编辑
                            </button>
                            <button
                              className="settings-link-button is-danger"
                              data-testid={`finance-delete-${record.id}`}
                              type="button"
                              onClick={() => askDelete(record)}
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      </div>

                      {record.place && (
                        <p className="finance-record-place" data-testid={`finance-record-place-${record.id}`}>
                          地点：{record.place}
                        </p>
                      )}
                      {record.note && (
                        <p className="module-item-reflection" data-testid={`finance-record-note-${record.id}`}>
                          {record.note}
                        </p>
                      )}
                      {record.photoPaths.length > 0 && (
                        <FinanceAttachmentGallery paths={record.photoPaths} />
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {deleteTarget && (
            <div className="module-modal-backdrop" data-testid="finance-delete-backdrop">
              <div
                className="module-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="finance-delete-title"
                data-testid="finance-delete-dialog"
              >
                <h3 id="finance-delete-title">删除这条财务记录？</h3>
                <p>
                  {deleteTarget.type} · {deleteTarget.category} ·{' '}
                  {formatYuan(deleteTarget.amount)} 元，删除后无法恢复。
                </p>
                <label className="module-checkbox-line" data-testid="finance-delete-files-label">
                  <input
                    data-testid="finance-delete-files"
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
                    data-testid="finance-delete-cancel"
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    disabled={deleteBusy}
                  >
                    取消
                  </button>
                  <button
                    className="settings-link-button is-danger module-delete-confirm"
                    data-testid="finance-delete-confirm"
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
