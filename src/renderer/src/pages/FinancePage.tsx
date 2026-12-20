import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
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

type EditorState = { mode: 'create' } | { mode: 'edit'; record: FinanceRecord }

function toErrorText(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后再试'
}

function defaultRecordDate(monthKey: string): string {
  const today = todayKey()
  return today.startsWith(monthKey) ? today : `${monthKey}-01`
}

export function FinancePage() {
  const [month, setMonth] = useState(currentMonthKey())
  const [data, setData] = useState<FinancePageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FinanceRecord | null>(null)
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
        deleteFiles: false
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
          <p className="page-lead">把大笔收支记清楚，让每一个重要的事都被保存下来。</p>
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

          {editor && (
            <FinanceEditor
              key={editor.mode === 'edit' ? `edit-${editor.record.id}` : 'create'}
              month={month}
              record={editor.mode === 'edit' ? editor.record : undefined}
              onCancel={() => setEditor(null)}
              onSaved={handleSaved}
            />
          )}

          <div className="finance-records-head">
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
            <p className="finance-empty-text" data-testid="finance-empty">
              这一页还是空白，点一下「记一笔」开始记录。
            </p>
          ) : (
            <div className="finance-table-wrap" data-testid="finance-list">
              <table className="finance-table" data-testid="finance-table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>分类</th>
                    <th>类型</th>
                    <th>金额</th>
                    <th>地点</th>
                    <th>备注</th>
                  </tr>
                </thead>
                <tbody>
                  {data.records.map((record) => (
                    <tr data-testid={`finance-record-${record.id}`} key={record.id}>
                      <td>
                        <time
                          dateTime={record.recordDate}
                          data-testid={`finance-record-date-${record.id}`}
                        >
                          {record.recordDate}
                        </time>
                      </td>
                      <td data-testid={`finance-record-category-${record.id}`}>
                        {record.category}
                      </td>
                      <td>
                        <span
                          className={`finance-type-chip is-${record.type === '收入' ? 'income' : 'expense'}`}
                          data-testid={`finance-record-type-${record.id}`}
                        >
                          {record.type}
                        </span>
                      </td>
                      <td>
                        <strong
                          className={`finance-record-amount is-${record.type === '收入' ? 'income' : 'expense'}`}
                          data-testid={`finance-record-amount-${record.id}`}
                        >
                          {record.type === '收入' ? '+' : '-'}
                          {formatYuan(record.amount)}
                        </strong>
                      </td>
                      <td data-testid={`finance-record-place-${record.id}`}>
                        {record.place || '—'}
                      </td>
                      <td className="finance-note-cell">
                        <span data-testid={`finance-record-note-${record.id}`}>
                          {record.note || '—'}
                        </span>
                        <span className="finance-row-actions">
                          <button
                            type="button"
                            className="settings-link-button"
                            data-testid={`finance-edit-${record.id}`}
                            onClick={() => startEdit(record)}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="settings-link-button is-danger"
                            data-testid={`finance-delete-${record.id}`}
                            onClick={() => {
                              setActionError(null)
                              setDeleteTarget(record)
                            }}
                          >
                            删除
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {deleteTarget && (
            <div className="module-modal-backdrop" data-testid="finance-delete-backdrop">
              <div
                className="module-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="finance-delete-title"
              >
                <h3 id="finance-delete-title">删除这笔账？</h3>
                <p>
                  将删除 {deleteTarget.recordDate} 的「{deleteTarget.category}」
                  （{formatYuan(deleteTarget.amount)} 元）。
                </p>
                <div className="module-modal-actions">
                  <button
                    type="button"
                    className="module-form-cancel"
                    data-testid="finance-delete-cancel"
                    onClick={() => setDeleteTarget(null)}
                    disabled={deleteBusy}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="period-danger-button"
                    data-testid="finance-delete-confirm"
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
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const categories = getFinanceCategories(type)

  function changeType(nextType: FinanceType): void {
    setType(nextType)
    if (!getFinanceCategories(nextType).includes(category)) {
      setCategory(getFinanceCategories(nextType)[0])
    }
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
    try {
      if (!window.planner) {
        throw new Error('未检测到桌面桥接接口')
      }
      const input = { type, category, amount, place, recordDate, note }
      const result = record
        ? await window.planner.finance.updateRecord({ id: record.id, ...input })
        : await window.planner.finance.createRecord(input)
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      onSaved(result.data)
    } catch (caught) {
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
              <option value={option} key={option}>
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
            {categories.map((item) => (
              <option value={item} key={item}>
                {item}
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
            value={amountText}
            inputMode="decimal"
            placeholder="例如 28.50"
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
            value={place}
            placeholder="可选：在哪里发生"
            onChange={(event) => setPlace(event.currentTarget.value)}
            disabled={saving}
          />
        </label>

        <label className="module-field finance-note-field" htmlFor="finance-note-input">
          <span className="module-field-label">备注</span>
          <textarea
            id="finance-note-input"
            data-testid="finance-note-input"
            value={note}
            rows={3}
            placeholder="可选：补充这笔钱的来龙去脉"
            onChange={(event) => setNote(event.currentTarget.value)}
            disabled={saving}
          />
        </label>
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
