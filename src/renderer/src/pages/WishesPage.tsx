import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Alert } from 'antd'
import { Link } from 'react-router-dom'
import { parseYearKey } from '../../../shared/date'
import { formatYuan, parseYuanToCents } from '../../../shared/finance'
import type { HabitOverview, HabitRecord, RewardRecord } from '../../../shared/habits'
import type { ModuleDefinition } from '../../../shared/modules'
import { PLANNER_SCOPES } from '../../../shared/presets'
import type { PlannerScope } from '../../../shared/presets'
import {
  WISH_FINANCE_PERIODS,
  WISH_FINANCE_TYPES,
  WISH_TRIGGER_LABELS,
  WISH_TRIGGER_TYPES,
  describeWishCondition,
  getAvailableWishPeriods,
  isWishTriggerType,
  type FinanceWishCondition,
  type HabitWishCondition,
  type ModuleWishCondition,
  type WishCondition,
  type WishEvaluationResult,
  type WishFinancePeriod,
  type WishFinanceType,
  type WishRecord,
  type WishTriggerType
} from '../../../shared/wishes'
import { RewardEditor } from './HabitsPage'

const SCOPE_LABELS: Readonly<Record<PlannerScope, string>> = {
  daily: '每日',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
}

const FINANCE_TYPE_LABELS: Readonly<Record<WishFinanceType, string>> = {
  income: '收入',
  expense: '支出'
}

const FINANCE_PERIOD_LABELS: Readonly<Record<WishFinancePeriod, string>> = {
  month: '月',
  year: '年'
}

interface WishDraft {
  content: string
  triggerType: WishTriggerType
  habitIds: number[]
  period: PlannerScope | ''
  requireAll: boolean
  moduleKey: string
  moduleYear: string
  moduleCount: string
  financeType: WishFinanceType
  financePeriod: WishFinancePeriod
  financeAmount: string
}

function isPlannerScope(value: string): value is PlannerScope {
  return (PLANNER_SCOPES as readonly string[]).includes(value)
}

function defaultDraft(modules: readonly ModuleDefinition[]): WishDraft {
  return {
    content: '',
    triggerType: 'habit',
    habitIds: [],
    period: '',
    requireAll: true,
    moduleKey: modules[0]?.key ?? 'books',
    moduleYear: String(new Date().getFullYear()),
    moduleCount: '1',
    financeType: 'expense',
    financePeriod: 'month',
    financeAmount: ''
  }
}

function draftFromWish(wish: WishRecord, modules: readonly ModuleDefinition[]): WishDraft {
  const draft = defaultDraft(modules)
  draft.content = wish.content
  draft.triggerType = wish.condition.type

  if (wish.condition.type === 'habit') {
    draft.habitIds = [...wish.condition.habitIds]
    draft.period = wish.condition.period
    draft.requireAll = wish.condition.requireAll
  } else if (wish.condition.type === 'module') {
    draft.moduleKey = wish.condition.moduleKey
    draft.moduleYear = String(wish.condition.year)
    draft.moduleCount = String(wish.condition.count)
  } else if (wish.condition.type === 'finance') {
    draft.financeType = wish.condition.financeType
    draft.financePeriod = wish.condition.period
    draft.financeAmount = formatYuan(wish.condition.maxAmount)
  }

  return draft
}

function buildCondition(
  draft: WishDraft,
  selectedHabits: readonly HabitRecord[],
  modules: readonly ModuleDefinition[]
): WishCondition | string {
  if (draft.triggerType === 'habit') {
    if (draft.habitIds.length === 0) {
      return '请至少选择一个习惯'
    }
    if (selectedHabits.length !== draft.habitIds.length) {
      return '所选习惯不存在，请重新选择'
    }
    if (draft.period === '') {
      return '请选择心愿周期'
    }
    const available = getAvailableWishPeriods(selectedHabits.map((habit) => habit.scope))
    if (!available.includes(draft.period)) {
      return '所选周期不在这些习惯的有效范围内'
    }
    const condition: HabitWishCondition = {
      type: 'habit',
      habitIds: [...draft.habitIds].sort((left, right) => left - right),
      period: draft.period,
      requireAll: draft.period === 'daily' ? true : draft.requireAll
    }
    return condition
  }

  if (draft.triggerType === 'module') {
    if (!modules.some((module) => module.key === draft.moduleKey)) {
      return '请选择记录模块'
    }
    const year = parseYearKey(draft.moduleYear.trim())
    if (year === null) {
      return '请输入正确的年份（如 2026）'
    }
    if (!/^\d+$/.test(draft.moduleCount.trim())) {
      return '完成记录数必须是正整数'
    }
    const count = Number(draft.moduleCount)
    if (!Number.isSafeInteger(count) || count < 1) {
      return '完成记录数必须是正整数'
    }
    const condition: ModuleWishCondition = {
      type: 'module',
      moduleKey: draft.moduleKey,
      year,
      count
    }
    return condition
  }

  if (draft.triggerType === 'finance') {
    const cents = parseYuanToCents(draft.financeAmount.trim())
    if (cents === null) {
      return '请输入正确的金额（最多两位小数）'
    }
    const condition: FinanceWishCondition = {
      type: 'finance',
      financeType: draft.financeType,
      period: draft.financePeriod,
      maxAmount: cents
    }
    return condition
  }

  return { type: 'manual' }
}

function formatAchievedAt(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function WishesPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [habits, setHabits] = useState<HabitRecord[]>([])
  const [rewards, setRewards] = useState<RewardRecord[]>([])
  const [modules, setModules] = useState<ModuleDefinition[]>([])
  const [wishes, setWishes] = useState<WishRecord[]>([])
  const [reloadToken, setReloadToken] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<WishRecord | null>(null)
  const [rewardEditing, setRewardEditing] = useState<RewardRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [manualBusyId, setManualBusyId] = useState<number | null>(null)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const [habitResult, moduleResult, wishResult] = await Promise.all([
          window.planner.habits.getOverview(),
          window.planner.modules.getDefinitions(),
          window.planner.wishes.getPage()
        ])
        if (!habitResult.ok) {
          throw new Error(habitResult.error.message)
        }
        if (!moduleResult.ok) {
          throw new Error(moduleResult.error.message)
        }
        if (!wishResult.ok) {
          throw new Error(wishResult.error.message)
        }
        if (active) {
          setHabits(habitResult.data.habits)
          setRewards(habitResult.data.rewards)
          setModules(moduleResult.data)
          setWishes(wishResult.data.wishes)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '心愿加载失败')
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

  const habitNames = useMemo(() => {
    const names: Record<number, string> = {}
    for (const habit of habits) {
      names[habit.id] = habit.name
    }
    return names
  }, [habits])

  const moduleNames = useMemo(() => {
    const names: Record<string, string> = {}
    for (const module of modules) {
      names[module.key] = module.name
    }
    return names
  }, [modules])

  const achievedCount = wishes.filter((wish) => wish.achieved).length
  const editingWish = editingId === null ? null : (wishes.find((wish) => wish.id === editingId) ?? null)

  function wishHabitNames(wish: WishRecord): string {
    if (wish.condition.type !== 'habit') {
      return '—'
    }
    const names = wish.condition.habitIds
      .map((habitId) => habitNames[habitId])
      .filter((name): name is string => name !== undefined)
    return names.length > 0 ? names.join('、') : '—'
  }

  function rewardHabitNames(reward: RewardRecord): string {
    const names = reward.habitIds
      .map((habitId) => habitNames[habitId])
      .filter((name): name is string => name !== undefined)
    return names.length > 0 ? names.join('、') : '—'
  }

  function wishPeriodText(wish: WishRecord): string {
    if (wish.condition.type === 'habit') {
      return SCOPE_LABELS[wish.condition.period]
    }
    if (wish.condition.type === 'finance') {
      return FINANCE_PERIOD_LABELS[wish.condition.period] === '月' ? '每月' : '每年'
    }
    if (wish.condition.type === 'module') {
      return `${wish.condition.year} 年`
    }
    return '—'
  }

  function rewardConditionText(reward: RewardRecord): string {
    return reward.requireAll
      ? `${SCOPE_LABELS[reward.period]}全部关联习惯达成目标`
      : `${SCOPE_LABELS[reward.period]}任一关联习惯达成目标`
  }

  function handleRewardSaved(overview: HabitOverview): void {
    setHabits(overview.habits)
    setRewards(overview.rewards)
    setRewardEditing(null)
  }

  async function handleRewardDelete(reward: RewardRecord): Promise<void> {
    if (!window.confirm(`删除奖励“${reward.text}”吗？删除后会从习惯和心愿里一起移除。`)) {
      return
    }
    setActionError(null)
    try {
      const result = await window.planner.rewards.delete(reward.id)
      if (!result.ok) {
        setActionError(result.error.message)
        return
      }
      setHabits(result.data.habits)
      setRewards(result.data.rewards)
      if (rewardEditing?.id === reward.id) {
        setRewardEditing(null)
      }
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '删除奖励失败')
    }
  }

  function applyWishResult(result: WishEvaluationResult): void {
    setWishes(result.wishes)
    setActionError(null)
  }

  function handleSaved(result: WishEvaluationResult): void {
    applyWishResult(result)
    setCreateOpen(false)
    setEditingId(null)
  }

  async function handleManualToggle(wish: WishRecord): Promise<void> {
    setActionError(null)
    setManualBusyId(wish.id)
    try {
      const result = await window.planner.wishes.setManualAchieved({
        id: wish.id,
        achieved: !wish.achieved
      })
      if (!result.ok) {
        setActionError(result.error.message)
        return
      }
      applyWishResult(result.data)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '切换心愿状态失败')
    } finally {
      setManualBusyId(null)
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) {
      return
    }
    setDeleting(true)
    setActionError(null)
    try {
      const result = await window.planner.wishes.delete({ id: deleteTarget.id })
      if (!result.ok) {
        setActionError(result.error.message)
        return
      }
      applyWishResult(result.data)
      setEditingId((current) => (current === deleteTarget.id ? null : current))
      setDeleteTarget(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '删除心愿失败')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="page-surface period-page wish-page" data-testid="wishes-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">心愿</p>
          <h2 className="page-title" data-testid="page-title">
            心愿
          </h2>
          <p className="page-lead">把想要完成的事写下来，等它慢慢开花。</p>
        </div>
        <div className="page-heading-side">
          <span className="page-flower" aria-hidden="true">
            ✿
          </span>
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="wish-loading">
          <span>正在展开你的心愿…</span>
        </div>
      ) : error ? (
        <div className="period-panel period-error-panel" data-testid="wish-error">
          <Alert
            type="error"
            showIcon
            message="心愿加载失败"
            description={error}
          />
          <button
            type="button"
            className="period-action-button"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      ) : (
        <>
          <div className="module-toolbar wish-toolbar">
            <p className="module-count" data-testid="wish-count">
              {wishes.length === 0 && rewards.length === 0
                ? '还没有心愿'
                : `共 ${wishes.length} 个心愿，已达成 ${achievedCount} 个${rewards.length > 0 ? `，${rewards.length} 个习惯奖励` : ''}`}
            </p>
            <button
              type="button"
              className="period-action-button"
              data-testid="wish-add"
              onClick={() => {
                setEditingId(null)
                setCreateOpen(true)
              }}
            >
              ＋ 新增心愿
            </button>
          </div>

          {actionError && (
            <Alert
              className="wish-action-error"
              data-testid="wish-action-error"
              type="error"
              showIcon
              message={actionError}
              closable
              onClose={() => setActionError(null)}
            />
          )}

          {(createOpen || editingWish) && (
            <section
              className="period-panel module-editor wish-inline-panel"
              data-testid="wish-add-dialog"
              aria-label={editingWish ? '编辑心愿' : '新增心愿'}
            >
              <div className="module-editor-heading">
                <div>
                  <p className="period-panel-kicker">{editingWish ? '修改心愿' : '新的心愿'}</p>
                  <h3>{editingWish ? '编辑心愿' : '新增心愿'}</h3>
                </div>
                <button
                  type="button"
                  className="module-form-cancel"
                  data-testid="wish-add-close"
                  onClick={() => {
                    setCreateOpen(false)
                    setEditingId(null)
                  }}
                >
                  返回列表
                </button>
              </div>
              <p className="wish-inline-hint">
                {editingWish
                  ? '调整心愿内容或达成条件，保存后会重新计算达成状态。'
                  : '像记一笔账一样写下愿望，再选一个把它点亮的条件。'}
              </p>
              <WishEditor
                key={editingWish ? `edit-${editingWish.id}` : 'new'}
                initialWish={editingWish ?? undefined}
                habits={habits}
                modules={modules}
                onSaved={handleSaved}
                onCancel={() => {
                  setCreateOpen(false)
                  setEditingId(null)
                }}
              />
            </section>
          )}

          {wishes.length === 0 && rewards.length === 0 ? (
            <div className="module-empty-notebook wish-empty" data-testid="wish-empty">
              <div>
                <h3>还没有心愿。</h3>
                <p className="module-empty-copy">
                  写下一个具体的愿望，再选一个能把它点亮的小条件。
                </p>
              </div>
            </div>
          ) : (
            <div className="wish-table-wrap" data-testid="wish-list">
              <table className="wish-table" data-testid="wish-table">
                <thead>
                  <tr>
                    <th scope="col">心愿内容</th>
                    <th scope="col">达成条件</th>
                    <th scope="col">关联习惯</th>
                    <th scope="col">心愿周期</th>
                  </tr>
                </thead>
                <tbody>
                  {wishes.map((wish) => (
                    <tr
                      key={`wish-${wish.id}`}
                      className={wish.achieved ? 'wish-row is-achieved' : 'wish-row'}
                      data-testid={`wish-item-${wish.id}`}
                    >
                      <td className="wish-content-cell">
                        <div className="wish-content-top">
                          <strong data-testid={`wish-content-${wish.id}`}>{wish.content}</strong>
                          <span
                            className={wish.achieved ? 'wish-status is-achieved' : 'wish-status'}
                            data-testid={`wish-status-${wish.id}`}
                          >
                            {wish.achieved ? '已达成' : '待达成'}
                          </span>
                        </div>
                        <div className="wish-meta">
                          <span data-testid={`wish-type-${wish.id}`}>
                            {WISH_TRIGGER_LABELS[wish.triggerType]}
                          </span>
                          {wish.achieved && wish.achievedAt && (
                            <span>
                              达成于{' '}
                              <time
                                dateTime={wish.achievedAt}
                                data-testid={`wish-achieved-at-${wish.id}`}
                              >
                                {formatAchievedAt(wish.achievedAt)}
                              </time>
                            </span>
                          )}
                        </div>
                        <div className="module-item-actions wish-item-actions">
                          {wish.triggerType === 'manual' && (
                            <button
                              type="button"
                              className="period-action-button wish-manual-button"
                              data-testid={`wish-manual-${wish.id}`}
                              disabled={manualBusyId === wish.id}
                              onClick={() => void handleManualToggle(wish)}
                            >
                              {wish.achieved ? '取消达成' : '标记达成'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="settings-link-button"
                            data-testid={`wish-edit-${wish.id}`}
                            onClick={() => {
                              setCreateOpen(false)
                              setEditingId(wish.id)
                            }}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="settings-link-button is-danger"
                            data-testid={`wish-delete-${wish.id}`}
                            onClick={() => setDeleteTarget(wish)}
                          >
                            删除
                          </button>
                        </div>
                      </td>
                      <td data-testid={`wish-condition-${wish.id}`}>
                        {describeWishCondition(wish.condition, { habitNames, moduleNames })}
                      </td>
                      <td data-testid={`wish-habits-${wish.id}`}>{wishHabitNames(wish)}</td>
                      <td data-testid={`wish-period-${wish.id}`}>{wishPeriodText(wish)}</td>
                    </tr>
                  ))}
                  {rewards.map((reward) => (
                    <tr
                      key={`reward-${reward.id}`}
                      className="wish-row wish-reward-row"
                      data-testid={`wish-reward-${reward.id}`}
                    >
                      <td className="wish-content-cell">
                        <div className="wish-content-top">
                          <strong data-testid={`wish-reward-text-${reward.id}`}>{reward.text}</strong>
                          <span className="wish-status wish-status-reward">习惯奖励</span>
                        </div>
                        <div className="module-item-actions wish-item-actions">
                          <button
                            type="button"
                            className="settings-link-button"
                            data-testid={`wish-reward-edit-${reward.id}`}
                            onClick={() => {
                              setCreateOpen(false)
                              setRewardEditing(reward)
                            }}
                          >
                            编辑奖励
                          </button>
                          <button
                            type="button"
                            className="settings-link-button is-danger"
                            data-testid={`wish-reward-delete-${reward.id}`}
                            onClick={() => void handleRewardDelete(reward)}
                          >
                            删除奖励
                          </button>
                        </div>
                      </td>
                      <td>{rewardConditionText(reward)}</td>
                      <td>{rewardHabitNames(reward)}</td>
                      <td>{SCOPE_LABELS[reward.period]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {rewardEditing && (
        <div
          className="module-modal-backdrop wish-reward-backdrop"
          data-testid="wish-reward-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setRewardEditing(null)
            }
          }}
        >
          <div
            className="module-modal wish-add-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wish-reward-title"
            data-testid="wish-reward-dialog"
          >
            <div>
              <h3 id="wish-reward-title">编辑习惯奖励</h3>
              <p>奖励由习惯管理统一维护，保存后会同步到心愿页。</p>
            </div>
            <RewardEditor
              initial={rewardEditing}
              habits={habits}
              onSaved={handleRewardSaved}
              onCancel={() => setRewardEditing(null)}
            />
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="module-modal-backdrop wish-delete-backdrop" data-testid="wish-delete-backdrop">
          <div
            className="module-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wish-delete-title"
            data-testid="wish-delete-dialog"
          >
            <h3 id="wish-delete-title">删除心愿</h3>
            <p>确定删除“{deleteTarget.content}”吗？删除后不能恢复。</p>
            <div className="module-modal-actions">
              <button
                type="button"
                className="module-form-cancel"
                data-testid="wish-delete-cancel"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="period-action-button wish-delete-confirm"
                data-testid="wish-delete-confirm"
                disabled={deleting}
                onClick={() => void confirmDelete()}
              >
                {deleting ? '删除中…' : '删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

interface WishEditorProps {
  initialWish?: WishRecord
  habits: readonly HabitRecord[]
  modules: readonly ModuleDefinition[]
  onSaved: (result: WishEvaluationResult) => void
  onCancel: () => void
}

function WishEditor({ initialWish, habits, modules, onSaved, onCancel }: WishEditorProps) {
  const [draft, setDraft] = useState<WishDraft>(() =>
    initialWish ? draftFromWish(initialWish, modules) : defaultDraft(modules)
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const selectedHabits = draft.habitIds
    .map((habitId) => habits.find((habit) => habit.id === habitId))
    .filter((habit): habit is HabitRecord => habit !== undefined)

  const availablePeriods = getAvailableWishPeriods(selectedHabits.map((habit) => habit.scope))

  function toggleHabit(habitId: number, checked: boolean): void {
    setDraft((previous) => {
      const nextIds = checked
        ? [...new Set([...previous.habitIds, habitId])].sort((left, right) => left - right)
        : previous.habitIds.filter((id) => id !== habitId)
      const nextHabits = nextIds
        .map((id) => habits.find((habit) => habit.id === id))
        .filter((habit): habit is HabitRecord => habit !== undefined)
      const nextPeriods = getAvailableWishPeriods(nextHabits.map((habit) => habit.scope))
      return {
        ...previous,
        habitIds: nextIds,
        period:
          previous.period !== '' && nextPeriods.includes(previous.period)
            ? previous.period
            : ''
      }
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(null)

    const content = draft.content.trim()
    if (content === '') {
      setError('心愿内容不能为空')
      return
    }
    if (content.length > 200) {
      setError('心愿内容不能超过 200 个字')
      return
    }

    const condition = buildCondition(draft, selectedHabits, modules)
    if (typeof condition === 'string') {
      setError(condition)
      return
    }

    setSaving(true)
    try {
      if (!window.planner) {
        throw new Error('未检测到桌面桥接接口')
      }
      const result = initialWish
        ? await window.planner.wishes.update({ id: initialWish.id, content, condition })
        : await window.planner.wishes.create({ content, condition })
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const isHabit = draft.triggerType === 'habit'
  const isModule = draft.triggerType === 'module'
  const isFinance = draft.triggerType === 'finance'

  return (
    <form className="wish-editor module-editor" data-testid="wish-editor" onSubmit={(event) => void handleSubmit(event)}>
      <div className="module-editor-fields">
        <div className="module-field module-field-wide">
          <label className="module-field-label" htmlFor="wish-content-input">
            心愿内容<span className="module-required">*</span>
          </label>
          <textarea
            id="wish-content-input"
            data-testid="wish-content-input"
            rows={2}
            maxLength={200}
            placeholder="例如：读完十二本书，去一次海边。"
            value={draft.content}
            onChange={(event) =>
              setDraft((previous) => ({ ...previous, content: event.target.value }))
            }
          />
          <p className="wish-condition-hint">最多 200 字，写下一个让你想认真完成的目标。</p>
        </div>

        <div className="module-field module-field-wide">
          <label className="module-field-label" htmlFor="wish-trigger-type">
            达成条件<span className="module-required">*</span>
          </label>
          <select
            id="wish-trigger-type"
            data-testid="wish-trigger-type"
            value={draft.triggerType}
            onChange={(event) => {
              const nextType = event.target.value
              if (isWishTriggerType(nextType)) {
                setDraft((previous) => ({ ...previous, triggerType: nextType }))
              }
            }}
          >
            {WISH_TRIGGER_TYPES.map((triggerType) => (
              <option key={triggerType} value={triggerType}>
                {WISH_TRIGGER_LABELS[triggerType]}
              </option>
            ))}
          </select>
        </div>

        {isHabit && (
          <div className="module-field module-field-wide wish-condition-box">
            <span className="module-field-label">关联习惯<span className="module-required">*</span></span>
            {habits.length === 0 ? (
              <p className="wish-condition-hint">请先在设置里创建习惯。</p>
            ) : (
              <div className="wish-habit-options" role="group" aria-label="选择关联习惯">
                {habits.map((habit) => {
                  const checked = draft.habitIds.includes(habit.id)
                  return (
                    <label
                      key={habit.id}
                      className={checked ? 'wish-habit-option is-selected' : 'wish-habit-option'}
                    >
                      <input
                        type="checkbox"
                        data-testid={`wish-condition-habit-${habit.id}`}
                        checked={checked}
                        onChange={(event) => toggleHabit(habit.id, event.target.checked)}
                      />
                      <span>{habit.name}</span>
                    </label>
                  )
                })}
              </div>
            )}
            <div className="module-editor-fields">
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-period">
                  心愿周期<span className="module-required">*</span>
                </label>
                <select
                  id="wish-condition-period"
                  data-testid="wish-condition-period"
                  value={draft.period}
                  disabled={draft.habitIds.length === 0 || availablePeriods.length === 0}
                  onChange={(event) => {
                    const nextPeriod = event.target.value
                    if (nextPeriod === '' || isPlannerScope(nextPeriod)) {
                      setDraft((previous) => ({ ...previous, period: nextPeriod }))
                    }
                  }}
                >
                  <option value="">请选择周期</option>
                  {availablePeriods.map((period) => (
                    <option key={period} value={period}>
                      {SCOPE_LABELS[period]}
                    </option>
                  ))}
                </select>
                <p className="wish-condition-hint">
                  {draft.period === 'daily'
                    ? '每日按当天日计划小红花口径判定：所有每日习惯都完成或休息时才达成。'
                    : '周期必须位于所有关联习惯的有效范围内，且只选一个。'}
                </p>
              </div>
              <div className="module-field">
                <label className="module-checkbox-line">
                  <input
                    type="checkbox"
                    data-testid="wish-condition-require-all"
                    checked={draft.requireAll}
                    disabled={draft.period === 'daily' || draft.habitIds.length < 2}
                    onChange={(event) =>
                      setDraft((previous) => ({
                        ...previous,
                        requireAll: event.target.checked
                      }))
                    }
                  />
                  <span>全部关联习惯均需全勤</span>
                </label>
                <p className="wish-condition-hint">
                  不勾选表示任一关联习惯全勤即可；每日心愿按全局日计划小红花判定。
                </p>
              </div>
            </div>
          </div>
        )}

        {isModule && (
          <div className="module-field module-field-wide wish-condition-box">
            <p className="wish-condition-hint">
              按记录的完成日期所属年份计数，不按创建时间。
            </p>
            <div className="module-editor-fields">
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-module">
                  记录模块<span className="module-required">*</span>
                </label>
                <select
                  id="wish-condition-module"
                  data-testid="wish-condition-module"
                  value={draft.moduleKey}
                  onChange={(event) =>
                    setDraft((previous) => ({ ...previous, moduleKey: event.target.value }))
                  }
                >
                  {modules.map((module) => (
                    <option key={module.key} value={module.key}>
                      {module.name}（{module.kind === 'custom' ? '自定义' : '预置'}）
                    </option>
                  ))}
                </select>
              </div>
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-module-year">
                  年份<span className="module-required">*</span>
                </label>
                <input
                  id="wish-condition-module-year"
                  data-testid="wish-condition-module-year"
                  type="number"
                  min="1970"
                  max="9999"
                  value={draft.moduleYear}
                  onChange={(event) =>
                    setDraft((previous) => ({ ...previous, moduleYear: event.target.value }))
                  }
                />
              </div>
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-module-count">
                  完成记录数<span className="module-required">*</span>
                </label>
                <input
                  id="wish-condition-module-count"
                  data-testid="wish-condition-module-count"
                  type="number"
                  min="1"
                  value={draft.moduleCount}
                  onChange={(event) =>
                    setDraft((previous) => ({ ...previous, moduleCount: event.target.value }))
                  }
                />
              </div>
            </div>
          </div>
        )}

        {isFinance && (
          <div className="module-field module-field-wide wish-condition-box">
            <p className="wish-condition-hint">
              收入按当前自然{ FINANCE_PERIOD_LABELS[draft.financePeriod] }实时判断；支出按最近一个完整自然{ FINANCE_PERIOD_LABELS[draft.financePeriod] }判断，周期结束后才判定。
            </p>
            <div className="module-editor-fields">
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-finance-type">
                  财务目标<span className="module-required">*</span>
                </label>
                <select
                  id="wish-condition-finance-type"
                  data-testid="wish-condition-finance-type"
                  value={draft.financeType}
                  onChange={(event) => {
                    const nextType = event.target.value
                    if (nextType === 'income' || nextType === 'expense') {
                      setDraft((previous) => ({ ...previous, financeType: nextType }))
                    }
                  }}
                >
                  {WISH_FINANCE_TYPES.map((financeType) => (
                    <option key={financeType} value={financeType}>
                      {FINANCE_TYPE_LABELS[financeType]}目标
                    </option>
                  ))}
                </select>
              </div>
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-finance-period">
                  统计周期<span className="module-required">*</span>
                </label>
                <select
                  id="wish-condition-finance-period"
                  data-testid="wish-condition-finance-period"
                  value={draft.financePeriod}
                  onChange={(event) => {
                    const nextPeriod = event.target.value
                    if (nextPeriod === 'month' || nextPeriod === 'year') {
                      setDraft((previous) => ({ ...previous, financePeriod: nextPeriod }))
                    }
                  }}
                >
                  {WISH_FINANCE_PERIODS.map((financePeriod) => (
                    <option key={financePeriod} value={financePeriod}>
                      {FINANCE_PERIOD_LABELS[financePeriod]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="module-field">
                <label className="module-field-label" htmlFor="wish-condition-finance-amount">
                  金额（元）<span className="module-required">*</span>
                </label>
                <input
                  id="wish-condition-finance-amount"
                  data-testid="wish-condition-finance-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="例如 3000.00"
                  value={draft.financeAmount}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      financeAmount: event.target.value
                    }))
                  }
                />
                <p className="wish-condition-hint">
                  {draft.financeType === 'income'
                    ? '收入目标：实际收入达到或超过该金额即达成。'
                    : '支出目标：实际支出不超过该金额即达成。'}
                </p>
              </div>
            </div>
          </div>
        )}

        {draft.triggerType === 'manual' && (
          <div className="module-field module-field-wide wish-condition-box">
            <p className="wish-condition-hint">
              手动心愿不会自动判定，在心愿卡片上点击“标记达成”来记录达成状态。
            </p>
          </div>
        )}
      </div>

      {error && (
        <p className="module-form-error" role="alert" data-testid="wish-form-error">
          {error}
        </p>
      )}

      <div className="module-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="wish-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存心愿'}
        </button>
        <button
          type="button"
          className="module-form-cancel"
          data-testid="wish-cancel"
          disabled={saving}
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  )
}
