import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import { todayKey } from '../../../shared/date'
import type { DiaryEntry, DiaryPageData } from '../../../shared/diary'
import { DefaultCoverArt } from './ModulePage'

type DiaryEditing = 'new' | DiaryEntry | null

export function DiaryPage() {
  const [page, setPage] = useState<DiaryPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [editing, setEditing] = useState<DiaryEditing>(null)
  const [viewing, setViewing] = useState<DiaryEntry | null>(null)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.diary.getPage()
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setPage(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '日记加载失败')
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
  }, [])

  function replaceEntry(entry: DiaryEntry, created: boolean): void {
    setPage((current) => {
      const entries = current?.entries ?? []
      const next = created
        ? [entry, ...entries]
        : entries.map((item) => (item.id === entry.id ? entry : item))
      next.sort(
        (left, right) =>
          right.entryDate.localeCompare(left.entryDate) || right.id - left.id
      )
      return { entries: next }
    })
  }

  function removeEntry(id: number): void {
    setPage((current) => ({
      entries: (current?.entries ?? []).filter((entry) => entry.id !== id)
    }))
  }

  async function deleteEntry(entry: DiaryEntry): Promise<void> {
    setPageError(null)
    if (!window.confirm(`删除日记“${entry.title}”吗？删除后不能恢复。`)) {
      return
    }
    const result = await window.planner.diary.delete({ id: entry.id })
    if (!result.ok) {
      setPageError(result.error.message)
      return
    }
    removeEntry(entry.id)
    setEditing(null)
    setViewing((current) => (current?.id === entry.id ? null : current))
  }

  return (
    <section className="page-surface period-page diary-page" data-testid="diary-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">写给自己</p>
          <h2 className="page-title" data-testid="page-title">
            日记
          </h2>
          <p className="page-lead">把一天里想留下的话，写进自己的本子里。</p>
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
        <div className="period-panel period-loading-panel" data-testid="diary-loading">
          <Spin />
          <span>正在翻开日记本…</span>
        </div>
      ) : error || !page ? (
        <div className="period-panel period-error-panel" data-testid="diary-error">
          <Alert
            type="error"
            showIcon
            message="日记加载失败"
            description={error ?? '没有取到日记内容'}
          />
        </div>
      ) : editing !== null ? (
        <DiaryEditor
          key={editing === 'new' ? 'new-diary' : `diary-${editing.id}`}
          initial={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onDelete={editing !== 'new' ? () => void deleteEntry(editing) : undefined}
          onSaved={(entry, created) => {
            replaceEntry(entry, created)
            setEditing(null)
            if (viewing) {
              setViewing(entry)
            }
            setPageError(null)
          }}
        />
      ) : viewing ? (
        <DiaryViewer
          entry={viewing}
          onEdit={() => setEditing(viewing)}
          onBack={() => setViewing(null)}
          onDelete={() => void deleteEntry(viewing)}
        />
      ) : page.entries.length === 0 ? (
        <div className="diary-empty-wrap">
          <div className="record-grid" data-testid="diary-grid">
            <button
              type="button"
              className="record-card record-card-add module-record-add"
              data-testid="diary-add"
              aria-label="新增日记"
              onClick={() => {
                setViewing(null)
                setEditing('new')
              }}
            >
              <span className="record-add-circle" aria-hidden="true">
                ＋
              </span>
              <span className="record-add-label">写下第一篇日记</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="record-grid" data-testid="diary-grid">
          {page.entries.map((entry) => (
            <button
              type="button"
              className="record-card module-record-card"
              data-testid={`diary-card-${entry.id}`}
              key={entry.id}
              onClick={() => setViewing(entry)}
            >
              <span className="record-cover-frame">
                <DefaultCoverArt />
              </span>
              <span className="module-record-caption">
                <strong className="record-card-title">{entry.title}</strong>
                <span className="record-card-date">{entry.entryDate}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            className="record-card record-card-add module-record-add"
            data-testid="diary-add"
            aria-label="新增日记"
            onClick={() => {
              setViewing(null)
              setEditing('new')
            }}
          >
            <span className="record-add-circle" aria-hidden="true">
              ＋
            </span>
            <span className="record-add-label">写一篇日记</span>
          </button>
        </div>
      )}
    </section>
  )
}

function DiaryViewer({
  entry,
  onEdit,
  onBack,
  onDelete
}: {
  entry: DiaryEntry
  onEdit: () => void
  onBack: () => void
  onDelete: () => void
}) {
  return (
    <article className="diary-book diary-viewer" data-testid="diary-view">
      <div className="diary-book-head">
        <div>
          <p className="period-panel-kicker" data-testid="diary-view-date">
            {entry.entryDate}
          </p>
          <h3 data-testid="diary-view-title">{entry.title}</h3>
        </div>
      </div>

      <div className="diary-content-view" data-testid="diary-view-content">
        {entry.content}
      </div>

      <div className="settings-editor-actions">
        <button
          type="button"
          className="period-action-button"
          data-testid="diary-view-edit"
          onClick={onEdit}
        >
          修改内容
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="diary-view-back"
          onClick={onBack}
        >
          返回列表
        </button>
        <button
          type="button"
          className="settings-link-button is-danger"
          data-testid="diary-view-delete"
          onClick={onDelete}
        >
          删除这篇日记
        </button>
      </div>
    </article>
  )
}

function DiaryEditor({
  initial,
  onCancel,
  onDelete,
  onSaved
}: {
  initial?: DiaryEntry
  onCancel: () => void
  onDelete?: () => void
  onSaved: (entry: DiaryEntry, created: boolean) => void
}) {
  const [entryDate, setEntryDate] = useState(initial?.entryDate ?? todayKey())
  const [title, setTitle] = useState(initial?.title ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(): Promise<void> {
    setError(null)
    if (!title.trim()) {
      setError('请先给这篇日记起一个标题。')
      return
    }
    if (!window.planner) {
      setError('未检测到桌面桥接接口')
      return
    }
    setSaving(true)
    try {
      const result =
        initial !== undefined
          ? await window.planner.diary.update({
              id: initial.id,
              entryDate,
              title: title.trim(),
              content
            })
          : await window.planner.diary.create({
              entryDate,
              title: title.trim(),
              content
            })
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data, initial === undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="diary-book"
      data-testid="diary-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="diary-book-head">
        <div>
          <p className="period-panel-kicker">{initial ? '翻回这一页' : '翻开新的一页'}</p>
          <h3>{initial ? '编辑日记' : '写日记'}</h3>
        </div>
        <span className="period-panel-aside">本地保存，不会上传</span>
      </div>

      <div className="diary-book-meta">
        <label className="settings-field">
          <span>日期</span>
          <input
            type="date"
            data-testid="diary-date-input"
            value={entryDate}
            onChange={(event) => setEntryDate(event.target.value)}
          />
        </label>
        <label className="settings-field diary-title-field">
          <span>标题</span>
          <input
            data-testid="diary-title-input"
            value={title}
            maxLength={100}
            placeholder="今天想记住什么？"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
      </div>

      <label className="settings-field">
        <span>正文</span>
        <textarea
          className="diary-content-input"
          data-testid="diary-content-input"
          value={content}
          rows={14}
          placeholder="在这里慢慢写下今天…"
          onChange={(event) => setContent(event.target.value)}
        />
      </label>

      {error && (
        <div className="settings-form-error" role="alert" data-testid="diary-form-error">
          {error}
        </div>
      )}

      <div className="settings-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="diary-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存日记'}
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="diary-cancel"
          onClick={onCancel}
        >
          返回列表
        </button>
        {onDelete && (
          <button
            type="button"
            className="settings-link-button is-danger"
            data-testid="diary-delete"
            onClick={onDelete}
          >
            删除这篇日记
          </button>
        )}
      </div>
    </form>
  )
}
