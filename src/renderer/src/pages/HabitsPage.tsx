import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import { PLANNER_SCOPES, type PlannerScope } from '../../../shared/presets'
import {
  effectivePlannerScopes,
  type CreateHabitInput,
  type CreateRewardInput,
  type HabitOverview,
  type HabitRecord,
  type RewardRecord
} from '../../../shared/habits'
import { NotebookQuickInput } from '../components/NotebookQuickInput'

const SCOPE_LABELS: Readonly<Record<PlannerScope, string>> = {
  daily: '每日',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
}

const REWARD_PERIOD_OPTIONS: ReadonlyArray<{ value: PlannerScope; label: string }> = [
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' }
]

type HabitEditing = 'new' | HabitRecord | null

function targetLabel(scope: PlannerScope): string {
  if (scope === 'weekly') {
    return '每周'
  }
  if (scope === 'monthly') {
    return '每月'
  }
  return '每年'
}

function defaultAllowance(): Record<PlannerScope, number> {
  return { daily: 1, weekly: 1, monthly: 1, yearly: 1 }
}

function rewardPeriodsForScopes(scopes: readonly PlannerScope[]): PlannerScope[] {
  return PLANNER_SCOPES.filter((scope) => scopes.includes(scope))
}

function defaultRewardPeriod(scopes: readonly PlannerScope[]): PlannerScope {
  return (
    (['weekly', 'monthly', 'yearly', 'daily'] as const).find((scope) => scopes.includes(scope)) ??
    'weekly'
  )
}

export function HabitsPage() {
  const [overview, setOverview] = useState<HabitOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [habitEditing, setHabitEditing] = useState<HabitEditing>(null)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.habits.getOverview()
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setOverview(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '习惯管理加载失败')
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

  async function deleteHabit(habit: HabitRecord): Promise<void> {
    if (!window.confirm(`删除习惯“${habit.name}”后，它的打卡记录也会一并删除。继续吗？`)) {
      return
    }
    setPageError(null)
    const result = await window.planner.habits.delete(habit.id)
    if (!result.ok) {
      setPageError(result.error.message)
      return
    }
    setOverview(result.data)
    if (habitEditing !== 'new' && habitEditing?.id === habit.id) {
      setHabitEditing(null)
    }
  }

  function overviewUpdated(next: HabitOverview): void {
    setOverview(next)
    setPageError(null)
    setHabitEditing(null)
  }

  async function quickCreateHabit(name: string): Promise<void> {
    if (!window.planner) {
      throw new Error('未检测到桌面桥接接口')
    }
    const result = await window.planner.habits.create({
      name,
      scope: effectivePlannerScopes(['daily']),
      restAllowance: defaultAllowance()
    })
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    setOverview(result.data)
    setPageError(null)
  }

  return (
    <section className="page-surface period-page habits-page" data-testid="habits-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">每天的小坚持</p>
          <h2 className="page-title" data-testid="page-title">
            习惯管理
          </h2>
          <p className="page-lead">选好周期与次数，想清楚做完了怎样奖励自己。</p>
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
        <div className="period-panel period-loading-panel" data-testid="habits-loading">
          <Spin />
          <span>正在整理习惯…</span>
        </div>
      ) : error || !overview ? (
        <div className="period-panel period-error-panel" data-testid="habits-error">
          <Alert
            type="error"
            showIcon
            message="习惯管理加载失败"
            description={error ?? '没有取到习惯和奖励数据'}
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
        <div className="settings-grid habits-grid">
          <section className="period-panel settings-panel" data-testid="habit-settings-panel">
            <header className="period-panel-heading">
              <div>
                <p className="period-panel-kicker">每天在做的事</p>
                <h3>我的习惯</h3>
              </div>
              <div className="period-panel-aside">
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="habit-add"
                  onClick={() => setHabitEditing('new')}
                >
                  新增习惯
                </button>
              </div>
            </header>

            {habitEditing !== null && (
              <HabitEditor
                key={habitEditing === 'new' ? 'new-habit' : `habit-${habitEditing.id}`}
                initial={habitEditing === 'new' ? undefined : habitEditing}
                rewards={overview.rewards}
                onCancel={() => setHabitEditing(null)}
                onSaved={overviewUpdated}
              />
            )}

            {overview.habits.length === 0 ? (
              <div className="period-empty-notebook" data-testid="habits-empty">
                <p>还没有习惯。先写下一个你想照看的小事情。</p>
                <NotebookQuickInput
                  testId="habits-empty-quick"
                  inputTestId="habits-empty-input"
                  ariaLabel="快速写下第一个习惯"
                  placeholder="写一个习惯，如 早睡…"
                  hint="回车或点别处保存，默认从每日开始，并显示在周、月、年计划里；完整规则可点新增习惯。"
                  onSubmit={quickCreateHabit}
                />
              </div>
            ) : (
              <div className="settings-list" data-testid="habit-settings-list">
                {overview.habits.map((habit) => {
                  const boundRewards = overview.rewards.filter((reward) =>
                    habit.rewardIds.includes(reward.id)
                  )
                  const scopes = effectivePlannerScopes(habit.scope)
                  return (
                    <article
                      className="settings-item"
                      data-testid={`habit-row-${habit.id}`}
                      key={habit.id}
                    >
                      <div className="settings-item-main">
                        <h4>{habit.name}</h4>
                        <div className="settings-chip-row">
                          {scopes.map((scope) => (
                            <span className="settings-chip" key={scope}>
                              {SCOPE_LABELS[scope]}
                            </span>
                          ))}
                        </div>
                        <p className="settings-item-meta">
                          {(['weekly', 'monthly', 'yearly'] as const)
                            .filter((scope) => scopes.includes(scope))
                            .map(
                              (scope) =>
                                `${targetLabel(scope)} ${Math.max(1, habit.restAllowance[scope])} 次`
                            )
                            .join(' · ')}
                        </p>
                        <p className="settings-item-meta">
                          {boundRewards.length > 0
                            ? `完成任务给自己一个奖励吧：${boundRewards
                                .map((reward) => reward.text)
                                .join('、')}`
                            : '还没有给自己定下完成后的奖励'}
                        </p>
                      </div>
                      <div className="settings-item-actions">
                        <button
                          type="button"
                          className="settings-link-button"
                          data-testid={`habit-edit-${habit.id}`}
                          onClick={() => setHabitEditing(habit)}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="settings-link-button is-danger"
                          data-testid={`habit-delete-${habit.id}`}
                          onClick={() => void deleteHabit(habit)}
                        >
                          删除
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

        </div>
      )}

      <p className="settings-footnote">
        习惯与奖励会和日、周、月、年计划和心愿保持同步；已绑定的奖励可在心愿页编辑或删除。
      </p>
    </section>
  )
}

function HabitEditor({
  initial,
  rewards,
  onCancel,
  onSaved
}: {
  initial?: HabitRecord
  rewards: readonly RewardRecord[]
  onCancel: () => void
  onSaved: (overview: HabitOverview) => void
}) {
  const initialScopes = initial ? effectivePlannerScopes(initial.scope) : effectivePlannerScopes(['daily'])
  const [name, setName] = useState(initial?.name ?? '')
  const [scopes, setScopes] = useState<PlannerScope[]>(initialScopes)
  const [restAllowance, setRestAllowance] = useState({
    daily: 1,
    weekly: Math.max(1, initial?.restAllowance.weekly ?? 1),
    monthly: Math.max(1, initial?.restAllowance.monthly ?? 1),
    yearly: Math.max(1, initial?.restAllowance.yearly ?? 1)
  })
  const [rewardText, setRewardText] = useState('')
  const [rewardPeriod, setRewardPeriod] = useState<PlannerScope>(() =>
    defaultRewardPeriod(initialScopes)
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const baseScope = PLANNER_SCOPES.find((scope) => scopes.includes(scope))
  const allowedRewardPeriods = rewardPeriodsForScopes(scopes)
  const boundRewards = initial
    ? rewards.filter(
        (reward) => initial.rewardIds.includes(reward.id) && scopes.includes(reward.period)
      )
    : []

  function toggleScope(scope: PlannerScope): void {
    if (scopes.includes(scope)) {
      if (scope !== baseScope) {
        return
      }
      const nextBase = PLANNER_SCOPES.find(
        (item) => scopes.includes(item) && item !== scope
      )
      const next = nextBase ? effectivePlannerScopes([nextBase]) : []
      setScopes(next)
      setRewardPeriod((current) => (next.includes(current) ? current : defaultRewardPeriod(next)))
      return
    }
    const next = effectivePlannerScopes([...scopes, scope])
    setScopes(next)
    setRewardPeriod((current) => (next.includes(current) ? current : defaultRewardPeriod(next)))
  }

  function setTarget(scope: PlannerScope, raw: string): void {
    const parsed = Number(raw)
    setRestAllowance((current) => ({
      ...current,
      [scope]: Number.isFinite(parsed) ? Math.max(1, Math.trunc(parsed)) : 1
    }))
  }

  async function submit(): Promise<void> {
    setError(null)
    if (!name.trim()) {
      setError('请先给习惯起个名字。')
      return
    }
    if (scopes.length === 0) {
      setError('至少选择一个周期。')
      return
    }
    if (
      (['weekly', 'monthly', 'yearly'] as const).some(
        (scope) => !Number.isInteger(restAllowance[scope]) || restAllowance[scope] < 1
      )
    ) {
      setError('每次需要完成的次数必须是大于等于 1 的整数。')
      return
    }
    const text = rewardText.trim()
    if (text.length > 0 && !allowedRewardPeriods.includes(rewardPeriod)) {
      setError('奖励周期需要在习惯的有效周期内。')
      return
    }
    const input: CreateHabitInput = {
      name: name.trim(),
      scope: scopes,
      restAllowance: {
        daily: 1,
        weekly: restAllowance.weekly,
        monthly: restAllowance.monthly,
        yearly: restAllowance.yearly
      },
      ...(text.length > 0
        ? { newReward: { text, period: rewardPeriod, requireAll: true } }
        : {})
    }
    setSaving(true)
    try {
      const result =
        initial !== undefined
          ? await window.planner.habits.update({ ...input, id: initial.id })
          : await window.planner.habits.create(input)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="settings-editor"
      data-testid="habit-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h4>{initial ? `编辑习惯：${initial.name}` : '新增习惯'}</h4>
      <label className="settings-field">
        <span>习惯名称</span>
        <input
          data-testid="habit-name-input"
          value={name}
          maxLength={40}
          placeholder="例如：读书"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <fieldset className="settings-fieldset">
        <legend>周期（选择较短的周期，会自动包含更长的周期）</legend>
        <div className="settings-check-grid">
          {PLANNER_SCOPES.map((scope) => {
            const checked = scopes.includes(scope)
            const autoIncluded = checked && scope !== baseScope
            return (
              <label className="settings-check" key={scope}>
                <input
                  type="checkbox"
                  data-testid={`habit-scope-${scope}`}
                  checked={checked}
                  disabled={autoIncluded}
                  onChange={() => toggleScope(scope)}
                />
                <span>
                  {SCOPE_LABELS[scope]}
                  {autoIncluded ? '（自动包含）' : ''}
                </span>
              </label>
            )
          })}
        </div>
        <p className="settings-hint">
          例如只检查每日，周、月、年也会自动打勾；只看周/月/年时，取消勾选更短的周期即可。
        </p>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>需要完成多少次</legend>
        <div className="settings-allowance-grid">
          {(['weekly', 'monthly', 'yearly'] as const).map((scope) => (
            <label className="settings-allowance" key={scope}>
              <span>{targetLabel(scope)}</span>
              <input
                type="number"
                min={1}
                step={1}
                data-testid={`habit-allowance-${scope}`}
                value={restAllowance[scope]}
                disabled={!scopes.includes(scope)}
                onChange={(event) => setTarget(scope, event.target.value)}
              />
              <span>次</span>
            </label>
          ))}
        </div>
        <p className="settings-hint">
          周计划完成 1 次记为达成；需要 3 次时，就在这一周累计记录 3 次。
        </p>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>完成任务给自己一个奖励吧</legend>
        {boundRewards.length > 0 && (
          <p className="settings-hint" data-testid="habit-bound-rewards">
            已有奖励：
            {boundRewards
              .map(
                (reward) =>
                  `${reward.text}（${
                    REWARD_PERIOD_OPTIONS.find((item) => item.value === reward.period)?.label ??
                    reward.period
                  }）`
              )
              .join('、')}
          </p>
        )}
        <div className="settings-two-fields">
          <label className="settings-field">
            <span>奖励内容</span>
            <input
              data-testid="habit-reward-text"
              value={rewardText}
              maxLength={80}
              placeholder="例如：周末看一场电影"
              onChange={(event) => setRewardText(event.target.value)}
            />
          </label>
          <label className="settings-field">
            <span>奖励周期</span>
            <select
              data-testid="habit-reward-period"
              value={rewardPeriod}
              onChange={(event) => setRewardPeriod(event.target.value as PlannerScope)}
            >
              {allowedRewardPeriods.map((scope) => (
                <option key={scope} value={scope}>
                  {REWARD_PERIOD_OPTIONS.find((item) => item.value === scope)?.label ?? scope}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="settings-hint">
          写一句完成后想对自己说的话；保存后会同步到心愿页。已绑定的奖励可在心愿页编辑或删除。
        </p>
      </fieldset>

      {error && (
        <div className="settings-form-error" role="alert" data-testid="habit-form-error">
          {error}
        </div>
      )}

      <div className="settings-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="habit-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存习惯'}
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="habit-cancel"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  )
}

export function RewardEditor({
  initial,
  habits,
  onCancel,
  onSaved
}: {
  initial?: RewardRecord
  habits: readonly HabitRecord[]
  onCancel: () => void
  onSaved: (overview: HabitOverview) => void
}) {
  const [text, setText] = useState(initial?.text ?? '')
  const [period, setPeriod] = useState<PlannerScope>(initial?.period ?? 'weekly')
  const [requireAll, setRequireAll] = useState(initial?.requireAll ?? true)
  const [habitIds, setHabitIds] = useState<number[]>(initial?.habitIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function updatePeriod(nextPeriod: PlannerScope): void {
    setPeriod(nextPeriod)
    setHabitIds((ids) =>
      ids.filter((id) => {
        const habit = habits.find((item) => item.id === id)
        return habit ? effectivePlannerScopes(habit.scope).includes(nextPeriod) : false
      })
    )
  }

  function toggleHabit(habitId: number): void {
    setHabitIds((ids) =>
      ids.includes(habitId) ? ids.filter((id) => id !== habitId) : [...ids, habitId]
    )
  }

  async function submit(): Promise<void> {
    setError(null)
    if (!text.trim()) {
      setError('请先写下奖励内容。')
      return
    }
    const input: CreateRewardInput = {
      text: text.trim(),
      period,
      requireAll,
      habitIds
    }
    setSaving(true)
    try {
      const result =
        initial !== undefined
          ? await window.planner.rewards.update({ ...input, id: initial.id })
          : await window.planner.rewards.create(input)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="settings-editor"
      data-testid="reward-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h4>{initial ? `编辑奖励：${initial.text}` : '新增奖励'}</h4>
      <label className="settings-field">
        <span>奖励内容</span>
        <input
          data-testid="reward-text-input"
          value={text}
          maxLength={80}
          placeholder="例如：周末去吃一顿好的"
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      <div className="settings-two-fields">
        <label className="settings-field">
          <span>判定周期</span>
          <select
            data-testid="reward-period-select"
            value={period}
            onChange={(event) => updatePeriod(event.target.value as PlannerScope)}
          >
            {PLANNER_SCOPES.map((scope) => (
              <option key={scope} value={scope}>
                {SCOPE_LABELS[scope]}
              </option>
            ))}
          </select>
        </label>
        <label className="settings-check settings-check-inline">
          <input
            type="checkbox"
            data-testid="reward-require-all"
            checked={requireAll}
            onChange={(event) => setRequireAll(event.target.checked)}
          />
          <span>所有相关习惯都完成才显示</span>
        </label>
      </div>

      <fieldset className="settings-fieldset">
        <legend>绑定习惯（只显示能按该周期统计的习惯）</legend>
        {habits.length === 0 ? (
          <p className="settings-hint">还没有习惯，可以先创建一个习惯。</p>
        ) : (
          <div className="settings-check-list">
            {habits.map((habit) => {
              const compatible = effectivePlannerScopes(habit.scope).includes(period)
              return (
                <label className={`settings-check${compatible ? '' : ' is-disabled'}`} key={habit.id}>
                  <input
                    type="checkbox"
                    data-testid={`reward-habit-${habit.id}`}
                    checked={compatible && habitIds.includes(habit.id)}
                    disabled={!compatible}
                    onChange={() => toggleHabit(habit.id)}
                  />
                  <span>{habit.name}</span>
                </label>
              )
            })}
          </div>
        )}
      </fieldset>

      {error && (
        <div className="settings-form-error" role="alert" data-testid="reward-form-error">
          {error}
        </div>
      )}

      <div className="settings-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="reward-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存奖励'}
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="reward-cancel"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  )
}
